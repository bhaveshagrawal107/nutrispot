-- ==========================================================================
-- MESSFINDER - SUPABASE DATABASE SCHEMA & ROW LEVEL SECURITY (RLS)
-- Paste this into Supabase Dashboard -> SQL Editor -> Run
-- Ensures every user can only edit their OWN data!
-- ==========================================================================

-- 1. User Profiles (linked to Supabase Auth users — passwords live in auth.users!)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student','owner','ngo','admin')),
  full_name text not null,
  phone text,
  college text,
  hostel text,
  created_at timestamptz default now()
);
alter table profiles enable row level security;
create policy "Users can view own profile" on profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);
create policy "Users can insert own profile" on profiles for insert with check (auth.uid() = id);

-- 2. Messes
create table if not exists messes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text check (category in ('veg','non-veg','both')) default 'both',
  address text,
  landmark text,
  description text,
  contact_phone text,
  timings jsonb,
  pricing jsonb,
  waiting jsonb,
  fssai_number text,
  fssai_status text check (fssai_status in ('owner-provided','verified')) default 'owner-provided',
  facilities text[] default '{}',
  service_modes text[] default '{dine-in,takeaway}',
  delivery_fee numeric default 0,
  delivery_time_min int default 0,
  takeaway_prep_min int default 10,
  profile_visits int default 0,
  created_at timestamptz default now()
);
alter table messes enable row level security;
create policy "Anyone can read messes" on messes for select using (true);
create policy "Owner manages own mess" on messes for all using (auth.uid() = owner_id);

-- 3. Daily Menu Items (with serving weight & units!)
create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  mess_id uuid not null references messes(id) on delete cascade,
  meal_slot text check (meal_slot in ('breakfast','lunch','snacks','dinner')),
  name text not null,
  description text,
  price numeric default 0,
  is_veg boolean default true,
  serving_weight numeric not null,
  unit text check (unit in ('g','ml','pcs')) default 'g',
  qty_prepared numeric default 0,
  qty_remaining numeric default 0,
  indb_code text default null,
  nutrition_source text check (nutrition_source in ('indb','ai','missing')) default 'missing',
  ai_per_100g jsonb default null,
  ai_ingredients jsonb default null,
  ml_density numeric default 1.0,
  grams_per_piece numeric default null,
  extra_helping text check (extra_helping in ('free','paid','unavailable')) default 'unavailable',
  extra_sabji_free boolean default false,
  extra_sabji_note text default '',
  available boolean default true,
  jain boolean default false,
  allergens text[] default '{}',
  updated_at timestamptz default now()
);
alter table menu_items enable row level security;
create policy "Anyone can read menu items" on menu_items for select using (true);
create policy "Owner manages own menu items" on menu_items for all using (
  exists (select 1 from messes where messes.id = menu_items.mess_id and messes.owner_id = auth.uid())
);

-- 4. NGOs (Admin approves!)
create table if not exists ngos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  org_name text not null,
  reg_number text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  service_area text,
  status text check (status in ('pending','approved','rejected')) default 'pending'
);
alter table ngos enable row level security;
create policy "NGO reads own or approved NGOs" on ngos for select using (auth.uid() = user_id or status = 'approved' or exists (select 1 from profiles where id = auth.uid() and role = 'admin'));
create policy "NGO inserts own" on ngos for insert with check (auth.uid() = user_id);
create policy "Admin updates NGO status" on ngos for update using (exists (select 1 from profiles where id = auth.uid() and role = 'admin'));

-- 5. Surplus Food Listings (Only approved NGOs can claim!)
create table if not exists surplus_listings (
  id uuid primary key default gen_random_uuid(),
  mess_id uuid not null references messes(id) on delete cascade,
  food_items text not null,
  quantity numeric not null,
  unit text check (unit in ('kg','servings')) default 'kg',
  servings_estimate int,
  veg_type text check (veg_type in ('veg','non-veg')) default 'veg',
  cooked_at text,
  safe_till timestamptz not null,
  pickup_address text,
  photo_url text,
  safety_confirmed boolean not null default false,
  status text check (status in ('available','claimed','collected','expired')) default 'available',
  claimed_by_ngo_id uuid references ngos(id),
  pickup_condition_note text,
  created_at timestamptz default now()
);
alter table surplus_listings enable row level security;
create policy "Owner or approved NGO reads surplus" on surplus_listings for select using (
  exists (select 1 from messes where messes.id = surplus_listings.mess_id and messes.owner_id = auth.uid())
  or exists (select 1 from ngos where ngos.user_id = auth.uid() and ngos.status = 'approved')
  or exists (select 1 from profiles where id = auth.uid() and role = 'admin')
);
create policy "Owner inserts own surplus" on surplus_listings for insert with check (
  exists (select 1 from messes where messes.id = surplus_listings.mess_id and messes.owner_id = auth.uid())
);
create policy "Approved NGO claims available listing" on surplus_listings for update using (
  status in ('available','claimed') and exists (select 1 from ngos where ngos.user_id = auth.uid() and ngos.status = 'approved')
);

