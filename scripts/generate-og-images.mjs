import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "images", "og");
const FEATURES_OUT_DIR = path.join(OUT_DIR, "features");
const FEATURE_DATA_PATH = path.join(
  ROOT,
  "src",
  "modules",
  "marketing",
  "data",
  "feature-details-data.ts",
);

fs.mkdirSync(FEATURES_OUT_DIR, { recursive: true });

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapLines(text, maxChars, maxLines) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  const usedWords = lines.join(" ").split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxChars - 3 ? `${last.slice(0, maxChars - 3)}...` : `${last}...`;
  }
  return lines;
}

function parseFeaturesFromSource(source) {
  const items = [];
  const startIdx = source.indexOf("export const SINGLE_STOP_FEATURES");
  const body = startIdx >= 0 ? source.slice(startIdx) : source;
  const blocks = body.split(/\n  \{\n    slug: "/).slice(1);
  for (const raw of blocks) {
    const slugMatch = /^([^"]+)"/.exec(raw);
    const catMatch = /category: "([^"]+)"/.exec(raw);
    const titleMatch = /title: "([^"]+)"/.exec(raw);
    const descMatch = /shortDesc:\s*"([^"]+)"/.exec(raw);
    const imgMatch = /image: "([^"]+)"/.exec(raw);
    if (!slugMatch || !titleMatch || !descMatch || !imgMatch) continue;
    items.push({
      slug: slugMatch[1],
      category: catMatch?.[1] || "School ERP",
      title: titleMatch[1],
      shortDesc: descMatch[1],
      image: imgMatch[1],
    });
  }
  return items;
}

function buildTextOverlaySvg({ badge, title, description, footerPill, compactRight = true }) {
  const titleMaxChars = compactRight ? 21 : 30;
  const descMaxChars = compactRight ? 46 : 60;
  const titleLines = wrapLines(title, titleMaxChars, 3);
  const descLines = wrapLines(description, descMaxChars, 3);
  const titleFontSize = titleLines.length >= 3 ? 46 : 52;
  const titleLineHeight = Math.round(titleFontSize * 1.12);
  const titleStartY = 212;
  const accentRuleY = titleStartY + titleLines.length * titleLineHeight - 10;
  const descStartY = accentRuleY + 42;

  const badgeWidth = Math.min(420, Math.max(170, badge.length * 10 + 44));
  const pillWidth = Math.min(340, Math.max(160, footerPill.length * 9 + 44));

  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0D0824"/>
      <stop offset="52%" stop-color="#241459"/>
      <stop offset="100%" stop-color="#4A25B8"/>
    </linearGradient>
    <radialGradient id="glow1" cx="85%" cy="18%" r="50%">
      <stop offset="0%" stop-color="#8B5CF6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="12%" cy="88%" r="48%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accentBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#C4B5FD"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow1)"/>
  <rect width="1200" height="630" fill="url(#glow2)"/>

  <!-- Subtle outer frame -->
  <rect x="28" y="28" width="1144" height="574" rx="28" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>

  <!-- Brand Wordmark -->
  <circle cx="82" cy="86" r="14" fill="#673DE6"/>
  <circle cx="82" cy="86" r="6" fill="#FFFFFF"/>
  <text x="108" y="95" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF" letter-spacing="-0.5">ScholoNix</text>

  <!-- Category Badge -->
  <rect x="68" y="128" width="${badgeWidth}" height="34" rx="17" fill="rgba(196,181,253,0.18)" stroke="rgba(196,181,253,0.45)" stroke-width="1"/>
  <text x="88" y="150" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" fill="#E9D5FF" letter-spacing="1.2">${escapeXml(badge.toUpperCase())}</text>

  <!-- Title -->
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="68" y="${titleStartY + idx * titleLineHeight}" font-family="Arial, Helvetica, sans-serif" font-size="${titleFontSize}" font-weight="700" fill="#FFFFFF" letter-spacing="-1">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}

  <!-- Accent Rule -->
  <rect x="68" y="${accentRuleY}" width="84" height="5" rx="2.5" fill="url(#accentBar)"/>

  <!-- Description -->
  ${descLines
    .map(
      (line, idx) =>
        `<text x="68" y="${descStartY + idx * 31}" font-family="Arial, Helvetica, sans-serif" font-size="20.5" font-weight="400" fill="#DDD6FE">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}

  <!-- Bottom Pill + Domain -->
  <rect x="68" y="520" width="${pillWidth}" height="42" rx="21" fill="rgba(9,173,145,0.22)" stroke="rgba(110,231,183,0.5)" stroke-width="1"/>
  <text x="90" y="547" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="700" fill="#A7F3D0">${escapeXml(footerPill)}</text>
  <text x="68" y="588" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="600" fill="#CBD5E1">www.scholonix.com</text>
</svg>`);
}

