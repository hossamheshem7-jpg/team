-- =====================================================================
--  لوحة التيم — قاعدة البيانات + صلاحيات الوصول (RLS)
--  شغّل الملف ده كله مرة واحدة في: Supabase → SQL Editor → New query → Run
--  تقدر تشغّله أكتر من مرة، مش بيبوّظ حاجة (idempotent).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) الإعدادات (صف واحد بس، بيتعدّل من شاشة الإعدادات في الموقع)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id          smallint primary key default 1,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null,
  constraint settings_single_row check (id = 1)
);

-- ---------------------------------------------------------------------
-- 2) الأشخاص (الحالة الحالية لكل شخص)
-- ---------------------------------------------------------------------
create table if not exists public.people (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  location    text not null,
  status      text not null,
  sort_order  integer not null default 100,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint people_location_chk check (location in ('أبو رديس', 'القاهرة', 'رأس غارب')),
  constraint people_status_chk   check (status   in ('يارد', 'بريمة', 'إجازة', 'شركة', 'كاجوال'))
);

create index if not exists people_name_idx     on public.people (lower(name));
create index if not exists people_location_idx on public.people (location);
create index if not exists people_status_idx   on public.people (status);

-- ---------------------------------------------------------------------
-- 3) الحركات (تاريخ كل تغيير — الحالة الحالية = آخر حركة)
-- ---------------------------------------------------------------------
create table if not exists public.movements (
  id                bigserial primary key,
  person_id         uuid not null references public.people (id) on delete cascade,
  from_location     text,
  to_location       text not null,
  from_status       text,
  to_status         text not null,
  changed_at        timestamptz not null default now(),
  changed_by        uuid references auth.users (id) on delete set null,
  changed_by_email  text,
  source            text not null default 'web' check (source in ('web', 'telegram', 'import')),
  note              text
);

create index if not exists movements_person_time_idx on public.movements (person_id, changed_at desc);
create index if not exists movements_time_idx        on public.movements (changed_at desc);

-- ---------------------------------------------------------------------
-- 4) تسجيل الحركة تلقائيًا مع أي تغيير في people
--    • تعديل من الموقع  → changed_by = المستخدم، source = 'web'
--    • تعديل من تليجرام → changed_by = null،    source = 'telegram'
-- ---------------------------------------------------------------------
create or replace function public.log_person_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid    uuid;
  v_email  text;
  v_source text;
  v_hdr    text;
begin
  v_uid := auth.uid();

  -- هيدر اختياري: الدالة بتبعت x-source: telegram
  begin
    v_hdr := coalesce(current_setting('request.headers', true), '{}')::jsonb ->> 'x-source';
  exception when others then
    v_hdr := null;
  end;

  v_source := case
    when v_uid is not null then 'web'
    when v_hdr = 'telegram' then 'telegram'
    else 'import'
  end;

  if v_uid is not null then
    select u.email into v_email from auth.users u where u.id = v_uid;
  end if;

  if tg_op = 'INSERT' then
    insert into public.movements
      (person_id, from_location, to_location, from_status, to_status,
       changed_by, changed_by_email, source)
    values
      (new.id, null, new.location, null, new.status,
       v_uid, v_email, v_source);
    return new;
  end if;

  if new.location is distinct from old.location
     or new.status is distinct from old.status then

    insert into public.movements
      (person_id, from_location, to_location, from_status, to_status,
       changed_by, changed_by_email, source)
    values
      (new.id, old.location, new.location, old.status, new.status,
       v_uid, v_email, v_source);

    new.updated_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists people_log_change on public.people;

create trigger people_log_change
  before insert or update on public.people
  for each row execute function public.log_person_change();

-- ---------------------------------------------------------------------
-- 5) الصلاحيات (RLS)
--    القاعدة: أي حد مسجّل دخول (المشرفين العشرة) يقرأ ويكتب.
--             الزوار غير المسجلين (anon) ممنوعين تمامًا.
-- ---------------------------------------------------------------------
alter table public.people    enable row level security;
alter table public.movements enable row level security;
alter table public.settings  enable row level security;

-- صلاحيات الجداول
revoke all on public.people    from anon;
revoke all on public.movements from anon;
revoke all on public.settings  from anon;

grant select, insert, update, delete on public.people    to authenticated;
grant select                         on public.movements to authenticated;
grant select, insert, update         on public.settings  to authenticated;
grant usage, select on sequence public.movements_id_seq  to authenticated;

-- people: قراءة وكتابة للمسجلين فقط
drop policy if exists people_read   on public.people;
drop policy if exists people_insert on public.people;
drop policy if exists people_update on public.people;
drop policy if exists people_delete on public.people;

create policy people_read   on public.people for select to authenticated using (true);
create policy people_insert on public.people for insert to authenticated with check (true);
create policy people_update on public.people for update to authenticated using (true) with check (true);
create policy people_delete on public.people for delete to authenticated using (true);

-- movements: قراءة فقط للمسجلين. الإضافة بتحصل من الـ trigger فوق،
-- فمفيش حد يقدر يزوّر تاريخ حركة.
drop policy if exists movements_read on public.movements;
create policy movements_read on public.movements for select to authenticated using (true);

-- settings: قراءة وتعديل للمسجلين
drop policy if exists settings_read   on public.settings;
drop policy if exists settings_insert on public.settings;
drop policy if exists settings_write  on public.settings;

create policy settings_read   on public.settings for select to authenticated using (true);
create policy settings_insert on public.settings for insert to authenticated with check (true);
create policy settings_write  on public.settings for update to authenticated using (true) with check (true);

-- ---------------------------------------------------------------------
-- 6) الإعدادات الافتراضية
--    شغل/إجازة: يارد + بريمة = شغل، إجازة = إجازة، شركة + كاجوال = لا شيء
-- ---------------------------------------------------------------------
insert into public.settings (id, data)
values (1, jsonb_build_object(
  'colors', jsonb_build_object(
    'يارد',   '#1d4ed8',
    'بريمة',  '#0f766e',
    'إجازة',  '#7c3aed',
    'شركة',   '#475569',
    'كاجوال', '#be123c'
  ),
  'work', jsonb_build_array('يارد', 'بريمة'),
  'leave', jsonb_build_array('إجازة'),
  'workTarget', 20,
  'leaveTarget', 10,
  'warnThreshold', 3
))
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 7) التحديث اللحظي (Realtime) — كل الموبايلات تتحدّث لوحدها
-- ---------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.people;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.movements;
  exception when duplicate_object then null;
  end;
end $$;

-- ---------------------------------------------------------------------
-- 8) تأكيد سريع
-- ---------------------------------------------------------------------
select
  (select count(*) from public.people)    as عدد_الأشخاص,
  (select count(*) from public.movements) as عدد_الحركات,
  (select data -> 'work' from public.settings where id = 1) as حالات_الشغل;
