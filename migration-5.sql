-- =====================================================================
--  لوحة التيم — الترقية رقم 5
--  خانة الوظيفة (Current Position) + الـ 43 شخص الجديد + وظيفة الفريق كله
-- ---------------------------------------------------------------------
--  شغّله مرة واحدة في: Supabase → SQL Editor → New query → Run
--  آمن لو اشتغل أكتر من مرة: مش بيكرّر أشخاص، ومش بيلمس وظيفة حد متعدّلة بإيده.
--
--  اللي بيعمله بالترتيب:
--    1) يضيف عمود position لجدول people
--    2) يدخل الـ 43 شخص الجديد (واللي موجود بالفعل بيتخطّاه)
--    3) يكمّل عمود الوظيفة لكل الفريق (106 شخص) — بس للخانات الفاضية
--    4) تأكيد الأرقام + قايمة اللي لسه من غير وظيفة
--
--  القواعد اللي اتبنت عليها بيانات الـ 43:
--    • team:  A/R → A-R  |  ZM و GH و ZM&GH → ZM&GH
--    • location: A-R → أبو رديس  |  ZM&GH → القاهرة · زهراء المعادي
--    • kind:  كود يبدأ بـ C- → كاجوال، غير كده → موظف
--    • status: يارد لكل حد جديد · sort_order: 100
--  الوظايف (الخطوة 3) متاخدة من شيت All TRS Man Power Data زي ما هي.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) عمود الوظيفة
-- ---------------------------------------------------------------------
alter table public.people add column if not exists position text;

comment on column public.people.position is 'الوظيفة الحالية (Current Position) — نص حر، اختياري';

