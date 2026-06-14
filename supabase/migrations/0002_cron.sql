-- Schedule the price refresh. Runs weekly (Mondays 06:00 UTC) and invokes the
-- edge function. Kept infrequent on purpose: each run re-prices EVERY tracked
-- item across multiple retailers, so a frequent schedule multiplies Apify cost
-- (especially with a residential-proxy, pay-per-result actor). Raise the cadence
-- only if your Apify plan/budget can absorb it.
-- Requires the pg_cron and pg_net extensions (available on Supabase).
--
-- Before applying, set these Postgres settings to your project values (Dashboard
-- → Database → Custom Postgres config, or via SQL as superuser):
--   app.settings.functions_url      = 'https://<project-ref>.functions.supabase.co'
--   app.settings.service_role_key   = '<service-role-key>'

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'snag-refresh-prices',
  '0 6 * * 1',
  $$
  select net.http_post(
    url     := current_setting('app.settings.functions_url') || '/refresh-prices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
    ),
    body    := '{}'::jsonb
  );
  $$
);
