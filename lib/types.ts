// "back_in_stock" was removed: Google Shopping only lists buyable offers, so we
// can't reliably detect a stock transition. Re-add it once a stock signal exists.
export type AlertType = "price_drop" | "target_hit";

export interface Wishlist {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  sortOrder: number;
  isShared: boolean;
  shareSlug: string | null;
  /** Parent list id for a sublist; null for top-level lists. One level deep. */
  parentId: string | null;
}

export interface Offer {
  id: string;
  itemId: string;
  retailer: string;
  url: string;
  price: number;
  currency: string;
  inStock: boolean;
  shipping: number;
  fetchedAt: string;
}

export interface PricePoint {
  price: number;
  capturedAt: string;
}

export interface WishlistItem {
  id: string;
  listId: string;
  title: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  retailer: string | null;
  upc: string | null;
  category: string | null;
  notes: string | null;
  targetPrice: number | null;
  mustHave: boolean;
  /** Marked bought/purchased by the user (swipe right). */
  purchased: boolean;
  currency: string;
  /** Price at the moment the user saved the item — used to show "you've saved $X". */
  savedPrice: number | null;
  createdAt: string;
  sortOrder: number;
  offers: Offer[];
  history: PricePoint[];
}

export interface Alert {
  id: string;
  itemId: string;
  itemTitle: string;
  imageUrl: string | null;
  type: AlertType;
  retailer: string;
  oldPrice: number | null;
  newPrice: number;
  currency: string;
  createdAt: string;
  seen: boolean;
}

/** Total cost = price + shipping. The cheapest in-stock offer wins. */
export function totalCost(offer: Offer): number {
  return offer.price + offer.shipping;
}

export function cheapestOffer(item: WishlistItem): Offer | null {
  const inStock = item.offers.filter((o) => o.inStock);
  const pool = inStock.length > 0 ? inStock : item.offers;
  if (pool.length === 0) return null;
  return pool.reduce((best, o) => (totalCost(o) < totalCost(best) ? o : best));
}

/** How much cheaper the best offer is vs. the most expensive in-stock offer. */
export function potentialSavings(item: WishlistItem): number {
  const inStock = item.offers.filter((o) => o.inStock);
  if (inStock.length < 2) return 0;
  const prices = inStock.map(totalCost);
  return Math.max(...prices) - Math.min(...prices);
}
