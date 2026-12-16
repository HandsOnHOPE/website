import { sanityFetch, SanityLive } from "@/sanity/lib/live";
import { cmsMode } from "@/lib/cms-policy.mjs";
import { client } from "@/sanity/lib/client";
import { partnersQuery, type Partner } from "@/sanity/queries/partners";
import PartnersHero from "./_components/partners-hero";
import FeaturedAffiliation from "./_components/featured-affiliation";
import InstitutionalPartners from "./_components/institutional-partners";
import { fallbackPartners } from "./_components/fallback-partners";
import PartnershipCTA from "./_components/partnership-cta";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("Partners & Collaborations", "Discover our institutional partners, academic collaborations, and global affiliation with e-NABLE supporting Hands on Prosthetic Engineering.", "/partners-and-collaborations");

export const dynamic = "force-dynamic";

async function getPartners(): Promise<Partner[]> {
    const mode = cmsMode();
    if (mode === 'synthetic') return fallbackPartners;
    try {
        const data = mode === 'release' ? await client.fetch(partnersQuery, {}, { perspective: 'published', signal: AbortSignal.timeout(10000) }) : (await sanityFetch({ query: partnersQuery })).data;
        const partners = data as Partner[] | null;
        if (mode === 'release' && (!Array.isArray(partners) || !partners.length || partners.some(p => !p || typeof p._id !== 'string' || !p._id.trim() || typeof p.name !== 'string' || !p.name.trim()))) throw new Error('Release requires valid published partners');
        if (partners?.length) return partners;
    } catch (error) {
        if (mode === 'release') throw error;
        console.error("Failed to fetch partners from Sanity", error);
    }
    return fallbackPartners;
}

export default async function PartnersAndCollaborationsPage() {
    const partners = await getPartners();
    const featured = partners.find((p) => p.category === "primary-network");
    const others = partners.filter((p) => p !== featured);

    return (
        <main className="min-h-screen bg-white text-[#1a273d]">
            <PartnersHero />
            {featured && <FeaturedAffiliation partner={featured} />}
            <InstitutionalPartners partners={others} />
            <PartnershipCTA />
            {cmsMode() !== 'synthetic' && <SanityLive />}
        </main>
    );
}
