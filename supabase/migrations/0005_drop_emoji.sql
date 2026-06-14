-- Snag — drop the vestigial lists.emoji column. Emoji was removed from the data
-- model (lib/types.ts no longer has it; mappers don't read or write it), so the
-- column just carries a dead default. Safe to drop; nothing references it.
alter table public.lists
  drop column if exists emoji;
