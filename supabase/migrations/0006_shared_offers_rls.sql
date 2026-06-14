-- Snag — let public (gift-link) viewers see prices on a shared list.
--
-- 0001 added public select policies for shared lists + their items, but NOT for
-- offers or price_history. So an anonymous viewer of a shared link got items
-- with empty offers → every row read "Price unavailable" (see lib/sync.ts
-- loadSharedList, which selects offers(*) and price_history(*)).
--
-- These policies expose offers + history ONLY for items that belong to a list
-- whose is_shared = true. Private items remain owner-only (the existing "own …"
-- policies still apply; RLS is permissive, so a row is visible if ANY policy
-- allows it).

drop policy if exists "public shared offers" on public.offers;
create policy "public shared offers" on public.offers
  for select using (
    exists (
      select 1
      from public.items i
      join public.lists l on l.id = i.list_id
      where i.id = offers.item_id and l.is_shared = true
    )
  );

drop policy if exists "public shared price_history" on public.price_history;
create policy "public shared price_history" on public.price_history
  for select using (
    exists (
      select 1
      from public.items i
      join public.lists l on l.id = i.list_id
      where i.id = price_history.item_id and l.is_shared = true
    )
  );
