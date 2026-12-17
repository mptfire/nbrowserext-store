// Fail-fast on missing firefox_id for firefox-target entries
// (senior-dev Week 2 slice test requirement) + updates.json shape.

import { describe, expect, it } from "vitest";
import { buildUpdates } from "../src/firefox-updates";
import type { Catalog } from "../src/types";

const base: Catalog = {
  schema: 1,
  generated_at: "2026-12-17T00:00:00Z",
  catalog_pubkey: "npub1test",
  extensions: [
    {
      id: "dev.nbrowserext.test",
      name: "Test",
      version: "1.0.0",
      targets: ["firefox"],
      package_url: "https://blossom.example/t.xpi",
      sha256: "a".repeat(64),
      publisher: { nostr_pubkey: "npub1pub" },
      audit: { status: "pending" },
      source: { repo: "https://example/repo" },
    },
  ],
};

describe("buildUpdates (firefox)", () => {
  it("fails fast when a firefox-target entry has no firefox_id", () => {
    expect(() => buildUpdates(base)).toThrow(/missing firefox_id/);
  });

  it("emits the gecko-keyed updates.json shape with update_hash", () => {
    const catalog = {
      ...base,
      extensions: [{ ...base.extensions[0], firefox_id: "test@nbrowserext.dev" }],
    };
    const addons = buildUpdates(catalog);
    expect(addons).toEqual({
      "test@nbrowserext.dev": {
        updates: [
          {
            version: "1.0.0",
            update_link: "https://blossom.example/t.xpi",
            update_hash: `sha256:${"a".repeat(64)}`,
          },
        ],
      },
    });
  });
});
