-- =====================================================================
--  لوحة التيم — الترقية رقم 2 (من النسخة القديمة للنسخة الجديدة)
--  شغّله مرة واحدة على مشروع فيه schema.sql القديم مطبّق بالفعل.
--  بيفترض إن:
--    • الجداول people / movements / settings موجودة (من schema.sql).
--    • لسه مفيش بيانات حقيقية مهمة (لو فيه، الحركات القديمة بتفضل زي ما هي).
--    • الأسماء في people-template.csv القديمة مش مهمة — سيبها أو امسحها من Table Editor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) الأعمدة الجديدة
-- ---------------------------------------------------------------------
alter table public.people add column if not exists emp_no text;
alter table public.people add column if not exists kind   text;
alter table public.people add column if not exists team   text;

update public.people set kind = 'موظف' where kind is null;

alter table public.people alter column kind set default 'موظف';
alter table public.people alter column kind set not null;

-- ---------------------------------------------------------------------
-- 2) كاجوال بقت «نوع» مش «حالة» — أي حد حالته كاجوال يرجع يارد
-- ---------------------------------------------------------------------
update public.people set status = 'يارد' where status = 'كاجوال';

-- ---------------------------------------------------------------------
-- 3) أسماء اللوكيشنز الجديدة
-- ---------------------------------------------------------------------
update public.people
   set location = 'القاهرة · زهراء المعادي'
 where location = 'القاهرة';

-- ---------------------------------------------------------------------
-- 4) القيود (constraints) الجديدة
-- ---------------------------------------------------------------------
alter table public.people drop constraint if exists people_status_chk;
alter table public.people drop constraint if exists people_location_chk;
alter table public.people drop constraint if exists people_kind_chk;
alter table public.people drop constraint if exists people_team_chk;

alter table public.people
  add constraint people_status_chk   check (status   in ('يارد', 'بريمة', 'إجازة', 'شركة')),
  add constraint people_location_chk check (location in ('أبو رديس', 'القاهرة · زهراء المعادي', 'رأس غارب')),
  add constraint people_kind_chk     check (kind     in ('موظف', 'كاجوال')),
  add constraint people_team_chk     check (team is null or team in ('A-R', 'ZM&GH'));

create unique index if not exists people_emp_no_key
  on public.people (lower(emp_no)) where emp_no is not null;

create index if not exists people_team_idx on public.people (team);
create index if not exists people_kind_idx on public.people (kind);

-- ---------------------------------------------------------------------
-- 5) الإعدادات: شيل كاجوال من الألوان والتصنيف (مع الحفاظ على أي تخصيص)
-- ---------------------------------------------------------------------
update public.settings
   set data = jsonb_build_object(
         'colors', coalesce((data -> 'colors') - 'كاجوال', '{}'::jsonb)
                   || jsonb_build_object(
                        'يارد',  coalesce(data -> 'colors' ->> 'يارد',  '#1d4ed8'),
                        'بريمة', coalesce(data -> 'colors' ->> 'بريمة', '#0f766e'),
                        'إجازة', coalesce(data -> 'colors' ->> 'إجازة', '#7c3aed'),
                        'شركة',  coalesce(data -> 'colors' ->> 'شركة',  '#475569')),
         'work',  coalesce((select jsonb_agg(x) from jsonb_array_elements_text(coalesce(data -> 'work', '[]'::jsonb)) x
                             where x in ('يارد', 'بريمة')), '[]'::jsonb),
         'leave', coalesce((select jsonb_agg(x) from jsonb_array_elements_text(coalesce(data -> 'leave', '[]'::jsonb)) x
                             where x = 'إجازة'), '[]'::jsonb),
         'workTarget',    coalesce(data -> 'workTarget',    '20'::jsonb),
         'leaveTarget',   coalesce(data -> 'leaveTarget',   '10'::jsonb),
         'warnThreshold', coalesce(data -> 'warnThreshold', '3'::jsonb)
       ),
       updated_at = now()
 where id = 1;

