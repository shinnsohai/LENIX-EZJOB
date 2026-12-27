-- SECURITY / PRIVACY FIX: worker personal data was publicly readable.
--
-- Before this migration anyone holding the public anon key (i.e. any site
-- visitor) could read every row of worker_profiles and its child tables, and
-- could list and download every CV and certificate file. After it:
--
--   * profile, projects, certifications, references: the worker, an admin,
--     or an employer that worker has a non-withdrawn application with;
--   * CV / certificate files: the same people, via short-lived signed URLs;
--   * employer talent search: search_workers(), trade/experience/skills only,
--     and only for workers who opted in;
--   * public Skill Passport: get_shared_passport(), only while the worker has
--     sharing switched on, and without files, references, health or salary.

begin;

-- ---------------------------------------------------------------------------
-- Who may see a worker's full record
-- ---------------------------------------------------------------------------
create or replace function public.employer_has_application_from(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.applications a
    join public.jobs j on j.id = a.job_id
    where a.worker_id = p_worker_id
      and a.employer_id = auth.uid()
      and j.employer_id = auth.uid()
      and a.status <> 'Withdrawn'
  );
$$;

revoke execute on function public.employer_has_application_from(uuid) from public, anon;
grant execute on function public.employer_has_application_from(uuid) to authenticated;

drop policy "worker_profiles_select_public" on public.worker_profiles;
create policy "worker_profiles_select_authorized"
  on public.worker_profiles for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.employer_has_application_from(user_id)
  );

-- The subqueries below run under worker_profiles' own RLS, so the child
-- tables inherit exactly the rule above.
drop policy "worker_projects_select_public" on public.worker_projects;
create policy "worker_projects_select_authorized"
  on public.worker_projects for select to authenticated
  using (worker_id in (select id from public.worker_profiles));

drop policy "worker_certifications_select_public" on public.worker_certifications;
create policy "worker_certifications_select_authorized"
  on public.worker_certifications for select to authenticated
  using (worker_id in (select id from public.worker_profiles));

drop policy "worker_references_select_public" on public.worker_references;
create policy "worker_references_select_authorized"
  on public.worker_references for select to authenticated
  using (worker_id in (select id from public.worker_profiles));

-- ---------------------------------------------------------------------------
-- An application is now what unlocks a worker's data, so its parties must be
-- fixed: applications_update_participant_or_admin lets an employer update
-- their own rows, which would otherwise include re-pointing worker_id at any
-- worker, or reviving an application the worker withdrew.
-- ---------------------------------------------------------------------------
create or replace function public.guard_application_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new; -- service role / SQL editor / admin
  end if;
  if new.worker_id <> old.worker_id
     or new.employer_id <> old.employer_id
     or new.job_id <> old.job_id then
    raise exception 'The parties of an application cannot be changed';
  end if;
  if old.status = 'Withdrawn' and new.status <> 'Withdrawn' and auth.uid() <> old.worker_id then
    raise exception 'Only the applicant can re-open a withdrawn application';
  end if;
  return new;
end;
$$;

create trigger applications_guard_update
  before update on public.applications
  for each row execute function public.guard_application_update();

-- ---------------------------------------------------------------------------
-- Worker privacy choices (both off by default). A separate owner-only table,
-- not columns on worker_profiles, so the share token is never visible to the
-- employers who can read the profile row.
-- ---------------------------------------------------------------------------
create table public.worker_privacy_settings (
  user_id               uuid primary key references public.profiles(id) on delete cascade,
  visible_to_employers  boolean not null default false,
  share_token           uuid unique,
  updated_at            timestamptz not null default now()
);

alter table public.worker_privacy_settings enable row level security;

create policy "worker_privacy_owner_all"
  on public.worker_privacy_settings for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create trigger worker_privacy_set_updated_at
  before update on public.worker_privacy_settings
  for each row execute function public.set_updated_at();

