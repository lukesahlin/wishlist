-- Snag — let users mark an item as bought/purchased (swipe right in the app).
-- Defaults false so existing items are treated as still-wanted.
alter table public.items
  add column if not exists purchased boolean not null default false;