-- ---------------------------------------------------------------------
-- 2) الـ 43 شخص الجديد
-- ---------------------------------------------------------------------
with v (name, emp_no, kind, team, location, status, position, sort_order) as (
  values
  ('Ahmed Aly ElSayed', '277', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'OP1', 100),
  ('Hosam Tarek', '302', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Service Supervisor 2', 100),
  ('Ahmed Yousef', '304', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Service Supervisor 2', 100),
  ('Mubarak Hassan', '305', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Maintenance Supervisor', 100),
  ('Mahmoud Ragab', '437', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'OP1', 100),
  ('Mohamed Gaber', '501', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Admin', 100),
  ('Hossam Wagdy', '509', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Service Specialist', 100),
  ('Mohamed Samy', '526', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'OP2', 100),
  ('Moustafa Abd ElRady', '555', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Mechanic', 100),
  ('Omar ElSharqawy', '566', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Service Supervisor 2', 100),
  ('Samir Megherby', '620', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Crew Supervisor', 100),
  ('Tamer Tarek', '624', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Jam Training supervisor', 100),
  ('Mohamed Adel', '627', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Mechanic', 100),
  ('MOHAMED MEHESN', '629', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Admin', 100),
  ('Shuruq Emad', '662', 'موظف', 'A-R', 'أبو رديس', 'يارد', 'Admin', 100),
  ('Shehata Hemida', '682', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Worker', 100),
  ('Mohamed Gamal Mohamed', '717', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Operations Coordinator', 100),
  ('Amr Aly', '723', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Crew Supervisor', 100),
  ('Yousef Gamal', '733', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'H1', 100),
  ('Mohanad Shahin', '749', 'موظف', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Admin', 100),
  ('Mohamed Mansour', 'C-56', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('MOHAMED ANTER', 'C-60', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mahmoud Araby', 'C-61', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('Mahmoud Raafat', 'C-62', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('Samy Fathi', 'C-73', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('MOHAMED OSAMA', 'C-83', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('WALID HARBY HUSSEIN', 'C-86', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('HASSAN ABD ELBAKI', 'C-89', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('AHMED HESHAME MOHAMED', 'C-120', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mostafa Mohamed Ahmed', 'C-124', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mohamed Abd Elhady', 'C-129', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('YASMIN KAMAL', 'C-131', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Omar Mohamed Salem', 'C-133', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mohamed Hossam Mohamed', 'C-134', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mohamed ElSayed Ahmed Sleem', 'C-136', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mahmoud GAMAL Mohamed Ibrahim', 'C-137', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Amina Mahmoud Farag', 'C-138', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mohamed Nasr Mohamed', 'C-141', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Mahmoud Abd ElFattah Abd ElHamid', 'C-143', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('Mohamed Soudy Sayed', 'C-145', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('Mohamed slama', 'C-146', 'كاجوال', 'ZM&GH', 'القاهرة · زهراء المعادي', 'يارد', 'Casual', 100),
  ('Wafaa Mohamed', 'C-148', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100),
  ('Shehab Mohamed Ahmed Sayed', 'C-149', 'كاجوال', 'A-R', 'أبو رديس', 'يارد', 'Casual', 100)
)
insert into public.people (name, emp_no, kind, team, location, status, position, sort_order)
select v.name, v.emp_no, v.kind, v.team, v.location, v.status, v.position, v.sort_order::int
from v
where not exists (
  select 1 from public.people p
  where p.emp_no is not null and lower(p.emp_no) = lower(v.emp_no)
);

-- ---------------------------------------------------------------------
-- 3) وظيفة الفريق كله (106 شخص)
--    بيكمّل الوظيفة بس لو الخانة فاضية — أي تعديل يدوي مش بيتغيّر.
-- ---------------------------------------------------------------------
with v (emp_no, position) as (
  values
  ('193', 'Admin'),
  ('245', 'OP 3'),
  ('275', 'OP 2'),
  ('277', 'OP1'),
  ('302', 'Service Supervisor 2'),
  ('304', 'Service Supervisor 2'),
  ('305', 'Maintenance Supervisor'),
  ('349', 'OP2'),
  ('366', 'OP2'),
  ('367', 'OP1'),
  ('373', 'OP2'),
  ('392', 'OP2'),
  ('409', 'OP3'),
  ('415', 'OP3'),
  ('431', 'OP1'),
  ('437', 'OP1'),
  ('438', 'OP1'),
  ('498', 'OP2'),
  ('501', 'Admin'),
  ('509', 'Service Specialist'),
  ('510', 'OP2'),
  ('520', 'OP1'),
  ('524', 'OP1'),
  ('525', 'Crew Supervisor'),
  ('526', 'OP2'),
  ('542', 'OP2'),
  ('555', 'Mechanic'),
  ('563', 'FE1'),
  ('566', 'Service Supervisor 2'),
  ('569', 'OP2'),
  ('602', 'OP1'),
  ('620', 'Crew Supervisor'),
  ('623', 'OP1'),
  ('624', 'Jam Training supervisor'),
  ('627', 'Mechanic'),
  ('628', 'Crew Supervisor'),
  ('629', 'Admin'),
  ('630', 'Service Supervisor'),
  ('631', 'OP2'),
  ('632', 'OP1'),
  ('633', 'OP2'),
  ('634', 'OP2'),
  ('635', 'Mechanic'),
  ('637', 'OP1'),
  ('662', 'Admin'),
  ('682', 'Worker'),
  ('701', 'H1'),
  ('702', 'H1'),
  ('715', 'Crew Supervisor'),
  ('717', 'Operations Coordinator'),
  ('718', 'Field Supervisor'),
  ('721', 'Crew Supervisor'),
  ('722', 'Crew Supervisor'),
  ('723', 'Crew Supervisor'),
  ('733', 'H1'),
  ('741', 'H2'),
  ('748', 'OP1'),
  ('749', 'Admin'),
  ('752', 'Field Supervisor'),
  ('753', 'OP1'),
  ('C-3', 'Casual'),
  ('C-31', 'Casual'),
  ('C-56', 'Casual'),
  ('C-60', 'Casual'),
  ('C-61', 'Casual'),
  ('C-62', 'Casual'),
  ('C-67', 'Casual'),
  ('C-73', 'Casual'),
  ('C-82', 'Casual'),
  ('C-83', 'Casual'),
  ('C-86', 'Casual'),
  ('C-89', 'Casual'),
  ('C-91', 'Casual'),
  ('C-92', 'Casual'),
  ('C-94', 'Casual'),
  ('C-97', 'Casual'),
  ('C-102', 'Casual'),
  ('C-105', 'Casual'),
  ('C-107', 'Casual'),
  ('C-110', 'Casual'),
  ('C-113', 'Casual'),
  ('C-120', 'Casual'),
  ('C-123', 'Casual'),
  ('C-124', 'Casual'),
  ('C-126', 'Casual'),
  ('C-127', 'Casual'),
  ('C-128', 'Casual'),
  ('C-129', 'Casual'),
  ('C-130', 'Casual'),
  ('C-131', 'Casual'),
  ('C-132', 'Casual'),
  ('C-133', 'Casual'),
  ('C-134', 'Casual'),
  ('C-135', 'Casual'),
  ('C-136', 'Casual'),
  ('C-137', 'Casual'),
  ('C-138', 'Casual'),
  ('C-139', 'Casual'),
  ('C-140', 'Casual'),
  ('C-141', 'Casual'),
  ('C-142', 'Casual'),
  ('C-143', 'Casual'),
  ('C-145', 'Casual'),
  ('C-146', 'Casual'),
  ('C-148', 'Casual'),
  ('C-149', 'Casual')
)
update public.people p
   set position = v.position
  from v
 where p.emp_no is not null
   and lower(p.emp_no) = lower(v.emp_no)
   and v.position is not null
   and (p.position is null or btrim(p.position) = '');

-- ---------------------------------------------------------------------
-- 4) تأكيد
-- ---------------------------------------------------------------------
select
  (select count(*) from public.people where active)                                  as عدد_الأشخاص,
  (select count(*) from public.people where position is not null and btrim(position) <> '') as عندهم_وظيفة,
  (select count(*) from public.people where position is null or btrim(position) = '') as من_غير_وظيفة,
  (select count(*) from public.people where team = 'A-R')                            as فريق_AR,
  (select count(*) from public.people where team = 'ZM&GH')                          as فريق_ZM,
  (select count(*) from public.people where kind = 'كاجوال')                         as كاجوال,
  (select count(*) from public.people where kind = 'موظف')                           as موظفين;

-- مين لسه من غير وظيفة (متوقع: C-147 — موجود في الموقع بس مش في الشيت)
select emp_no, name, team, kind
  from public.people
 where position is null or btrim(position) = ''
 order by name;
