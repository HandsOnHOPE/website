import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function checkSupportPreview(html) {
  const cta = html.match(/<a\b[^>]*\bhref="#direct-giving"[^>]*>(.*?)<\/a>/s);
  assert.ok(cta, 'Support hero CTA missing');
  assert.equal(cta[1].trim(), 'Support Inquiry', 'Expected donation-OFF CTA');
  const section = html.match(/<section\b[^>]*\bid="direct-giving"[^>]*>(.*?)<\/section>/s)?.[1];
  assert.ok(section, 'Support inquiry section missing');
  assert.ok(section.includes('Support HOPE Inquiry'), 'Support inquiry disabled or absent');
  assert.match(section, /href="mailto:/, 'Support email link missing');
  assert.doesNotMatch(section, />\s*Direct Giving\s*</i, 'Direct giving heading should not render in OFF mode');
  assert.doesNotMatch(section, /href="https?:\/\//i, 'Unexpected external link in the OFF giving section');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkSupportPreview(readFileSync(process.argv[2], 'utf8'));
