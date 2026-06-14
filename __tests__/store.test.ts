import { uid, shareSlug } from "@/lib/store";

describe("uid", () => {
  it("produces an RFC4122 v4 uuid", () => {
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uid()).toMatch(v4);
  });

  it("is unique across many calls", () => {
    const set = new Set(Array.from({ length: 1000 }, () => uid()));
    expect(set.size).toBe(1000);
  });
});

describe("shareSlug", () => {
  it("is a url-safe alphanumeric slug", () => {
    expect(shareSlug()).toMatch(/^[a-z0-9]+$/);
  });

  it("is reasonably unique", () => {
    const set = new Set(Array.from({ length: 500 }, () => shareSlug()));
    expect(set.size).toBeGreaterThan(490);
  });
});
