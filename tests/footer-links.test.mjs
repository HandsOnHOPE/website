import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('footer links point to existing static pages', () => {
  const footer = readFileSync(new URL('../components/footer.tsx', import.meta.url), 'utf8');
  const paths = [...footer.matchAll(/\bhref\s*[:=]\s*["'](\/[^"']*)["']/g)].map((match) => match[1]);
  for (const required of ['/', '/alumni', '/history', '/about', '/our-work', '/partners-and-collaborations', '/get-help', '/get-involved', '/contact', '/support']) {
    assert(paths.includes(required), `Missing footer link: ${required}`);
  }
  for (const path of paths) {
    const page = path === '/' ? 'app/page.tsx' : `app${path}/page.tsx`;
    assert(existsSync(new URL(`../${page}`, import.meta.url)), `Missing page for footer link: ${path}`);
  }
});