async function renderCardWithArt({
  outPath,
  artPath,
  badge,
  title,
  description,
  footerPill,
}) {
  const baseSvg = buildTextOverlaySvg({
    badge,
    title,
    description,
    footerPill,
    compactRight: Boolean(artPath),
  });

  const composites = [];
  if (artPath && fs.existsSync(artPath)) {
    const artW = 468;
    const artH = 408;
    const roundedMask = Buffer.from(
      `<svg width="${artW}" height="${artH}"><rect width="${artW}" height="${artH}" rx="28" fill="#fff"/></svg>`,
    );
    const artBuf = await sharp(artPath)
      .resize(artW, artH, { fit: "cover", position: "center" })
      .composite([{ input: roundedMask, blend: "dest-in" }])
      .png()
      .toBuffer();

    const frameSvg = Buffer.from(
      `<svg width="${artW + 24}" height="${artH + 24}">
        <rect x="2" y="2" width="${artW + 20}" height="${artH + 20}" rx="34" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.32)" stroke-width="2"/>
      </svg>`,
    );
    composites.push({ input: frameSvg, left: 656, top: 99 });
    composites.push({ input: artBuf, left: 668, top: 111 });
  }

  await sharp(baseSvg)
    .composite(composites)
    .jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: "4:2:0" })
    .toFile(outPath);
}

async function main() {
  // 1. WhatsApp-safe JPEG conversion of main 1200x630 homepage banner
  const homePng = path.join(ROOT, "public", "images", "og-scholonix.png");
  const homeJpg = path.join(OUT_DIR, "scholonix-home.jpg");
  await sharp(homePng)
    .resize(1200, 630, { fit: "cover" })
    .jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: "4:2:0" })
    .toFile(homeJpg);
  console.log("OK scholonix-home.jpg", fs.statSync(homeJpg).size, "bytes");

  // 2. Section banners (1200x630 JPEG)
  await renderCardWithArt({
    outPath: path.join(OUT_DIR, "features.jpg"),
    artPath: path.join(ROOT, "public", "images", "features", "admissions.webp"),
    badge: "17 Core Modules",
    title: "All School Management Features",
    description:
      "Admissions, attendance, exams, 12-theme report cards, fee receipts, timetables, payroll, and multilingual apps.",
    footerPill: "One Connected ERP",
  });
  await renderCardWithArt({
    outPath: path.join(OUT_DIR, "mobile-apps.jpg"),
    artPath: path.join(ROOT, "public", "images", "features", "multilingual-themes.webp"),
    badge: "Android & iOS",
    title: "Campus & Driver Mobile Apps",
    description:
      "Dedicated portals for Parents, Students, Teachers, and Bus Drivers in English, Hindi, Bengali, and Arabic RTL.",
    footerPill: "4 Languages · RTL Ready",
  });
  await renderCardWithArt({
    outPath: path.join(OUT_DIR, "pricing.jpg"),
    artPath: path.join(ROOT, "public", "images", "features", "fee-management.webp"),
    badge: "Transparent Pricing",
    title: "Simple Plans Built to Scale",
    description:
      "Compare all 34 modules, check exact GST-inclusive totals, apply live promo codes, and match your campus size.",
    footerPill: "14-Day Free Trial",
  });
  await renderCardWithArt({
    outPath: path.join(OUT_DIR, "blog.jpg"),
    artPath: path.join(ROOT, "public", "images", "features", "homework-materials.webp"),
    badge: "Resources & Guides",
    title: "ScholoNix Blog & Playbooks",
    description:
      "Practical insights for school principals, administrators, and teachers running digital K-12 campuses.",
    footerPill: "School ERP Insights",
  });
  console.log("OK 4 section OG banners");

  // 3. Per-product 1200x630 JPEG banner for all 17 Single Stop Solution modules
  const src = fs.readFileSync(FEATURE_DATA_PATH, "utf8");
  const features = parseFeaturesFromSource(src);
  if (features.length !== 17) {
    throw new Error(`Expected 17 features, parsed ${features.length}`);
  }
  for (const feat of features) {
    const artPath = path.join(ROOT, "public", feat.image.replace(/^\//, ""));
    const outPath = path.join(FEATURES_OUT_DIR, `${feat.slug}.jpg`);
    await renderCardWithArt({
      outPath,
      artPath,
      badge: feat.category,
      title: feat.title,
      description: feat.shortDesc,
      footerPill: "Explore Module →",
    });
    const sz = fs.statSync(outPath).size;
    console.log(`OK features/${feat.slug}.jpg (${Math.round(sz / 1024)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
