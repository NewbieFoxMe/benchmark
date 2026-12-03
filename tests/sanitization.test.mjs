import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'vendor']);
const TEXT_EXT = new Set(['.html', '.js', '.mjs', '.ts', '.tsx', '.css', '.json', '.md', '.svg']);

// Hardware model names, GPU SKUs, architectures, internal endpoints, and internal whitepaper specifics must stay absent.
const FORBIDDEN_PATTERNS = [
  /\b(b300|b200|h100|h200|gb200|a100|l40s)\b/i,
  /\brtx\b/i,
  /\bpro\s*6000\b/i,
  /\b6000d\b/i,
  /\b(blackwell|hopper|ada\s*lovelace)\b/i,
  /\bsm(90|100|103|120)\b/i,
  /\bnvfp4\b/i,
  /\b(roce|nvlink|pcie)\b/i,
  /\bgpu00\d\b/i,
  /172\.16\./,
  /gitlab\.dev\.supranett/i,
  /\b(atcoder|arxivmath|hmmt|ruler|funQuestions)\b/i,
  /黄金接受率|合成文本实测|配对 Bootstrap|3,600 秒|4,608/,
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else if ([...TEXT_EXT].some((ext) => entry.name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

test('repository contains zero concrete hardware model names or internal endpoints', async () => {
  const files = (await walk(ROOT)).filter(
    (f) => !f.endsWith('tests/sanitization.test.mjs') && !f.endsWith('public/data/arena-text.json') && !f.endsWith('package-lock.json'),
  );
  assert.ok(files.length >= 20, `expected >= 20 files scanned, got ${files.length}`);

  const findings = [];
  for (const file of files) {
    const content = await readFile(file, 'utf8');
    for (const pattern of FORBIDDEN_PATTERNS) {
      const match = content.match(pattern);
      if (match) findings.push(`${file.replace(ROOT, '')}: matched "${match[0]}"`);
    }
  }
  assert.deepEqual(findings, [], `Unexpected hardware/internal identifiers found:\n${findings.join('\n')}`);
});

test('public web assets and app source contain zero GitHub repo links', async () => {
  const webFiles = [
    ...(await walk(join(ROOT, 'public'))),
    ...(await walk(join(ROOT, 'src'))),
    join(ROOT, 'index.html'),
  ].filter((f) => !f.endsWith('public/data/arena-text.json'));
  const hits = [];
  for (const file of webFiles) {
    const content = await readFile(file, 'utf8');
    const m = content.match(/https?:\/\/github\.com\/[^\s"'<>)]+/i);
    if (m) hits.push(`${file.replace(ROOT, '')}: ${m[0]}`);
  }
  assert.deepEqual(hits, []);
});
