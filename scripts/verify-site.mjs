import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const ignored = new Set(['.git', '.wrangler', 'node_modules']);
const htmlFiles = [];
const jsFiles = [];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) await walk(join(dir, entry.name));
      continue;
    }
    const path = join(dir, entry.name);
    if (extname(entry.name).toLowerCase() === '.html') htmlFiles.push(path);
    if (extname(entry.name).toLowerCase() === '.js' && !path.includes(join('assets', 'js', 'vendor') + sep)) {
      jsFiles.push(path);
    }
  }
}

await walk(root);

const syntaxFailures = [];
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) syntaxFailures.push({ file, message: result.stderr || result.stdout });
}

function localTarget(from, raw) {
  const value = raw.trim();
  if (!value || /^(?:https?:|mailto:|tel:|data:|javascript:|blob:|//|#)/i.test(value)) return null;
  const clean = value.split(/[?#]/, 1)[0];
  if (!clean) return null;
  const candidate = clean.startsWith('/')
    ? resolve(root, '.' + clean)
    : resolve(dirname(from), clean);
  return candidate;
}

const brokenLinks = [];
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  for (const match of html.matchAll(/\\b(?:href|src)=["']([^"']+)["']/gi)) {
    const target = localTarget(file, match[1]);
    if (!target) continue;
    let ok = false;
    try {
      const info = await stat(target);
      ok = info.isFile();
      if (info.isDirectory()) {
        try { ok = (await stat(join(target, 'index.html'))).isFile(); } catch {}
      }
    } catch {}
    if (!ok) brokenLinks.push({ page: file.slice(root.length + 1), target: match[1] });
  }
}

if (syntaxFailures.length || brokenLinks.length) {
  console.error(JSON.stringify({ syntaxFailures, brokenLinks }, null, 2));
  process.exit(1);
}
console.log(`Site integrity passed: ${jsFiles.length} JavaScript files checked; ${htmlFiles.length} HTML pages and their local links checked.`);
