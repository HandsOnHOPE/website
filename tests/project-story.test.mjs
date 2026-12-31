import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

/**
 * Transpiles and loads a TypeScript file in memory with optional module mocks.
 */
function loadTypeScript(relPath, mocks = {}) {
  const fileUrl = new URL(relPath, import.meta.url);
  const source = readFileSync(fileUrl, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const customRequire = createRequire(fileUrl);
  const wrappedRequire = (id) => {
    if (mocks[id]) {
      return mocks[id];
    }
    return customRequire(id);
  };
  const exports = {};
  const mod = { exports };
  const fn = new Function("require", "exports", "module", outputText);
  fn(wrappedRequire, exports, mod);
  return mod.exports;
}

const { projectStory } = loadTypeScript("../sanity/schemas/projectStory.ts");
const {
  FALLBACK_PROJECT_STORIES,
  FALLBACK_CARD_LIST,
  projectStoriesQuery,
  projectStoryBySlugQuery,
  getProjectStories,
  getProjectStoryBySlug,
} = loadTypeScript("../sanity/lib/queries.ts", {
  "./client": { client: { fetch: async () => [] } },
});

test("projectStory schema defines all required ticket fields and omits featuredOnHome", () => {
  assert.equal(projectStory.name, "projectStory");
  assert.equal(projectStory.title, "Project Story");
  assert.equal(projectStory.type, "document");

  const fields = projectStory.fields.map((f) => f.name);
  assert.ok(fields.includes("title"), "Missing title field");
  assert.ok(fields.includes("slug"), "Missing slug field");
  assert.ok(fields.includes("subtitle"), "Missing subtitle field");
  assert.ok(fields.includes("summary"), "Missing summary field");
  assert.ok(fields.includes("projectStatus"), "Missing projectStatus field");
  assert.ok(fields.includes("heroImage"), "Missing heroImage field");
  assert.ok(fields.includes("body"), "Missing body field");
  assert.ok(fields.includes("order"), "Missing order field");
  assert.ok(!fields.includes("featuredOnHome"), "featuredOnHome should be removed");

  // Validate title rule
  const titleField = projectStory.fields.find((f) => f.name === "title");
  assert.equal(titleField.type, "string");

  // Validate slug rule
  const slugField = projectStory.fields.find((f) => f.name === "slug");
  assert.equal(slugField.type, "slug");

  // Validate body rule (Portable Text blocks and images)
  const bodyField = projectStory.fields.find((f) => f.name === "body");
  assert.equal(bodyField.type, "array");
  const bodyTypes = bodyField.of.map((member) => member.type);
  assert.ok(bodyTypes.includes("block"), "Body must contain block type");
  assert.ok(bodyTypes.includes("image"), "Body must contain image type");

  // Validate heroImage hotspot
  const heroImageField = projectStory.fields.find((f) => f.name === "heroImage");
  assert.equal(heroImageField.type, "image");
  assert.equal(heroImageField.options?.hotspot, true);
});

test("GROQ queries project necessary fields and conditions", () => {
  assert.ok(projectStoriesQuery.includes('_type == "projectStory"'));
  assert.ok(projectStoriesQuery.includes('"slug": slug.current'));
  assert.ok(projectStoriesQuery.includes("heroImage"));
  assert.ok(projectStoriesQuery.includes("order"));
  assert.ok(!projectStoriesQuery.includes("featuredOnHome"));

  assert.ok(projectStoryBySlugQuery.includes('_type == "projectStory"'));
  assert.ok(projectStoryBySlugQuery.includes("slug.current == $slug"));
  assert.ok(projectStoryBySlugQuery.includes("body"));
  assert.ok(!projectStoryBySlugQuery.includes("featuredOnHome"));
});

test("FALLBACK_PROJECT_STORIES contains all 3 foundational stories with baseline orders", () => {
  assert.ok(FALLBACK_PROJECT_STORIES["elis-bike-arm"], "Missing elis-bike-arm fallback");
  assert.ok(FALLBACK_PROJECT_STORIES["ppe-response"], "Missing ppe-response fallback");
  assert.ok(FALLBACK_PROJECT_STORIES["hands-on-beginnings"], "Missing hands-on-beginnings fallback");

  assert.equal(FALLBACK_PROJECT_STORIES["elis-bike-arm"].order, 1);
  assert.equal(FALLBACK_PROJECT_STORIES["ppe-response"].order, 2);
  assert.equal(FALLBACK_PROJECT_STORIES["hands-on-beginnings"].order, 3);

  assert.equal(FALLBACK_CARD_LIST.length, 3);
  assert.equal(FALLBACK_CARD_LIST[0].slug, "elis-bike-arm");
  assert.equal(FALLBACK_CARD_LIST[1].slug, "ppe-response");
  assert.equal(FALLBACK_CARD_LIST[2].slug, "hands-on-beginnings");
});

test("getProjectStories returns fallback stories in order 1, 2, 3 when Sanity is empty or offline", async () => {
  const stories = await getProjectStories();
  assert.equal(stories.length, 3);
  assert.equal(stories[0].slug, "elis-bike-arm");
  assert.equal(stories[0].order, 1);
  assert.equal(stories[1].slug, "ppe-response");
  assert.equal(stories[1].order, 2);
  assert.equal(stories[2].slug, "hands-on-beginnings");
  assert.equal(stories[2].order, 3);
});

test("getProjectStories correctly positions order: 5 story AFTER the 3 foundational stories (orders 1, 2, 3)", async () => {
  const { getProjectStories: getMockStories } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => [
          {
            _id: "story-5",
            title: "Future Milestone Project",
            slug: "future-project",
            subtitle: "Research Build",
            summary: "A 5th priority story.",
            projectStatus: "Active",
            imageUrl: "https://cdn.sanity.io/future-project.jpg",
            order: 5,
          },
        ],
      },
    },
  });

  const stories = await getMockStories();
  assert.equal(stories.length, 4, "Should contain 1 dynamic story + 3 preserved foundational stories");

  // Foundational stories have orders 1, 2, 3; so order 5 must be in 4th position!
  assert.equal(stories[0].slug, "elis-bike-arm");
  assert.equal(stories[1].slug, "ppe-response");
  assert.equal(stories[2].slug, "hands-on-beginnings");
  assert.equal(stories[3].slug, "future-project");
  assert.equal(stories[3].order, 5);
});

