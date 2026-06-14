import { money, retailerFromUrl, timeAgo, titleFromUrl } from "@/lib/format";

describe("money", () => {
  it("formats USD with two decimals", () => {
    expect(money(79.5)).toBe("$79.50");
  });

  it("returns an em dash for null/undefined", () => {
    expect(money(null)).toBe("—");
    expect(money(undefined)).toBe("—");
  });

  it("honors a non-USD currency", () => {
    expect(money(10, "GBP")).toContain("10");
  });

  it("falls back to a dollar string for an invalid currency code", () => {
    expect(money(5, "NOTACURRENCY")).toBe("$5.00");
  });
});

describe("retailerFromUrl", () => {
  it("capitalizes the base host", () => {
    expect(retailerFromUrl("https://www.amazon.com/dp/123")).toBe("Amazon");
    expect(retailerFromUrl("https://target.com/p/x")).toBe("Target");
  });

  it("returns 'Store' for an unparseable url", () => {
    expect(retailerFromUrl("not a url")).toBe("Store");
  });
});

describe("titleFromUrl", () => {
  it("humanizes a descriptive slug", () => {
    expect(titleFromUrl("https://www.target.com/p/espresso-machine")).toBe("Espresso Machine");
  });

  it("prefers the descriptive slug over an opaque ASIN segment", () => {
    expect(
      titleFromUrl("https://www.amazon.com/Apple-AirPods-Pro-2nd-Generation/dp/B0BDHB9Y8H")
    ).toBe("Apple Airpods Pro Generation");
  });

  it("ignores opaque sku segments and returns null", () => {
    expect(titleFromUrl("https://www.amazon.com/dp/B0BDHB9Y8H")).toBeNull();
    expect(titleFromUrl("not a url")).toBeNull();
  });
});

describe("timeAgo", () => {
  it("reports 'just now' for the current instant", () => {
    expect(timeAgo(new Date().toISOString())).toBe("just now");
  });

  it("reports minutes for a recent time", () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60000).toISOString();
    expect(timeAgo(fiveMinAgo)).toBe("5m ago");
  });

  it("reports hours", () => {
    const threeHrAgo = new Date(Date.now() - 3 * 3600000).toISOString();
    expect(timeAgo(threeHrAgo)).toBe("3h ago");
  });
});
