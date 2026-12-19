-- Aurea widget: a light read and small, version-checked saves for the iPhone and Mac widgets.
-- Run this in the Supabase SQL Editor after schema.sql and safe-sync.sql. Safe to run again.
--
-- Why: the planner is one JSON record per person, with recipe and project photos inside it.
-- Widgets have little memory, so they read a trimmed copy (no photos, only nearby days) and
-- save only the piece they changed. Both functions run as the signed-in person, so the
-- existing row-level security still decides what they can see and change.

-- 1. Read: what the widgets show, without photos.
create or replace function public.aurea_widget_snapshot()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'version', s.version,
    'tasks', coalesce(s.data->'tasks', '[]'::jsonb),
    'habits', coalesce(s.data->'habits', '[]'::jsonb),
    'categories', coalesce(s.data->'categories', '[]'::jsonb),
    'habitCompletions', coalesce(s.data->'habitCompletions', '{}'::jsonb),
    'settings', coalesce(s.data->'settings', '{}'::jsonb) - 'profileImage',
    'externalEvents', coalesce((
      select jsonb_agg(e) from jsonb_array_elements(
        case when jsonb_typeof(s.data->'externalEvents') = 'array' then s.data->'externalEvents' else '[]'::jsonb end) e
      where left(e->>'start', 10) between to_char(now() - interval '2 days', 'YYYY-MM-DD')
                                      and to_char(now() + interval '3 days', 'YYYY-MM-DD')
    ), '[]'::jsonb),
    'kitchen', jsonb_build_object(
      'meals', coalesce((
        select jsonb_agg(m) from jsonb_array_elements(
          case when jsonb_typeof(s.data->'kitchen'->'meals') = 'array' then s.data->'kitchen'->'meals' else '[]'::jsonb end) m
        where m->>'date' between to_char(now() - interval '8 days', 'YYYY-MM-DD')
                             and to_char(now() + interval '8 days', 'YYYY-MM-DD')
      ), '[]'::jsonb),
      'recipes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', r->'id', 'title', r->'title', 'minutes', r->'minutes', 'serves', r->'serves',
          'ingredients', coalesce(r->'ingredients', '[]'::jsonb)))
        from jsonb_array_elements(
          case when jsonb_typeof(s.data->'kitchen'->'recipes') = 'array' then s.data->'kitchen'->'recipes' else '[]'::jsonb end) r
      ), '[]'::jsonb),
      'groceries', coalesce(s.data->'kitchen'->'groceries', '[]'::jsonb),
      'groceryChecks', coalesce(s.data->'kitchen'->'groceryChecks', '{}'::jsonb),
      'groceryCleared', coalesce(s.data->'kitchen'->'groceryCleared', '{}'::jsonb),
      'mealLabels', coalesce(s.data->'kitchen'->'mealLabels', '{}'::jsonb),
      'restaurants', coalesce((
        select jsonb_agg(jsonb_build_object('id', p->'id', 'name', p->'name'))
        from jsonb_array_elements(
          case when jsonb_typeof(s.data->'kitchen'->'restaurants') = 'array' then s.data->'kitchen'->'restaurants' else '[]'::jsonb end) p
      ), '[]'::jsonb),
      'visits', coalesce((
        select jsonb_agg(jsonb_build_object('id', v->'id', 'restaurantId', v->'restaurantId', 'date', v->'date', 'slot', v->'slot', 'time', v->'time'))
        from jsonb_array_elements(
          case when jsonb_typeof(s.data->'kitchen'->'visits') = 'array' then s.data->'kitchen'->'visits' else '[]'::jsonb end) v
        where v->>'date' between to_char(now() - interval '2 days', 'YYYY-MM-DD')
                             and to_char(now() + interval '3 days', 'YYYY-MM-DD')
      ), '[]'::jsonb)
    )
  )
  from public.app_state s
  where s.user_id = auth.uid();
$$;

-- 2. Save: apply small changes, but only if nobody saved since the version the widget read.
--    patches is a list like [{"op": "set", "path": ["tasks", "3"], "value": {...}},
--                            {"op": "append", "path": ["kitchen", "groceries"], "value": {...}}].
--    Returns the new version, or null when another device saved first (the widget then
--    reads again and retries). The web app sees the new version and merges it as usual.
create or replace function public.aurea_widget_patch(patches jsonb, expected_version bigint)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_data jsonb;
  patch jsonb;
  path text[];
  i int;
  new_version bigint;
begin
  select data into new_data from public.app_state
  where user_id = auth.uid() and version = expected_version;
  if not found then
    return null;
  end if;

  for patch in select * from jsonb_array_elements(patches) loop
    path := array(select jsonb_array_elements_text(patch->'path'));
    if coalesce(array_length(path, 1), 0) = 0 then
      continue;
    end if;
    -- Make sure every parent object exists ("kitchen", "habitCompletions"…).
    for i in 1 .. array_length(path, 1) - 1 loop
      if coalesce(jsonb_typeof(new_data #> path[1:i]), 'null') = 'null' then
        new_data := jsonb_set(new_data, path[1:i], '{}'::jsonb, true);
      end if;
    end loop;
    if patch->>'op' = 'append' then
      if coalesce(jsonb_typeof(new_data #> path), 'null') <> 'array' then
        new_data := jsonb_set(new_data, path, '[]'::jsonb, true);
      end if;
      new_data := jsonb_insert(new_data, path || '-1'::text, patch->'value', true);
    else
      new_data := jsonb_set(new_data, path, patch->'value', true);
    end if;
  end loop;

  new_data := jsonb_set(new_data, '{lastUpdatedAt}',
    to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), true);

  update public.app_state
  set data = new_data, updated_at = now()
  where user_id = auth.uid() and version = expected_version
  returning version into new_version;

  return new_version;
end;
$$;

revoke all on function public.aurea_widget_snapshot() from public, anon;
revoke all on function public.aurea_widget_patch(jsonb, bigint) from public, anon;
grant execute on function public.aurea_widget_snapshot() to authenticated;
grant execute on function public.aurea_widget_patch(jsonb, bigint) to authenticated;
