import { pathToFileURL } from 'node:url';

// Public project identifier, not a credential. Replacing this target requires review.
const HOPE_PROJECT = '68nicihm';
const SYNTHETIC_PROJECT = 'buildtest';
const QUERY = '{"settings": *[_type == "siteSettings" && _id == "siteSettings"][0]{_id,_type,donationsEnabled}, "stories": count(*[_type == "projectStory" && defined(slug.current)]), "leaders": count(*[_type == "leader"])}';

export async function checkCmsBuild(env = process.env, fetchFn = globalThis.fetch) {
  const mode = env.HOPE_CMS_MODE;
  const project = env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = env.NEXT_PUBLIC_SANITY_DATASET;
  const apiVersion = env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-11-05';
  if (mode !== 'synthetic' && mode !== 'release') throw new Error('Explicit HOPE_CMS_MODE=synthetic or release required');
  if (!dataset || !/^[a-z0-9_-]+$/.test(dataset)) throw new Error('Valid public dataset required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(apiVersion)) throw new Error('Valid public API version required');
  if (env.DONATIONS_ENABLED !== 'false' || env.NEXT_PUBLIC_DONATIONS_ENABLED !== 'false') throw new Error('Both preview donation fallback flags must be explicitly false');
  if (mode === 'synthetic') {
    if (project !== SYNTHETIC_PROJECT || dataset !== 'production') throw new Error('Synthetic fixture requires buildtest/production');
    if (env.HOPE_PACKAGE_OUTPUT) throw new Error('Synthetic archives must not be retained');
    return { mode, project, dataset, apiVersion };
  }
  if (project !== HOPE_PROJECT) throw new Error('Release build target is not the approved HOPE public project');
  if (!env.HOPE_EXPECTED_SANITY_DATASET || env.HOPE_EXPECTED_SANITY_DATASET !== dataset) throw new Error('Explicit independently verified expected release dataset required');
  const url = new URL(`https://${project}.api.sanity.io/v${apiVersion}/data/query/${dataset}`);
  url.searchParams.set('query', QUERY);
  url.searchParams.set('perspective', 'published');
  const response = await fetchFn(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Required published CMS query failed (HTTP ${response.status})`);
  const { result } = await response.json();
  if (result?.settings?._id !== 'siteSettings' || result.settings._type !== 'siteSettings' || result.settings.donationsEnabled !== false) throw new Error('Expected published siteSettings with donations OFF not found');
  if (!Number.isInteger(result.stories) || result.stories < 1 || !Number.isInteger(result.leaders) || result.leaders < 1) throw new Error('Release requires published stories and leadership records');
  return { mode, project, dataset, apiVersion, publishedStories: result.stories, publishedLeaders: result.leaders, settings: 'siteSettings' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await checkCmsBuild())); }
  catch (error) { console.error('CMS preflight failed:', error.message); process.exitCode = 1; }
}
