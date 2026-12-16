import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCmsBuild } from '../scripts/check-cms-build.mjs';
import { cmsMode, validateStorySlugs, FOUNDATIONAL_STORY_SLUGS } from '../lib/cms-policy.mjs';

const safe = { NEXT_PUBLIC_SANITY_DATASET: 'production', NEXT_PUBLIC_DONATIONS_ENABLED: 'false', DONATIONS_ENABLED: 'false' };
const synthetic = { ...safe, HOPE_CMS_MODE: 'synthetic', NEXT_PUBLIC_SANITY_PROJECT_ID: 'buildtest' };
const release = { ...safe, HOPE_CMS_MODE: 'release', NEXT_PUBLIC_SANITY_PROJECT_ID: '68nicihm', HOPE_EXPECTED_SANITY_DATASET: 'production' };
const noNetwork = async () => { throw new Error('Unexpected network request'); };
const result = { settingsCount: 1, settings: { _id: 'siteSettings', _type: 'siteSettings', donationsEnabled: false }, stories: [], leaders: 2, partners: 2, alumni: 0 };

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
  const checked = await checkCmsBuild(release, stub);
  assert.equal(checked.publishedStories, 0);
  assert.deepEqual(checked.renderedStorySlugs, [...FOUNDATIONAL_STORY_SLUGS].sort());
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: false, status: 404 })), /HTTP 404/);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: true, json: async () => ({ result: null }) })), /siteSettings/);
  const respond = (patch) => async () => ({ ok: true, json: async () => ({ result: { ...result, ...patch } }) });
  const withStory = await checkCmsBuild(release, respond({ stories: [{ slug: 'future-project', title: 'Future' }] }));
  assert.equal(withStory.publishedStories, 1);
  assert.ok(withStory.renderedStorySlugs.includes('future-project'));
  await assert.rejects(checkCmsBuild(release, respond({ stories: null })), /Malformed published story/);
  await assert.rejects(checkCmsBuild(release, respond({ stories: [{ title: 'No slug' }] })), /Invalid published story slug/);
  await assert.rejects(checkCmsBuild(release, respond({ stories: [{ slug: 'elis-bike-arm', title: 'Replacement' }] })), /foundational story slug/);
  await assert.rejects(checkCmsBuild(release, respond({ stories: [{ slug: 'future-project', title: 'A' }, { slug: 'future-project', title: 'B' }] })), /Duplicate/);
  await assert.rejects(checkCmsBuild(release, respond({ leaders: 0 })), /leadership and partner/);
  await assert.rejects(checkCmsBuild(release, respond({ partners: 0 })), /leadership and partner/);
  await assert.rejects(checkCmsBuild(release, respond({ alumni: -1 })), /alumni count/);
  await assert.rejects(checkCmsBuild(release, respond({ settingsCount: 2 })), /siteSettings/);
  await assert.rejects(checkCmsBuild(release, async () => ({ ok: true, json: async () => ({ result: { ...result, settings: { ...result.settings, donationsEnabled: true } } }) })), /donations OFF/);
});

test('CMS mode refuses unsafe settings outside preflight; runtime stays unflagged', () => {
  assert.equal(cmsMode({}), 'runtime');
  assert.equal(cmsMode(synthetic), 'synthetic');
  assert.equal(cmsMode(release), 'release');
  assert.throws(() => cmsMode({ ...release, HOPE_CMS_MODE: 'synthetic' }), /Synthetic fixture/);
  assert.throws(() => cmsMode({ HOPE_CMS_MODE: 'typo' }), /Invalid HOPE_CMS_MODE/);
  assert.throws(() => validateStorySlugs(['../escape']), /Invalid published story slug/);
});