test("getProjectStories correctly positions order: 0 story BEFORE the foundational stories", async () => {
  const { getProjectStories: getMockStories } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => [
          {
            _id: "story-top",
            title: "Top Priority Project",
            slug: "top-project",
            subtitle: "Spotlight",
            summary: "Top ranked story.",
            projectStatus: "Active",
            imageUrl: "https://cdn.sanity.io/top-project.jpg",
            order: 0,
          },
        ],
      },
    },
  });

  const stories = await getMockStories();
  assert.equal(stories.length, 4);
  assert.equal(stories[0].slug, "top-project");
  assert.equal(stories[0].order, 0);
  assert.equal(stories[1].slug, "elis-bike-arm");
  assert.equal(stories[2].slug, "ppe-response");
  assert.equal(stories[3].slug, "hands-on-beginnings");
});

test("getProjectStoryBySlug returns static fallback data for foundational slugs when not in Sanity", async () => {
  const eliStory = await getProjectStoryBySlug("elis-bike-arm");
  assert.ok(eliStory, "eliStory should not be null");
  assert.equal(eliStory.isFallback, true);
  assert.equal(eliStory.slug, "elis-bike-arm");
  assert.ok(eliStory.title.includes("Eli’s Bike Arm"));
  assert.ok(Array.isArray(eliStory.paragraphs));
  assert.ok(eliStory.paragraphs.length > 0);

  const ppeStory = await getProjectStoryBySlug("ppe-response");
  assert.ok(ppeStory, "ppeStory should not be null");
  assert.equal(ppeStory.slug, "ppe-response");

  const handStory = await getProjectStoryBySlug("hands-on-beginnings");
  assert.ok(handStory, "handStory should not be null");
  assert.equal(handStory.slug, "hands-on-beginnings");
});

