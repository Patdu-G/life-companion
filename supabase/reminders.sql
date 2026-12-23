-- Wakes the reminder function every five minutes. Run it after setup.sql. `npm run build:remind` fills in
-- PROJECT_URL and PUBLIC_KEY (the publishable key, never a secret one) from .env.local.
-- Safe to run again: a job with the same name is replaced.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule('remind', '*/5 * * * *',
  $$select net.http_post(url := 'PROJECT_URL/functions/v1/remind', headers := '{"Content-Type": "application/json", "apikey": "PUBLIC_KEY"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 30000)$$);

-- Every run leaves a line in a log, so clear out the old ones.
select cron.schedule('remind-tidy', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