-- ---------------------------------------------------------------------
-- 6) الفريق (64 شخص) — نفس اللي في seed-roster.sql
--    A-R   → أبو رديس
--    ZM&GH → القاهرة · زهراء المعادي   (افتراضي — عدّل اللي في رأس غارب)
-- ---------------------------------------------------------------------
insert into public.people (name, emp_no, kind, team, location, status)
values
  ('AMR FAROUK', '193', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('ESLAM SAAD', 'C-102', 'كاجوال', 'A-R', 'أبو رديس', 'يارد'),
  ('Sayed Amin', '245', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Hussein Youssef', 'C-107', 'كاجوال', 'A-R', 'أبو رديس', 'يارد'),
  ('Aly ElGendy', '275', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Bassiouni', 'C-123', 'كاجوال', 'A-R', 'أبو رديس', 'يارد'),
  ('Mubarak Abd ElHamid', '349', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Sherief kamel', 'C-135', 'كاجوال', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Abd ElRazek', '367', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Kareem Essawy', '373', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Gamal', '392', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Soltan', '431', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Hassan Mohamed Hussein', '438', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Serag ElDeen Saied', '510', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Omar Ahmed', '520', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('SAMEH Gaber', '524', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Emad Aly', '542', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Abd ElMoaty', '563', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Ahmed Wagdy', '569', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Ahmed Hashem', '623', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Abd Rahman Samy', '632', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Salah', '701', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Ahmed Samy', '702', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Wafaey Talaat', '721', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Magdy Mahmoud', '748', 'موظف', 'A-R', 'أبو رديس', 'يارد'),
  ('Mohamed Orabi', '366', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Hany Mostafa', 'C-3', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Fathy', '409', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Fathy', 'C-31', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mahmoud Fathy', '415', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('ESMAIL SABRY', 'C-67', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Osama Mohamed', '498', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Gamal', 'C-82', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Abd Razek Mohamed', '525', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Alaa Gaber', 'C-91', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Ahmed Aly', '602', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Lamy Mohamed Mahmoud', 'C-92', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Gomaa', '628', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Hamdy Mohamed Rashwan', 'C-94', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Gharib', '630', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Hany Mahmoud Abbas', 'C-97', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Maged Ahmed', '631', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mostafa Abdo', 'C-105', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Abd ElFattah', '633', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Ashraf', 'C-110', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Tallat', '634', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Adel Ashour Elabd', 'C-113', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Mostafa', '635', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Gamal Abd ElNaser', 'C-126', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Abd ElRaheem', '637', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed Mahmoud Oraby', 'C-127', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Yasser Aly', '715', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ahmed ElSaghir', 'C-128', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Osama Heshmat', '718', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Taher Abo Zaid', 'C-130', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Hashem Ashraf', '722', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Taha Gamal', 'C-132', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Hashem Mohamed Hashem', 'C-139', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mahmoud Sayed Youssef', '741', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Yousef Hussien Mubarak', 'C-140', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Ashraf Aly', '752', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed yassin', 'C-142', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Mohamed Ahmed Gad', '753', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد'),
  ('Salah mohamed', 'C-147', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد')
on conflict (lower(emp_no)) where emp_no is not null do nothing;

-- ---------------------------------------------------------------------
-- 7) تأكيد
-- ---------------------------------------------------------------------
select
  (select count(*) from public.people)                                        as عدد_الأشخاص,
  (select count(*) from public.people where kind = 'موظف')                    as موظفين,
  (select count(*) from public.people where kind = 'كاجوال')                  as كاجوال,
  (select count(*) from public.people where location = 'أبو رديس')            as أبو_رديس,
  (select count(*) from public.people where location = 'القاهرة · زهراء المعادي') as القاهرة,
  (select count(*) from public.people where location = 'رأس غارب')            as رأس_غارب,
  (select count(*) from public.movements)                                     as عدد_الحركات;
