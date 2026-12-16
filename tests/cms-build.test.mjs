import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCmsBuild } from '../scripts/check-cms-build.mjs';

const safe = { NEXT_PUBLIC_SANITY_DATASET: 'production', NEXT_PUBLIC_DONATIONS_ENABLED: 'false', DONATIONS_ENABLED: 'false' };
const synthetic = { ...safe, HOPE_CMS_MODE: 'synthetic', NEXT_PUBLIC_SANITY_PROJECT_ID: 'buildtest' };
const release = { ...safe, HOPE_CMS_MODE: 'release', NEXT_PUBLIC_SANITY_PROJECT_ID: '68nicihm', HOPE_EXPECTED_SANITY_DATASET: 'production' };
const noNetwork = async () => { throw new Error('Unexpected network request'); };
const result = { settings: { _id: 'siteSettings', _type: 'siteSettings', donationsEnabled: false }, stories: 3, leaders: 2 };

test('synthetic preflight is offline and refuses wrong target or retained ZIP', async () => {
  assert.equal((await checkCmsBuild(synthetic, noNetwork)).mode, 'synthetic');
  await assert.rejects(checkCmsBuild({ ...synthetic, NEXT_PUBLIC_SANITY_PROJECT_ID: '68nicihm' }, noNetwork), /Synthetic fixture/);
  await assert.rejects(checkCmsBuild({ ...synthetic, HOPE_PACKAGE_OUTPUT: '/tmp/test.zip' }, noNetwork), /not be retained/);
  await assert.rejects(checkCmsBuild({ ...synthetic, DONATIONS_ENABLED: 'true' }, noNetwork), /both preview/i);
});
test('release refuses wrong project, absent dataset confirmation, or missing mode before any query', async () => {
  await assert.rejects(checkCmsBuild({ ...release, NEXT_PUBLIC_SANITY_PROJECT_ID: 'a1pyoa63' }, noNetwork), /not the approved/);
  await assert.rejects(checkCmsBuild({ ...release, HOPE_EXPECTED_SANITY_DATASET: '' }, noNetwork), /expected release dataset/);
  await assert.rejects(checkCmsBuild(safe, noNetwork), /Explicit HOPE_CMS_MODE/);
});
test('real release preflight requires public published content, without authorization or writes', async () => {
  const stub = async (url, options) => {
    assert.equal(url.hostname, '68nicihm.api.sanity.io');
    assert.equal(url.searchParams.get('perspective'), 'published');
    assert.equal(options.method, 'GET');
    assert.equal(options.headers.Authorization, undefined);
    return { ok: true, json: async () => ({ result }) };
  };
  assert.equal((await checkCmsBuild(release, stub)).publishedStories, 3);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: false, status: 404 })), /HTTP 404/);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: true, json: async () => ({ result: null }) })), /siteSettings/);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: true, json: async () => ({ result: { ...result, stories: 0 } }) })), /published stories/);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: true, json: async () => ({ result: { ...result, settings: { ...result.settings, donationsEnabled: true } } }) })), /donations OFF/);
});
