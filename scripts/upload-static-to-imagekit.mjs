import fs from "node:fs";
import path from "node:path";
import ImageKit, { toFile } from "@imagekit/nodejs";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), ".env"));
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));

  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
  const urlEndpoint = (
    process.env.IMAGEKIT_URL_ENDPOINT ||
    process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ||
    ""
  ).trim();

  if (!privateKey || !urlEndpoint) {
    console.error("IMAGEKIT_PRIVATE_KEY and NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT must be set.");
    process.exit(1);
  }

  const baseFolder = (process.env.IMAGEKIT_BASE_FOLDER || "/scholonix")
    .trim()
    .replace(/\/+$/, "");
  const targetFolder = `${baseFolder}/static/images`;
  const imagesDir = path.resolve(process.cwd(), "public/images");

  if (!fs.existsSync(imagesDir)) {
    console.log("No public/images directory found.");
    return;
  }

  const files = fs
    .readdirSync(imagesDir)
    .filter((name) => /\.(png|jpe?g|webp|svg|ico)$/i.test(name));

  const client = new ImageKit({ privateKey });
  let uploadedCount = 0;

  for (const fileName of files) {
    const fullPath = path.join(imagesDir, fileName);
    const buffer = fs.readFileSync(fullPath);
    const ext = path.extname(fileName).toLowerCase();
    const mimeType =
      ext === ".png"
        ? "image/png"
        : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".webp"
            ? "image/webp"
            : ext === ".svg"
              ? "image/svg+xml"
              : "image/x-icon";

    const uploadable = await toFile(buffer, fileName, { type: mimeType });
    const res = await client.files.upload({
      file: uploadable,
      fileName,
      folder: targetFolder,
      isPrivateFile: false,
      useUniqueFileName: false,
      overwriteFile: true,
      tags: ["scholonix", "static-asset"],
    });
    uploadedCount += 1;
    console.log(`Uploaded ${fileName} -> ${res.filePath || `${targetFolder}/${fileName}`}`);
  }

  console.log(`Completed static ImageKit sync (${uploadedCount} assets).`);
}

main().catch((err) => {
  console.error("ImageKit static upload failed:", err?.message || err);
  process.exit(1);
});
