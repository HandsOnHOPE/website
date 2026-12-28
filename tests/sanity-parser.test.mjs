import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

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

test('all locked jsdom consumers resolve the patched parse5 and retain DOM parsing behavior', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const packages = Object.entries(lock.packages);
  const parsers = packages.filter(([path]) => path.endsWith('/parse5'));
  assert.ok(parsers.length, 'Expected parse5 in the lockfile');
  for (const [path, metadata] of parsers) {
    assert.equal(metadata.version, '8.1.1', `Review the parse5 security override at ${path} before changing it`);
  }
  const consumers = packages.filter(([, metadata]) => metadata.dependencies?.parse5);
  assert.ok(consumers.length, 'Expected parser consumers in the lockfile');
  for (const [path] of consumers) {
    const consumerRequire = createRequire(new URL(`../${path}/package.json`, import.meta.url));
    let dir = dirname(consumerRequire.resolve('parse5'));
    let metadata;
    for (;;) {
      try { const parsed = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')); if (parsed.name === 'parse5') { metadata = parsed; break; } } catch { /* walk to package root */ }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    assert.equal(metadata?.version, '8.1.1', `Unexpected installed parse5 from ${path}`);
    if (!path.endsWith('/jsdom')) continue;
    const rootRequire = createRequire(import.meta.url);
    const { JSDOM } = rootRequire(join(fileURLToPath(new URL('..', import.meta.url)), path));
    const dom = new JSDOM('<!doctype html><main>HOPE &amp; community</main>');
    try {
      const main = dom.window.document.querySelector('main');
      assert.equal(main.textContent, 'HOPE & community');
      main.innerHTML = '<strong>Student engineering</strong>';
      assert.equal(main.querySelector('strong').textContent, 'Student engineering');
      assert.match(dom.serialize(), /<strong>Student engineering<\/strong>/);
      assert.equal(JSDOM.fragment('<p>Community</p>').querySelector('p').textContent, 'Community');
    } finally { dom.window.close(); }
  }
});

test('both Sanity sanitizers retain HTML sanitization behavior with the patched parser', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const sanitizers = Object.keys(lock.packages).filter(path => path.endsWith('/isomorphic-dompurify'));
  assert.ok(sanitizers.length, 'Expected Sanity sanitizer dependencies');
  const rootRequire = createRequire(import.meta.url);
  for (const path of sanitizers) {
    const purify = rootRequire(join(fileURLToPath(new URL('..', import.meta.url)), path));
    const result = purify.sanitize('<p>HOPE <strong>community</strong></p><script>fixture</script>');
    assert.match(result, /<p>HOPE <strong>community<\/strong><\/p>/, path);
    assert.doesNotMatch(result, /<script/i, path);
  }
});