-- Turning sharing off clears the token, so an old link stops working for
-- good; turning it back on issues a new one.
create or replace function public.set_passport_sharing(p_enabled boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  result uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  insert into public.worker_privacy_settings as s (user_id, share_token)
  values (auth.uid(), case when p_enabled then gen_random_uuid() end)
  on conflict (user_id) do update
    set share_token = case when p_enabled then coalesce(s.share_token, excluded.share_token) end
  returning s.share_token into result;
  return result;
end;
$$;

revoke execute on function public.set_passport_sharing(boolean) from public, anon;
grant execute on function public.set_passport_sharing(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Employer talent search: anonymous summaries of opted-in workers only
-- ---------------------------------------------------------------------------
create or replace function public.search_workers(
  p_skill text default null,
  p_min_experience integer default 0,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  id uuid,
  trade_or_skill text,
  experience_years integer,
  experience_in_country integer,
  skills jsonb,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('EMPLOYER', 'ADMIN')
  ) then
    raise exception 'Only employers can search workers';
  end if;

  return query
  select w.id, w.trade_or_skill, w.experience_years, w.experience_in_country, w.skills,
         count(*) over ()
  from public.worker_profiles w
  join public.worker_privacy_settings s on s.user_id = w.user_id and s.visible_to_employers
  where w.status = 'Active'
    and w.experience_years >= coalesce(p_min_experience, 0)
    and (
      coalesce(trim(p_skill), '') = ''
      or position(lower(trim(p_skill)) in lower(w.trade_or_skill || ' ' || w.skills::text)) > 0
    )
  order by w.composite_score desc nulls last, w.id
  limit least(greatest(coalesce(p_limit, 100), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.search_workers(text, integer, integer, integer) from public, anon;
grant execute on function public.search_workers(text, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Public Skill Passport, only via the worker's own share link
-- ---------------------------------------------------------------------------
create or replace function public.get_shared_passport(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'profile', jsonb_build_object(
      'id', w.id,
      'full_name', w.full_name,
      'trade_or_skill', w.trade_or_skill,
      'experience_years', w.experience_years,
      'experience_in_country', w.experience_in_country,
      'country_of_origin', w.country_of_origin,
      'summary', w.summary,
      'bio', w.bio,
      'photo_url', w.photo_url,
      'media_links', w.media_links,
      'trade_specifics', w.trade_specifics,
      'skills', w.skills,
      'is_verified', w.is_verified,
      'has_cv', coalesce(w.cv_url, '') <> ''
    ),
    'projects', coalesce((
      select jsonb_agg(to_jsonb(p) - 'worker_id' - 'created_at' order by p.year_start desc)
      from public.worker_projects p where p.worker_id = w.id
    ), '[]'::jsonb),
    'certifications', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', c.id, 'cert_name', c.cert_name, 'expiry_date', c.expiry_date)
        order by c.expiry_date)
      from public.worker_certifications c where c.worker_id = w.id
    ), '[]'::jsonb)
  )
  from public.worker_privacy_settings s
  join public.worker_profiles w on w.user_id = s.user_id
  where s.share_token = p_token and w.status = 'Active';
$$;

revoke execute on function public.get_shared_passport(uuid) from public;
grant execute on function public.get_shared_passport(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Files. CVs and certificates become private (signed URLs only). Photos stay
-- viewable by direct link, so a shared passport can show one, but the folder
-- can no longer be listed by strangers.
-- ---------------------------------------------------------------------------
update storage.buckets set public = false where id in ('worker-cvs', 'worker-cert-docs');

drop policy "worker-cvs_select_public" on storage.objects;
drop policy "worker-cert-docs_select_public" on storage.objects;
drop policy "worker-photos_select_public" on storage.objects;

create policy "worker_files_select_authorized"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('worker-cvs', 'worker-cert-docs', 'worker-photos')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or case
           when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
           then public.employer_has_application_from(((storage.foldername(name))[1])::uuid)
           else false
         end
    )
  );

commit;
