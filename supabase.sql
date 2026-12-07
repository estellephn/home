-- À coller dans Supabase > SQL Editor > Run

create table public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  author     text not null,
  day        date not null,
  emoji      text,
  label      text not null,
  created_at timestamptz not null default now()
);

create index tasks_day_idx on public.tasks (day);

alter table public.tasks enable row level security;

-- Les deux comptes voient tout ; chacun n’écrit / supprime que ses propres tâches.
create policy "lecture couple" on public.tasks
  for select to authenticated using (true);

create policy "ajout perso" on public.tasks
  for insert to authenticated with check (user_id = auth.uid());

create policy "suppression perso" on public.tasks
  for delete to authenticated using (user_id = auth.uid());

-- Synchronisation en direct entre les deux téléphones
alter publication supabase_realtime add table public.tasks;
