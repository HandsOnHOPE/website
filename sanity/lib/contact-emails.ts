import 'server-only';
import { cmsMode } from '../../lib/cms-policy.mjs';
import { resolveContactEmails } from '@/lib/contact-email';

export const contactEmailsQuery = `*[_type == "siteSettings" && _id == "siteSettings"][0].contactEmails[]{purpose, recipient, subject, body}`;

/** Read only published settings. Every route works before any CMS configuration is created. */
export async function getContactEmails() {
  const mode = cmsMode();
  if (mode === 'synthetic') return resolveContactEmails(null);
  try {
    const { client } = await import('./client');
    const data = await client.fetch<unknown>(contactEmailsQuery, {}, {
      perspective: 'published', next: { revalidate: 60, tags: ['contact-emails'] },
      signal: AbortSignal.timeout(5000),
    });
    if (mode === 'release' && data !== null && !Array.isArray(data)) throw new Error('Malformed published contact settings');
    return resolveContactEmails(data);
  } catch (error) {
    if (mode === 'release') throw error;
    return resolveContactEmails(null);
  }
}
