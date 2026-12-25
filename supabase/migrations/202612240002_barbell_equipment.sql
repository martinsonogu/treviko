begin;

alter table public.user_fitness_preferences
  drop constraint user_fitness_preferences_equipment_check,
  add constraint user_fitness_preferences_equipment_check check (
    equipment <@ array[
      'dumbbells', 'bench', 'resistance-band', 'pull-up-bar', 'cable-machine',
      'lat-pulldown-machine', 'chest-press-machine', 'leg-extension-machine',
      'leg-curl-machine', 'barbell', 'squat-rack'
    ]
  ),
  add column barbell_notice_pending boolean not null default true;

-- Only rows present at rollout need the announcement.
alter table public.user_fitness_preferences
  alter column barbell_notice_pending set default false;

commit;
