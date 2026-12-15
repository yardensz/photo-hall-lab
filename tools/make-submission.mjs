// Builds one plain-text file with all first-party source code, for academic submission.
// Usage: node tools/make-submission.mjs   ->   submission/photo-hall-lab_source_code.txt
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['index.html', 'styles.css', 'physics.mjs', 'format.mjs', 'plots.mjs', 'info.mjs', 'app.mjs', 'tests/physics.test.mjs', 'tests/ui.test.mjs', 'tools/make-submission.mjs', 'tools/browser-check.mjs', 'tools/make-ui-report.mjs'];

const bar = '='.repeat(78);
let out = `Photo-Hall Laboratory - first-party source code\n`;
out += `Repository: https://github.com/yardensz/photo-hall-lab\n`;
out += `Files: ${files.join(', ')}\n`;
out += `Third-party code: none included in this file. The page loads KaTeX 0.16.11 (MIT license) from vendor/katex/ for equation typesetting; the library is not first-party code and is not reproduced here.\n\n`;
for (const f of files) {
  const text = readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n');
  out += `${bar}\nFILE: ${f}\n${bar}\n${text.endsWith('\n') ? text : text + '\n'}\n`;
}
mkdirSync(join(root, 'submission'), { recursive: true });
const target = join(root, 'submission', 'photo-hall-lab_source_code.txt');
writeFileSync(target, out, 'utf8');
console.log(`Wrote ${target} (${out.length} characters, ${files.length} files)`);
