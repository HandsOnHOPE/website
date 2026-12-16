import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSupportPreview } from '../scripts/check-support-preview.mjs';

const off = '<a href="#direct-giving">Support Inquiry</a><section id="direct-giving"><h2>Support HOPE Inquiry</h2><a href="mailto:a@example.org">Open support inquiry email</a></section>';
test('standalone smoke test verifies the actual CTA and inquiry section', () => {
  checkSupportPreview(off);
  assert.throws(() => checkSupportPreview(off.replace('>Support Inquiry<', '>Direct Giving<')), /donation-OFF/);
  assert.throws(() => checkSupportPreview(off.replace('</section>', '<a href="https://example.org/payment">Pay</a></section>')), /external link/);
  assert.throws(() => checkSupportPreview('<p>Support Inquiry</p>'), /CTA missing/);
});
