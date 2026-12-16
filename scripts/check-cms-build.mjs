import { pathToFileURL } from 'node:url';
import { cmsMode, validateStorySlugs } from '../lib/cms-policy.mjs';

// Only read published, public content. Include every story, even malformed records.
const QUERY = '{"settingsCount": count(*[_type == "siteSettings"]), "settings": *[_type == "siteSettings" && _id == "siteSettings"][0]{_id,_type,donationsEnabled}, "stories": *[_type == "projectStory"]{"slug":slug.current,title}, "leaders": count(*[_type == "leader"]), "partners": count(*[_type == "partner"]), "alumni": count(*[_type == "alumniMember"])}';

export async function checkCmsBuild(env = process.env, fetchFn = globalThis.fetch) {
  const mode = env.HOPE_CMS_MODE;
  cmsMode(env);
  const project = env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = env.NEXT_PUBLIC_SANITY_DATASET;
  const apiVersion = env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-11-05';
  if (mode !== 'synthetic' && mode !== 'release') throw new Error('Explicit HOPE_CMS_MODE=synthetic or release required');
  if (!dataset || !/^[a-z0-9_-]+$/.test(dataset)) throw new Error('Valid public dataset required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(apiVersion)) throw new Error('Valid public API version required');
  if (env.DONATIONS_ENABLED !== 'false' || env.NEXT_PUBLIC_DONATIONS_ENABLED !== 'false') throw new Error('Both preview donation fallback flags must be explicitly false');
  if (mode === 'synthetic') {
    if (env.HOPE_PACKAGE_OUTPUT) throw new Error('Synthetic archives must not be retained');
    return { mode, project, dataset, apiVersion, renderedStorySlugs: validateStorySlugs([]).sort() };
  }
  const url = new URL(`https://${project}.api.sanity.io/v${apiVersion}/data/query/${dataset}`);
  url.searchParams.set('query', QUERY);
  url.searchParams.set('perspective', 'published');
  const response = await fetchFn(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Required published CMS query failed (HTTP ${response.status})`);
  const { result } = await response.json();
  if (result?.settingsCount !== 1 || result?.settings?._id !== 'siteSettings' || result.settings._type !== 'siteSettings' || result.settings.donationsEnabled !== false) throw new Error('Expected published siteSettings with donations OFF not found');
  if (!Array.isArray(result.stories) || result.stories.some(item => !item || typeof item.title !== 'string' || !item.title.trim())) throw new Error('Malformed published story response');
  const renderedStorySlugs = validateStorySlugs(result.stories.map(item => item.slug)).sort();
  if (!Number.isInteger(result.leaders) || result.leaders < 1 || !Number.isInteger(result.partners) || result.partners < 1) throw new Error('Release requires published leadership and partner records');
  if (!Number.isInteger(result.alumni) || result.alumni < 0) throw new Error('Invalid published alumni count');
  return { mode, project, dataset, apiVersion, publishedStories: result.stories.length, publishedLeaders: result.leaders, publishedPartners: result.partners, publishedAlumni: result.alumni, renderedStorySlugs, settings: 'siteSettings', donationsEnabled: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await checkCmsBuild())); }
  catch (error) { console.error('CMS preflight failed:', error.message); process.exitCode = 1; }
}