-- 6. Bookings & Single-Use QR Meal Passes
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  pass_code text unique not null,
  mess_id uuid not null references messes(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  meal_type text not null,
  order_mode text check (order_mode in ('dine-in','takeaway','delivery')) default 'dine-in',
  delivery_address text default '',
  meal_date date not null,
  amount numeric not null,
  status text check (status in ('confirmed','completed','cancelled')) default 'confirmed',
  qr_used boolean default false,
  created_at timestamptz default now()
);
alter table bookings enable row level security;
create policy "Student or owner reads booking" on bookings for select using (
  auth.uid() = student_id or exists (select 1 from messes where messes.id = bookings.mess_id and messes.owner_id = auth.uid())
);
create policy "Student creates own booking" on bookings for insert with check (auth.uid() = student_id);
create policy "Owner updates booking status" on bookings for update using (
  exists (select 1 from messes where messes.id = bookings.mess_id and messes.owner_id = auth.uid())
);

-- 7. Reviews (Only students with completed booking can insert!)
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  mess_id uuid not null references messes(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  taste int check (taste between 1 and 5),
  quantity int check (quantity between 1 and 5),
  hygiene int check (hygiene between 1 and 5),
  service int check (service between 1 and 5),
  value int check (value between 1 and 5),
  comment text,
  owner_reply text,
  created_at timestamptz default now()
);
alter table reviews enable row level security;
create policy "Anyone reads reviews" on reviews for select using (true);
create policy "Only verified diner reviews" on reviews for insert with check (
  auth.uid() = student_id and exists (
    select 1 from bookings
    where bookings.student_id = auth.uid()
      and bookings.mess_id = reviews.mess_id
      and (bookings.status = 'completed' or bookings.qr_used = true)
  )
);

-- 8. Attendance ("Am I Eating Today?"), Waste Logs, Meal Pauses & Menu Polls
create table if not exists attendance (
  id uuid primary key default gen_random_uuid(),
  mess_id uuid not null references messes(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  meal_date date not null,
  meal_slot text not null,
  choice text check (choice in ('yes','no')) not null,
  unique (mess_id, student_id, meal_date, meal_slot)
);
alter table attendance enable row level security;
create policy "Student manages own attendance" on attendance for all using (auth.uid() = student_id);
create policy "Owner reads mess attendance" on attendance for select using (
  exists (select 1 from messes where messes.id = attendance.mess_id and messes.owner_id = auth.uid())
);

create table if not exists waste_logs (
  id uuid primary key default gen_random_uuid(),
  mess_id uuid not null references messes(id) on delete cascade,
  log_date date not null,
  meal_slot text not null,
  cooked_kg numeric,
  eaten_kg numeric,
  donated_kg numeric,
  thrown_kg numeric,
  top_leftover_dish text
);
alter table waste_logs enable row level security;
create policy "Owner manages own waste logs" on waste_logs for all using (
  exists (select 1 from messes where messes.id = waste_logs.mess_id and messes.owner_id = auth.uid())
);

-- 9. Private Student Nutrition Intake Logs (Strictly private to that student!)
create table if not exists student_intake_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  mess_id uuid references messes(id) on delete set null,
  mess_name text,
  meal_slot text check (meal_slot in ('breakfast','lunch','snacks','dinner')),
  item_name text not null,
  indb_code text,
  nutrition_source text check (nutrition_source in ('indb','ai','missing')) default 'indb',
  ai_per_100g jsonb,
  serving_weight numeric not null,
  unit text check (unit in ('g','ml','pcs')) default 'g',
  ml_density numeric default 1.0,
  grams_per_piece numeric,
  servings numeric not null default 1,
  extra_helpings numeric not null default 0,
  log_date date not null default current_date,
  created_at timestamptz default now()
);
alter table student_intake_logs enable row level security;
create policy "Student reads own intake" on student_intake_logs for select using (auth.uid() = student_id);
create policy "Student inserts own intake" on student_intake_logs for insert with check (auth.uid() = student_id);
create policy "Student updates own intake" on student_intake_logs for update using (auth.uid() = student_id);
create policy "Student deletes own intake" on student_intake_logs for delete using (auth.uid() = student_id);

-- Create a Supabase Storage bucket named 'mess-photos' (public read, authenticated upload)
-- in Supabase Dashboard -> Storage -> New Bucket -> 'mess-photos'.
