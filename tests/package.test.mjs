// The npm package is the stdio server only. The hosted connector runs from the Docker image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

function packedFiles() {
  const out = execSync('npm pack --dry-run --json --ignore-scripts', { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  const [pack] = Array.isArray(parsed) ? parsed : Object.values(parsed);
  return new Set(pack.files.map((f) => f.path));
}

test('the npm package leaves out the hosted connector', () => {
  const hosted = [...packedFiles()].filter((f) => f.startsWith('dist/hosted') || f.startsWith('dist/http.'));
  assert.deepEqual(hosted, []);
});

test('the npm package has every file and dependency the stdio server loads, and no spare code', () => {
  const files = packedFiles();
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const seen = new Set();
  const queue = ['dist/server.js'];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    assert.ok(files.has(file), `${file} is missing from the package`);
    if (!file.endsWith('.js')) continue;
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      if (spec.startsWith('.')) queue.push(posix.join(posix.dirname(file), spec));
      else if (!spec.startsWith('node:')) {
        const name = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
        assert.ok(dependencies[name], `${name} is not a dependency`);
      }
    }
  }
  const spare = [...files].filter((f) => f.startsWith('dist/') && !seen.has(f));
  // api-types.js is an empty module left over from type-only code.
  assert.deepEqual(spare.filter((f) => f !== 'dist/api-types.js'), []);
});
