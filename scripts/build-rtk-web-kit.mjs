import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const rootDir = process.cwd();
const require = createRequire(path.join(rootDir, "package.json"));
const esbuild = require("esbuild");

const uiDistComponentsDir = path.join(
  rootDir,
  "node_modules",
  "@cloudflare",
  "realtimekit-ui",
  "dist",
  "components",
);
const uiPkgJsonPath = path.join(rootDir, "node_modules", "@cloudflare", "realtimekit-ui", "package.json");
const addonsVideoBgPath = path.join(
  rootDir,
  "node_modules",
  "@cloudflare",
  "realtimekit-ui-addons",
  "dist",
  "video-background.js",
);
const addonsPkgJsonPath = path.join(
  rootDir,
  "node_modules",
  "@cloudflare",
  "realtimekit-ui-addons",
  "package.json",
);
const outDir = path.join(rootDir, "public", "rtk-ui");
const outPath = path.join(outDir, "rtk-web-kit.js");
const forceRebuild = process.argv.includes("--force");

function isOutputFresh() {
  if (forceRebuild || !fs.existsSync(outPath)) {
    return false;
  }
  const outStat = fs.statSync(outPath);
  if (outStat.size < 100_000) {
    return false;
  }
  const depMtimes = [uiPkgJsonPath, addonsPkgJsonPath, new URL(import.meta.url)].map((target) =>
    fs.statSync(target).mtimeMs,
  );
  return depMtimes.every((mtime) => outStat.mtimeMs >= mtime);
}

async function main() {
  if (!fs.existsSync(uiDistComponentsDir)) {
    throw new Error(`Missing @cloudflare/realtimekit-ui components at ${uiDistComponentsDir}`);
  }
  if (!fs.existsSync(addonsVideoBgPath)) {
    throw new Error(`Missing @cloudflare/realtimekit-ui-addons at ${addonsVideoBgPath}`);
  }

  if (isOutputFresh()) {
    console.log(`[rtk-web-kit] Up-to-date: ${path.relative(rootDir, outPath)}`);
    return;
  }

  const componentFiles = fs
    .readdirSync(uiDistComponentsDir)
    .filter((file) => /^rtk-.*\.js$/.test(file))
    .sort();

  if (componentFiles.length === 0) {
    throw new Error("No rtk-*.js custom elements found in @cloudflare/realtimekit-ui.");
  }

  const indexModulePath = path.join(uiDistComponentsDir, "index.js");
  const entryLines = [
    ...componentFiles.map(
      (file, index) => `import * as c${index} from ${JSON.stringify(`./${file}`)};`,
    ),
    `import { registerAddons, generateConfig, provideRtkDesignSystem, extendConfig } from ${JSON.stringify(indexModulePath)};`,
    `import RealtimeKitVideoBackground from ${JSON.stringify(addonsVideoBgPath)};`,
    `const componentModules = [${componentFiles.map((_, index) => `c${index}`).join(",")}];`,
    `export function defineAll() {`,
    `  for (const mod of componentModules) {`,
    `    if (typeof mod.defineCustomElement === "function") {`,
    `      mod.defineCustomElement();`,
    `    }`,
    `  }`,
    `}`,
    `defineAll();`,
    `const api = {`,
    `  registerAddons,`,
    `  generateConfig,`,
    `  provideRtkDesignSystem,`,
    `  extendConfig,`,
    `  RealtimeKitVideoBackground,`,
    `  defineAll,`,
    `};`,
    `if (typeof globalThis !== "undefined") {`,
    `  globalThis.__SCHOLONIX_RTK_UI__ = api;`,
    `}`,
    `if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {`,
    `  window.dispatchEvent(new CustomEvent("scholonix:rtk-ui-ready", { detail: api }));`,
    `}`,
    `export {`,
    `  registerAddons,`,
    `  generateConfig,`,
    `  provideRtkDesignSystem,`,
    `  extendConfig,`,
    `  RealtimeKitVideoBackground,`,
    `};`,
  ];

  // 1. Stencil's shared runtime includes a dead lazy-load fallback template import (`./${...}.entry.js`)
  //    even in non-lazy builds; strip that unreachable dynamic import so bundling emits zero warnings.
  // 2. Stencil's non-lazy `proxyCustomElement` (`Un`) omits `componentOnReady()`, which RealtimeKit's
  //    `SyncWithStore` (`p-2m3H6p-Q.js`) calls on child elements; attach `componentOnReady()` to `Un`'s
  //    prototype assignment so every bundled web component resolves its ready promise cleanly.
  const patchStencilRuntimePlugin = {
    name: "patch-stencil-custom-elements-runtime",
    setup(build) {
      build.onLoad({ filter: /[/\\]@cloudflare[/\\]realtimekit-ui[/\\]dist[/\\]components[/\\]p-[^/\\]+\.js$/ }, (args) => {
        const source = fs.readFileSync(args.path, "utf8");
        let replaced = source.replace(
          /import\(`\.\/\$\{[^`]*?\.entry\.js[^`]*?`\)/g,
          'Promise.reject(new Error("Lazy Stencil chunks disabled in single bundle"))',
        );
        if (args.path.endsWith("p-BBHQOrFK.js")) {
          const patchedReady = replaced.replace(
            "disconnectedCallback(){Pn(this),r&&r.call(this)},",
            "disconnectedCallback(){Pn(this),r&&r.call(this)},componentOnReady(){var t=d(this);return t&&t.$?t.$:Promise.resolve(this)},",
          );
          if (patchedReady === replaced) {
            throw new Error("Could not patch Stencil componentOnReady in p-BBHQOrFK.js");
          }
          replaced = patchedReady;
        }
        if (args.path.endsWith("p-2m3H6p-Q.js")) {
          const guardedSync = replaced.replace(
            "n.componentOnReady().then(",
            '(typeof n.componentOnReady==="function"?n.componentOnReady():Promise.resolve(n)).then(',
          );
          if (guardedSync === replaced) {
            throw new Error("Could not patch SyncWithStore componentOnReady guard in p-2m3H6p-Q.js");
          }
          replaced = guardedSync;
        }
        if (replaced === source) {
          return null;
        }
        return {
          contents: replaced,
          loader: "js",
        };
      });
    },
  };

  fs.mkdirSync(outDir, { recursive: true });
  const startedAt = Date.now();
  const result = await esbuild.build({
    stdin: {
      contents: entryLines.join("\n"),
      resolveDir: uiDistComponentsDir,
      sourcefile: "rtk-web-kit-entry.mjs",
      loader: "js",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    outfile: outPath,
    plugins: [patchStencilRuntimePlugin],
    logLevel: "warning",
  });

  if (result.warnings.length > 0) {
    throw new Error(`Unexpected esbuild warnings: ${JSON.stringify(result.warnings)}`);
  }

  const outText = fs.readFileSync(outPath, "utf8");
  if (!outText.includes("rtk-meeting") || !outText.includes("__SCHOLONIX_RTK_UI__")) {
    throw new Error("Generated rtk-web-kit.js is missing expected RealtimeKit UI symbols.");
  }

  const sizeKb = Math.round(Buffer.byteLength(outText, "utf8") / 1024);
  console.log(
    `[rtk-web-kit] Built ${componentFiles.length} components + video-background addon -> ${path.relative(rootDir, outPath)} (${sizeKb} KB in ${Date.now() - startedAt}ms)`,
  );
}

main().catch((err) => {
  console.error("[rtk-web-kit] Build failed:", err);
  process.exitCode = 1;
});
