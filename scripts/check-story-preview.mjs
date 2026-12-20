import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const [base, preflightFile] = process.argv.slice(2);
const { renderedStorySlugs } = JSON.parse(readFileSync(preflightFile, 'utf8'));
const get = async (path) => {
  const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(45000) });
  assert.equal(response.status, 200, path);
  return response.text();
};
const xml = await get('/sitemap.xml');
const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(match => new URL(match[1]).pathname)
  .filter(path => path.startsWith('/stories/')).sort();
assert.deepEqual(paths, renderedStorySlugs.map(slug => '/stories/' + slug).sort(), 'Sitemap story paths must match published plus foundational union');
const work = await get('/our-work');
for (const slug of renderedStorySlugs) {
  assert.ok(work.includes('href="/stories/' + slug + '"'), 'Missing Our Work card for ' + slug);
  await get('/stories/' + slug);
  console.log('Verified story card, sitemap and HTTP 200:', slug);
}
