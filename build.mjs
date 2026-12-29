import { cpSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
await build({
  entryPoints: ['cloud/cloud.mjs'],
  bundle: true,
  format: 'esm',
  outfile: 'public/cloud.js',
});
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
// A deployed worker is self-contained. Invalidate its cache whenever the
// engine or worker changes. Unbundled development builds stay network-first.
await build({
  entryPoints: ['public/worker.mjs'],
  bundle: true,
  format: 'esm',
  outfile: 'dist/worker.mjs',
});
const workerVersion = createHash('sha256')
  .update(readFileSync('dist/worker.mjs'))
  .digest('hex');
writeFileSync('dist/sw.js',readFileSync('public/sw.js','utf8')
  .replace("const workerVersion = ''", "const workerVersion = '" + workerVersion + "'"));
if (existsSync('amplify_outputs.json'))
  copyFileSync('amplify_outputs.json', 'dist/amplify_outputs.json');
console.log('Static build ready in dist/');