test("getProjectStoryBySlug returns null for completely non-existent slugs", async () => {
  const nonExistent = await getProjectStoryBySlug("unknown-non-existent-story");
  assert.equal(nonExistent, null);
});

test("getProjectStoryBySlug prioritizes Sanity dynamic content over static fallback", async () => {
  const { getProjectStoryBySlug: getMockStoryBySlug } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => ({
          _id: "sanity-eli-arm",
          title: "Eli’s Bike Arm — Updated Sanity Case Study",
          slug: "elis-bike-arm",
          subtitle: "Client Updated Category",
          summary: "Updated introduction from Sanity CMS.",
          projectStatus: "Completed",
          heroImage: { alt: "Custom Eli photo" },
          imageUrl: "https://cdn.sanity.io/updated-eli.jpg",
          order: 10,
          body: [{ _type: "block", children: [{ _type: "span", text: "Sanity rich text body content." }] }],
        }),
      },
    },
  });

  const story = await getMockStoryBySlug("elis-bike-arm");
  assert.ok(story);
  assert.equal(story.isFallback, false);
  assert.equal(story.title, "Eli’s Bike Arm — Updated Sanity Case Study");
  assert.equal(story.subtitle, "Client Updated Category");
  assert.equal(story.projectStatus, "Completed");
  assert.equal(story.order, 10);
  assert.equal(story.heroImage.src, "https://cdn.sanity.io/updated-eli.jpg");
  assert.ok(Array.isArray(story.body));
  assert.equal(story.body.length, 1);
});

test("getProjectStories uses foundational hero image when Sanity item lacks an image", async () => {
  const { getProjectStories: getMockStories } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => [
          {
            _id: "sanity-eli-arm",
            title: "Eli's Bike Arm",
            slug: "elis-bike-arm",
            order: 1,
          },
        ],
      },
    },
  });

  const stories = await getMockStories();
  const eli = stories.find((s) => s.slug === "elis-bike-arm");
  assert.ok(eli);
  assert.equal(eli.imageUrl, "/images/projects/02_Eli_On_Bicycle.jpg");
});

test("getProjectStoryBySlug retains fallback paragraphs and heroImage for Sanity order-only documents", async () => {
  const { getProjectStoryBySlug: getMockStoryBySlug } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => ({
          _id: "sanity-eli-arm",
          title: "Eli's Bike Arm",
          slug: "elis-bike-arm",
          order: 9,
        }),
      },
    },
  });

  const story = await getMockStoryBySlug("elis-bike-arm");
  assert.ok(story);
  assert.equal(story.order, 9);
  assert.equal(story.heroImage?.src, "/images/projects/02_Eli_On_Bicycle.jpg");
  assert.ok(Array.isArray(story.paragraphs));
  assert.ok(story.paragraphs.length > 0);
  assert.equal(story.body, undefined);
});

test("getProjectStoryBySlug rethrows fetch error when slug has no entry in FALLBACK_PROJECT_STORIES", async () => {
  const { getProjectStoryBySlug: getMockStoryBySlug } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": {
      client: {
        fetch: async () => {
          throw new Error("Sanity network failure");
        },
      },
    },
  });

  await assert.rejects(
    async () => {
      await getMockStoryBySlug("dynamic-new-story");
    },
    { message: "Sanity network failure" }
  );

  const fallbackStory = await getMockStoryBySlug("elis-bike-arm");
  assert.ok(fallbackStory);
  assert.equal(fallbackStory.slug, "elis-bike-arm");
  assert.equal(fallbackStory.isFallback, true);
});

