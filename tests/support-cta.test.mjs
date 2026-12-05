import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as helpers from '../lib/contact-email.ts';

function load(path, mocks = {}) {
  const file = new URL(path, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const require = createRequire(file);
  const mod = { exports: {} };
  new Function('require', 'exports', 'module', outputText)(
    id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), mod.exports, mod,
  );
  return mod.exports;
}

const EmailContact = load('../components/contact/EmailContact.tsx', { '@/lib/contact-email': helpers }).default;
const Donate = load('../app/support/donate.tsx', {
  '@/lib/contact-email': helpers, '@/components/contact/EmailContact': EmailContact,
}).default;
const paymentUrl = 'https://example.org/test-payment';
const methods = [{ title: 'Test payment', url: paymentUrl, enabled: true }];

function checkPage(settings, enabled) {
  const html = renderToStaticMarkup(createElement(Donate, { settings, contactEmails: helpers.fallbackContactEmails }));
  const cta = html.match(/<a href="#direct-giving"[^>]*>(.*?)<\/a>/s);
  assert.ok(cta, 'Hero CTA retains its section anchor');
  assert.equal(cta[1].trim(), enabled ? 'Direct Giving' : 'Support Inquiry');
  const destination = html.match(/<section id="direct-giving"[^>]*>(.*?)<\/section>/s)?.[1];
  assert.ok(destination, 'CTA destination exists');
  if (enabled) {
    assert.ok(destination.includes(`href="${paymentUrl}"`));
  } else {
    assert.ok(destination.includes('Support HOPE Inquiry'));
    assert.ok(destination.includes('Open support inquiry email'));
    assert.ok(destination.includes(helpers.contactMailto(helpers.fallbackContactEmails.support).replaceAll('&', '&amp;')));
    assert.ok(!html.includes(paymentUrl), 'OFF never renders payment links');
  }
  assert.ok(html.includes('href="#ways-to-support"'));
  assert.ok(html.includes('id="ways-to-support"'));
  for (const route of ['Sponsor equipment', 'Donate materials', 'Offer your expertise', 'Workplace giving', 'Alumni mentorship']) assert.ok(html.includes(route));
}

for (const enabled of [true, false]) {
  test(`Support CTA label and destination with donations ${enabled ? 'ON' : 'OFF'}`, () => {
    checkPage({ donationsEnabled: enabled, donationMethods: methods }, enabled);
  });
}

test('CMS OFF overrides an ON environment fallback; missing, malformed and failed settings remain OFF as intended', async () => {
  const previous = [process.env.DONATIONS_ENABLED, process.env.NEXT_PUBLIC_DONATIONS_ENABLED];
  try {
    for (const scenario of ['cms-off', 'missing', 'malformed', 'failure']) {
      process.env.DONATIONS_ENABLED = scenario === 'cms-off' ? 'true' : 'false';
      process.env.NEXT_PUBLIC_DONATIONS_ENABLED = 'true';
      const { getSiteSettings } = load('../sanity/lib/queries.ts', {
        './client': { client: { fetch: async () => {
          if (scenario === 'failure') throw new Error('Simulated settings outage');
          if (scenario === 'missing') return null;
          return { donationsEnabled: scenario === 'malformed' ? 'true' : false, donationMethods: methods };
        } } },
      });
      const settings = await getSiteSettings();
      assert.equal(settings.donationsEnabled, false, scenario);
      checkPage(settings, false);
    }
  } finally {
    for (const [index, key] of ['DONATIONS_ENABLED', 'NEXT_PUBLIC_DONATIONS_ENABLED'].entries()) {
      if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index];
    }
  }
});
