// Public build policy shared by preflight and server-side reads. No credentials.
export const FOUNDATIONAL_STORY_SLUGS = Object.freeze([
  'elis-bike-arm', 'ppe-response', 'hands-on-beginnings',
]);
export function cmsMode(env = process.env) {
  const mode = env.HOPE_CMS_MODE;
  if (mode === undefined) return 'runtime';
  // Direct public references are also available when Next inlines build configuration.
  const project = env === process.env ? process.env.NEXT_PUBLIC_SANITY_PROJECT_ID : env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = env === process.env ? process.env.NEXT_PUBLIC_SANITY_DATASET : env.NEXT_PUBLIC_SANITY_DATASET;
  if (mode === 'synthetic') {
    if (project !== 'buildtest' || dataset !== 'production') throw new Error('Synthetic fixture requires buildtest/production');
  } else if (mode === 'release') {
    if (project !== '68nicihm') throw new Error('Release build target is not the approved HOPE public project');
    if (dataset !== 'production' || env.HOPE_EXPECTED_SANITY_DATASET !== dataset) throw new Error('Explicit expected release dataset production required');
  } else throw new Error('Invalid HOPE_CMS_MODE; unset it for ordinary runtime');
  return mode;
}

// Zero CMS stories is valid. A published foundational replacement requires explicit review.
export function validateStorySlugs(slugs) {
  if (!Array.isArray(slugs)) throw new Error('Published story list is not an array');
  const seen = new Set(FOUNDATIONAL_STORY_SLUGS);
  for (const slug of slugs) {
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid published story slug');
    if (seen.has(slug)) throw new Error('Duplicate or foundational story slug requires review: ' + slug);
    seen.add(slug);
  }
  return [...seen];
}
