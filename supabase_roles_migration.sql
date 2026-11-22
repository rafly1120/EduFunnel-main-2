-- Niskala: peran Admin dan Staf. Aman dijalankan ulang; tidak menghapus data.
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create or replace function public.is_niskala_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_profiles where user_id = auth.uid() and role = 'admin'); $$;

create or replace function public.create_niskala_profile()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.user_profiles (user_id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''), 'staff')
  on conflict (user_id) do update set full_name = excluded.full_name, email = excluded.email;
  return new;
end;
$$;

create or replace function public.prevent_niskala_self_role_change()
returns trigger language plpgsql set search_path = public
as $$
begin
  if old.user_id = auth.uid() and old.role is distinct from new.role then
    raise exception 'Admin tidak dapat mengubah perannya sendiri.';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_niskala_self_role_change on public.user_profiles;
create trigger prevent_niskala_self_role_change before update on public.user_profiles
for each row execute procedure public.prevent_niskala_self_role_change();

drop trigger if exists on_auth_user_created_niskala on auth.users;
create trigger on_auth_user_created_niskala after insert on auth.users
for each row execute procedure public.create_niskala_profile();

insert into public.user_profiles (user_id, full_name, email, role)
select id, coalesce(raw_user_meta_data ->> 'full_name', ''), coalesce(email, ''), 'staff'
from auth.users on conflict (user_id) do nothing;

grant usage on schema public to authenticated;
grant select, update on public.user_profiles to authenticated;
drop policy if exists "Users can read own profile" on public.user_profiles;
drop policy if exists "Admins can read all profiles" on public.user_profiles;
drop policy if exists "Admins can update profiles" on public.user_profiles;
create policy "Users can read own profile" on public.user_profiles
for select to authenticated using (user_id = auth.uid());
create policy "Admins can read all profiles" on public.user_profiles
for select to authenticated using (public.is_niskala_admin());
create policy "Admins can update profiles" on public.user_profiles
for update to authenticated using (public.is_niskala_admin()) with check (public.is_niskala_admin());

alter table public.daily_channel_traffic enable row level security;
drop policy if exists "Signed-in users can add daily traffic" on public.daily_channel_traffic;
drop policy if exists "Signed-in users can edit daily traffic" on public.daily_channel_traffic;
drop policy if exists "Admins can add daily traffic" on public.daily_channel_traffic;
drop policy if exists "Admins can edit daily traffic" on public.daily_channel_traffic;
create policy "Admins can add daily traffic" on public.daily_channel_traffic
for insert to authenticated with check (public.is_niskala_admin());
create policy "Admins can edit daily traffic" on public.daily_channel_traffic
for update to authenticated using (public.is_niskala_admin()) with check (public.is_niskala_admin());
drop policy if exists "Signed-in users can read daily traffic" on public.daily_channel_traffic;
create policy "Signed-in users can read daily traffic" on public.daily_channel_traffic
for select to authenticated using (auth.uid() is not null);
grant select, insert, update on public.daily_channel_traffic to authenticated;
grant usage, select on sequence public.daily_channel_traffic_id_seq to authenticated;

-- Setelah migrasi, ganti email dan jalankan perintah ini untuk menetapkan Admin pertama:
-- update public.user_profiles set role = 'admin' where email = 'email-anda@kampus.ac.id';
