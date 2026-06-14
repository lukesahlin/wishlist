import { priceProvider, isLivePricing } from "@/lib/priceProvider";

// With no Supabase/Apify env vars set in the test environment, build() returns
// the UrlProvider fallback. It derives real data from the URL and never invents
// prices or offers (no simulated/demo data anywhere in the app).
describe("UrlProvider (fallback when live pricing is off)", () => {
  it("live pricing is off when nothing is configured", () => {
    expect(isLivePricing).toBe(false);
  });

  it("resolveFromUrl derives a title from the url slug", async () => {
    const r = await priceProvider.resolveFromUrl("https://www.target.com/p/espresso-machine");
    expect(r.title).toBe("Espresso Machine");
    expect(r.retailer).toBe("Target");
  });

  it("resolveFromUrl never invents a price, image, or upc", async () => {
    const r = await priceProvider.resolveFromUrl("https://www.bestbuy.com/site/x");
    expect(r.price).toBeNull();
    expect(r.imageUrl).toBeNull();
    expect(r.upc).toBeNull();
    expect(r.retailer).toBe("Bestbuy");
  });

  it("matchOffers returns no offers (no simulated retailers)", async () => {
    const offers = await priceProvider.matchOffers({ upc: "700000000123", title: "Headphones" });
    expect(offers).toEqual([]);
  });
});