test('strict stories: valid empty list retains foundations; malformed data, network failure and collisions fail', async () => {
  const keys = ['HOPE_CMS_MODE', 'NEXT_PUBLIC_SANITY_PROJECT_ID', 'NEXT_PUBLIC_SANITY_DATASET', 'HOPE_EXPECTED_SANITY_DATASET'];
  const before = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, { HOPE_CMS_MODE: 'release', NEXT_PUBLIC_SANITY_PROJECT_ID: '68nicihm', NEXT_PUBLIC_SANITY_DATASET: 'production', HOPE_EXPECTED_SANITY_DATASET: 'production' });
  let response = [];
  const { getProjectStories: list, getProjectStoryBySlug: detail } = loadTypeScript("../sanity/lib/queries.ts", {
    "./client": { client: { fetch: async (_query, _params, options) => {
      assert.equal(options.perspective, 'published');
      if (response instanceof Error) throw response;
      return response;
    } } },
  });
  try {
    assert.deepEqual((await list()).map(s => s.slug), FALLBACK_CARD_LIST.map(s => s.slug));
    response = null;
    assert.equal((await detail('elis-bike-arm')).isFallback, true);
    await assert.rejects(list(), /Malformed published story list/);
    response = [{ title: 'New', slug: 'new-story' }];
    assert.equal((await list()).length, 4);
    response = [{ title: 'Replacement', slug: 'elis-bike-arm' }];
    await assert.rejects(list(), /foundational story slug/);
    response = { title: 'Replacement', slug: 'elis-bike-arm' };
    await assert.rejects(detail('elis-bike-arm'), /foundational story slug/);
    response = new Error('CMS offline');
    await assert.rejects(list(), /CMS offline/);
    await assert.rejects(detail('elis-bike-arm'), /CMS offline/);
  } finally {
    for (const key of keys) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
  }
});

test("Studio slug rule blocks invalid and foundational slugs without querying", async () => {
  const field = projectStory.fields.find((f) => f.name === "slug");
  const rule = { required: () => rule, custom: (validate) => validate };
  const validate = field.validation(rule);
  let calls = 0;
  const context = {
    document: { _id: "drafts.story-a" },
    getClient() { calls++; throw new Error("Unexpected CMS access"); },
  };
  for (const value of [undefined, {}, { current: "" }, { current: "../escape" },
    { current: "UPPER" }, { current: "two--hyphens" }, { current: "elis-bike-arm" },
    { current: "ppe-response" }, { current: "hands-on-beginnings" }]) {
    assert.equal(typeof await validate(value, context), "string");
  }
  assert.equal(calls, 0);
});

test("Studio slug validation reads same type, raw perspective and excludes self versions", async () => {
  const field = projectStory.fields.find((f) => f.name === "slug");
  const rule = { required: () => rule, custom: (validate) => validate };
  const validate = field.validation(rule);
  let taken = false;
  let calls = 0;
  const context = {
    document: { _id: "drafts.story-a" },
    getClient(options) {
      assert.equal(options.apiVersion, "2026-11-05");
      return { withConfig(options) {
        assert.deepEqual(options, { useCdn: false, perspective: "raw" });
        return { async fetch(query, params) {
          calls++;
          assert.match(query, /_type == "projectStory"/);
          assert.ok(query.includes("slug.current == $slug"));
          assert.ok(query.includes("!sanity::versionOf($published)"));
          assert.deepEqual(params, { slug: "future-story", published: "story-a" });
          if (taken instanceof Error) throw taken;
          return taken;
        } };
      } };
    },
  };
  assert.equal(await validate({ current: "future-story" }, context), true);
  taken = true;
  assert.match(await validate({ current: "future-story" }, context), /already in use/);
  taken = null;
  assert.match(await validate({ current: "future-story" }, context), /could not be verified/);
  taken = new Error("network failed");
  assert.match(await validate({ current: "future-story" }, context), /Unable to verify/);
  assert.match(await validate({ current: "future-story" }, {}), /document identity/);
  assert.equal(calls, 4);
});
