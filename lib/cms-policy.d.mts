export const FOUNDATIONAL_STORY_SLUGS: readonly string[];
export function cmsMode(env?: NodeJS.ProcessEnv): 'runtime' | 'synthetic' | 'release';
export function validateStorySlugs(slugs: unknown): string[];
