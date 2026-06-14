-- Snag — user preferences: how big a price drop must be before we alert.
-- alert_sensitivity is the minimum drop, in percent of the previous price, that
-- raises a price_drop alert. 0 = any drop. (currency already lives on profiles.)
alter table public.profiles
  add column if not exists alert_sensitivity numeric(5,2) not null default 0;
