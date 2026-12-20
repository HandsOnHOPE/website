import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';

test('CLI-build resolves the reviewed parser override and exercises its HTML manipulation APIs', () => {
  const cliRequire = createRequire(new URL('../node_modules/@sanity/cli-build/package.json', import.meta.url));
  const cli = JSON.parse(readFileSync(new URL('../node_modules/@sanity/cli-build/package.json', import.meta.url), 'utf8'));
  assert.equal(cli.version, '0.2.2', 'Review the version-scoped override when CLI-build changes');
  let dir = dirname(cliRequire.resolve('node-html-parser'));
  let metadata;
  for (;;) {
    try { const parsed = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')); if (parsed.name === 'node-html-parser') { metadata = parsed; break; } } catch { /* walk to package root */ }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  assert.equal(metadata?.version, '9.0.20', 'Review/remove the override with a supported replacement');
  const { parse } = cliRequire('node-html-parser');
  const doc = parse('<html><head><title>Studio</title></head><body><main></main></body></html>');
  const head = doc.querySelector('head');
  assert.ok(head);
  head.append(parse('<script type="importmap">{"imports":{}}</script>'));
  head.insertAdjacentHTML('beforeend', '<script data-fixture="timestamp"></script>');
  assert.ok(doc.querySelector('script[type="importmap"]'));
  assert.ok(doc.querySelector('script[data-fixture="timestamp"]'));
  assert.match(doc.outerHTML, /<title>Studio<\/title>/);
  assert.match(doc.outerHTML, /<main><\/main>/);
});
