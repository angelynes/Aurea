-- Aurea push reminders: read only what reminders need.
-- Run this in the Supabase SQL Editor BEFORE deploying the app version that calls it
-- (app/api/reminders/dispatch/route.ts). Safe to run again.
--
-- Why: the reminder checker runs every minute. It used to download each planner whole,
-- photos included (about 1 MB), which used up the free plan's egress on its own. This
-- returns just the parts reminders look at, usually a few kB:
--   tasks and routines that have a time and a reminder (without notes or subtasks),
--   the last few days of check-offs, the three settings reminders use, and recent check-ins.

create or replace function public.aurea_reminder_source(p_user_ids uuid[])
returns table (user_id uuid, data jsonb)
language sql
stable
security invoker
set search_path = public
as $$
  with recent as (select to_char(now() - interval '3 days', 'YYYY-MM-DD') as since)
  select s.user_id, jsonb_build_object(
    'tasks', coalesce((
      select jsonb_agg(
        case when jsonb_typeof(t->'completedDates') = 'array' then
          jsonb_set(t - 'notes' - 'subtasks', '{completedDates}', coalesce((
            select jsonb_agg(d) from jsonb_array_elements_text(t->'completedDates') d where d >= recent.since
          ), '[]'::jsonb))
        else t - 'notes' - 'subtasks' end)
      from jsonb_array_elements(case when jsonb_typeof(s.data->'tasks') = 'array' then s.data->'tasks' else '[]'::jsonb end) t
      where coalesce(t->>'scheduledTime', '') <> ''
        and ((jsonb_typeof(t->'reminders') = 'array' and jsonb_array_length(t->'reminders') > 0)
             or jsonb_typeof(t->'reminderMinutes') = 'number')
        -- a finished one-off task never reminds again
        and not (coalesce(t->>'recurrence', 'none') = 'none'
                 and (t->>'status' = 'completed' or coalesce(t->>'completedAt', '') <> ''))
    ), '[]'::jsonb),
    'habits', coalesce((
      select jsonb_agg(h - 'subtasks')
      from jsonb_array_elements(case when jsonb_typeof(s.data->'habits') = 'array' then s.data->'habits' else '[]'::jsonb end) h
      where coalesce(h->>'scheduledTime', '') <> ''
        and coalesce(h->>'active', 'true') <> 'false'
        and ((jsonb_typeof(h->'reminders') = 'array' and jsonb_array_length(h->'reminders') > 0)
             or jsonb_typeof(h->'reminderMinutes') = 'number')
    ), '[]'::jsonb),
    'habitCompletions', coalesce((
      select jsonb_object_agg(c.key, coalesce((
        select jsonb_agg(d) from jsonb_array_elements_text(c.value) d where d >= recent.since
      ), '[]'::jsonb))
      from jsonb_each(case when jsonb_typeof(s.data->'habitCompletions') = 'object' then s.data->'habitCompletions' else '{}'::jsonb end) c
      where jsonb_typeof(c.value) = 'array'
    ), '{}'::jsonb),
    'settings', jsonb_build_object(
      'timeZone', s.data->'settings'->'timeZone',
      'notificationsEnabled', s.data->'settings'->'notificationsEnabled',
      'checkInReminder', s.data->'settings'->'checkInReminder'
    ),
    'life', jsonb_build_object('checkins', coalesce((
      select jsonb_object_agg(k.key, k.value)
      from jsonb_each(case when jsonb_typeof(s.data->'life'->'checkins') = 'object' then s.data->'life'->'checkins' else '{}'::jsonb end) k
      where k.key >= recent.since
    ), '{}'::jsonb))
  )
  from public.app_state s, recent
  where s.user_id = any(p_user_ids);
$$;

-- Only the server's secret key may call it (the reminder checker on Vercel).
revoke all on function public.aurea_reminder_source(uuid[]) from public, anon, authenticated;
grant execute on function public.aurea_reminder_source(uuid[]) to service_role;
