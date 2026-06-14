-- Snag — include sublists when a list is shared.
--
-- 0001 + 0006 exposed a shared list, its direct items, and their offers/history
-- to public (gift-link) viewers. But a sublist is a separate list row with
-- is_shared = false, so its rows stayed private and the share page couldn't read
-- them. These policies expose, for a viewer of a shared PARENT list:
--   • the child sublist rows (one level: parent_id points at a shared list),
--   • items in those sublists,
--   • and (by broadening 0006) the offers/price_history of those items.
-- RLS is permissive (a row is visible if ANY policy allows it), so private data
-- that isn't under a shared parent remains owner-only.

-- Child sublists of a shared parent.
drop policy if exists "public shared sublists" on public.lists;
create policy "public shared sublists" on public.lists
  for select using (
    parent_id is not null and exists (
      select 1 from public.lists p
      where p.id = lists.parent_id and p.is_shared = true
    )
  );

-- Items that live in a sublist of a shared parent.
drop policy if exists "public shared sublist items" on public.items;
create policy "public shared sublist items" on public.items
  for select using (
    exists (
      select 1
      from public.lists l
      join public.lists p on p.id = l.parent_id
      where l.id = items.list_id and p.is_shared = true
    )
  );

-- Broaden offers/history: visible when the item's list is shared OR its list's
-- parent is shared (replaces the 0006 versions).
drop policy if exists "public shared offers" on public.offers;
create policy "public shared offers" on public.offers
  for select using (
    exists (
      select 1
      from public.items i
      join public.lists l on l.id = i.list_id
      left join public.lists p on p.id = l.parent_id
      where i.id = offers.item_id and (l.is_shared = true or p.is_shared = true)
    )
  );

drop policy if exists "public shared price_history" on public.price_history;
create policy "public shared price_history" on public.price_history
  for select using (
    exists (
      select 1
      from public.items i
      join public.lists l on l.id = i.list_id
      left join public.lists p on p.id = l.parent_id
      where i.id = price_history.item_id and (l.is_shared = true or p.is_shared = true)
    )
  );
