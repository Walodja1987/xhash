/**
 * Minify an HTML file.
 *
 * Keeps the readable source; writes a smaller copy.
 * Uses npx html-minifier-terser (no package.json dependency).
 *
 * Usage:
 *   node scripts/minify-app-html.js
 *   node scripts/minify-app-html.js --in path/to/in.html
 *   node scripts/minify-app-html.js --out path/to/out.html
 *   node scripts/minify-app-html.js --in path/to/in.html --out path/to/out.html
 *
 * Defaults: index.html → index.min.html (or <name>.min.html next to the input).
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");

function defaultOut(srcPath) {
  const dir = path.dirname(srcPath);
  const base = path.basename(srcPath, path.extname(srcPath));
  return path.join(dir, `${base}.min.html`);
}

function parseArgs(argv) {
  let inPath = null;
  let outPath = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--in" || a === "-i") {
      inPath = String(argv[++i] || "").trim();
      continue;
    }
    if (a.startsWith("--in=")) {
      inPath = a.slice("--in=".length).trim();
      continue;
    }
    if (a === "--out" || a === "-o") {
      outPath = String(argv[++i] || "").trim();
      continue;
    }
    if (a.startsWith("--out=")) {
      outPath = a.slice("--out=".length).trim();
      continue;
    }
    console.error("Unknown argument:", a);
    console.error("Use --in <path> and/or --out <path>");
    process.exit(1);
  }
  return { inPath, outPath };
}

const { inPath, outPath } = parseArgs(process.argv.slice(2));
const src = path.resolve(root, inPath || "index.html");
const out = path.resolve(outPath || defaultOut(src));

if (!fs.existsSync(src)) {
  console.error("Missing", src);
  process.exit(1);
}

fs.mkdirSync(path.dirname(out), { recursive: true });

const html = fs.readFileSync(src, "utf8");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "minify-html-"));
const tmpSrc = path.join(tmpDir, path.basename(src));
fs.writeFileSync(tmpSrc, html);

const args = [
  "--yes",
  "html-minifier-terser@7",
  tmpSrc,
  "--collapse-whitespace",
  "--remove-comments",
  "--minify-css",
  "true",
  "--minify-js",
  "true",
  "--minify-urls",
  "false",
  "-o",
  out,
];

try {
  execFileSync("npx", args, { stdio: "inherit", cwd: root });
} finally {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
}

const before = fs.statSync(src).size;
const after = fs.statSync(out).size;
const pct = (((before - after) / before) * 100).toFixed(1);
console.log(
  `${path.relative(root, src)} ${before} → ${path.relative(root, out)} ${after} bytes (−${pct}%)`,
);
