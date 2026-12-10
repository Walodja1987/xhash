/**
 * Rasterize brand/*.svg → brand/*.png for social preview + Apple touch icon.
 *
 * Installs sharp into a temp prefix via npm (no package.json dependency).
 * Prefer the Node version in .nvmrc (Node >= 20).
 *
 * Usage:
 *   node scripts/generate-brand-images.js
 *
 * Outputs:
 *   brand/og.png               (1200×630)
 *   brand/apple-touch-icon.png (180×180)
 *
 * Upload those PNGs to your CDN/Cloudflare bucket, then point the og:image and
 * apple-touch-icon URLs in index.html at the public object URLs. 
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const brandDir = path.join(root, "brand");

const jobs = [
  { svg: "og.svg", png: "og.png", width: 1200, height: 630 },
  {
    svg: "apple-touch-icon.svg",
    png: "apple-touch-icon.png",
    width: 180,
    height: 180,
  },
];

function loadSharp() {
  try {
    return require("sharp");
  } catch {
    return null;
  }
}

function installSharp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dapp-starter-sharp-"));
  console.log("Installing sharp (temp) …");
  execFileSync("npm", ["install", "--prefix", tmp, "sharp@0.33.5"], {
    stdio: "inherit",
    cwd: tmp,
  });
  module.paths.unshift(path.join(tmp, "node_modules"));
  const sharp = loadSharp();
  if (!sharp) {
    console.error("Failed to load sharp after install.");
    process.exit(1);
  }
  return { sharp, tmp };
}

let sharp = loadSharp();
let tmpInstall = null;
if (!sharp) {
  ({ sharp, tmp: tmpInstall } = installSharp());
}

const fontCache = path.join(os.tmpdir(), "dapp-starter-fontconfig");
fs.mkdirSync(fontCache, { recursive: true });
process.env.XDG_CACHE_HOME = process.env.XDG_CACHE_HOME || fontCache;

(async () => {
  try {
    for (const job of jobs) {
      const inPath = path.join(brandDir, job.svg);
      const outPath = path.join(brandDir, job.png);
      if (!fs.existsSync(inPath)) {
        console.error("Missing", inPath);
        process.exit(1);
      }
      await sharp(inPath).resize(job.width, job.height).png().toFile(outPath);
      const bytes = fs.statSync(outPath).size;
      console.log(
        `${path.relative(root, inPath)} → ${path.relative(root, outPath)} ${job.width}×${job.height} (${bytes} bytes)`,
      );
    }
  } finally {
    if (tmpInstall) {
      try {
        fs.rmSync(tmpInstall, { recursive: true, force: true });
      } catch {}
    }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
