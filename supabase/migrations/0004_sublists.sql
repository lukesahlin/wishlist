-- Sublists: one-level nested lists. A list may point at a parent list via
-- parent_id. Top-level lists have parent_id = null. One-level depth is enforced
-- in the app UI (only parent_id = null lists can gain sublists), not by the DB.
--
-- on delete cascade: deleting a parent list drops its child lists, whose items
-- already cascade from the items -> lists FK.
alter table public.lists
  add column if not exists parent_id uuid references public.lists(id) on delete cascade;

create index if not exists lists_parent_idx on public.lists (parent_id);
