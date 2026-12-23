-- Connection check only. Do not apply until the hosted change is approved.
create table if not exists public.todos (
  id bigint generated always as identity primary key,
  title text not null
);

insert into public.todos (title)
select 'Blueberry Hills connection check'
where not exists (
  select 1 from public.todos where title = 'Blueberry Hills connection check'
);

grant select on public.todos to anon, authenticated;

alter table public.todos enable row level security;

drop policy if exists "public can read todos" on public.todos;
create policy "public can read todos"
on public.todos
for select
to anon, authenticated
using (true);

alter publication supabase_realtime add table public.todos;
