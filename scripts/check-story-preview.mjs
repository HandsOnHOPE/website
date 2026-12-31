import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const [base, preflightFile] = process.argv.slice(2);
const { renderedStorySlugs } = JSON.parse(readFileSync(preflightFile, 'utf8'));
const get = async (path) => {
  const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(45000) });
  assert.equal(response.status, 200, path);
  return response.text();
};
const origin = 'https://www.handsonhope.ngo';
const xml = await get('/sitemap.xml');
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]));
assert.ok(urls.length > 0, 'Sitemap must not be empty');
for (const url of urls) assert.equal(url.origin, origin, `Unexpected sitemap origin: ${url.href}`);
const robots = await get('/robots.txt');
assert.ok(robots.split(/\r?\n/).includes(`Sitemap: ${origin}/sitemap.xml`), 'robots.txt must advertise the canonical sitemap');

// Inspect actual Next-rendered metadata, not just source constants.
function checkCanonical(html, path) {
  const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1];
  const tags = [...html.matchAll(/<(?:link|meta)\b[^>]*>/gi)].map(match => match[0]);
  const canonical = tags.filter(tag => attr(tag, 'rel') === 'canonical');
  const og = tags.filter(tag => attr(tag, 'property') === 'og:url');
  const expected = new URL(path, origin).href;
  assert.equal(canonical.length, 1, `${path} requires exactly one canonical link`);
  assert.equal(og.length, 1, `${path} requires exactly one Open Graph URL`);
  assert.equal(new URL(attr(canonical[0], 'href')).href, expected, `${path} canonical link`);
  assert.equal(new URL(attr(og[0], 'content')).href, expected, `${path} Open Graph URL`);
}
for (const route of ['/', '/about', '/partners-and-collaborations']) checkCanonical(await get(route), route);
const paths = urls
  .map(url => url.pathname)
  .filter(path => path.startsWith('/stories/')).sort();
assert.deepEqual(paths, renderedStorySlugs.map(slug => '/stories/' + slug).sort(), 'Sitemap story paths must match published plus foundational union');
const work = await get('/our-work');
for (const slug of renderedStorySlugs) {
  assert.ok(work.includes('href="/stories/' + slug + '"'), 'Missing Our Work card for ' + slug);
  checkCanonical(await get('/stories/' + slug), '/stories/' + slug);
  console.log('Verified story card, sitemap and HTTP 200:', slug);
}

console.log('Canonical www metadata, story sitemap and robots checks passed.');
