-- ==========================================================================
-- NUTRISPOT (MESS FINDER) - INITIAL POSTGRES SCHEMA
-- Managed automatically by Netlify Database on deploy.
-- Never modify or delete this migration after it has been applied!
-- ==========================================================================

-- 1. Users (passwords stored ONLY as salted scrypt hashes, never plaintext!)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL CHECK (role IN ('student','owner','ngo','admin')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  college TEXT NOT NULL DEFAULT '',
  hostel TEXT NOT NULL DEFAULT '',
  org_name TEXT NOT NULL DEFAULT '',
  mess_id TEXT,
  ngo_id TEXT,
  subscribed_mess_id TEXT,
  budget_target NUMERIC NOT NULL DEFAULT 3500,
  favorites JSONB NOT NULL DEFAULT '[]'::jsonb,
  recent_messes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Server-side Sessions (only SHA-256 hash of cookie token is stored)
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);

-- 3. Messes (includes menu JSONB with INDB codes / AI estimates / extraHelping)
CREATE TABLE messes (
  id TEXT PRIMARY KEY,
  owner_id TEXT,
  owner_name TEXT NOT NULL DEFAULT '',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'both' CHECK (category IN ('veg','non-veg','both')),
  service_modes JSONB NOT NULL DEFAULT '["dine-in","takeaway"]'::jsonb,
  delivery_fee NUMERIC NOT NULL DEFAULT 0,
  delivery_time_min INT NOT NULL DEFAULT 0,
  takeaway_prep_min INT NOT NULL DEFAULT 10,
  rating NUMERIC NOT NULL DEFAULT 0,
  review_count INT NOT NULL DEFAULT 0,
  hygiene_rating NUMERIC NOT NULL DEFAULT 0,
  distance_km NUMERIC NOT NULL DEFAULT 0.5,
  address TEXT NOT NULL DEFAULT '',
  landmark TEXT NOT NULL DEFAULT '',
  college_area TEXT NOT NULL DEFAULT 'coep',
  map_coords TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  facilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  diet_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  fssai_number TEXT NOT NULL DEFAULT '',
  fssai_status TEXT NOT NULL DEFAULT 'owner-provided',
  fssai_checked_at TEXT,
  kitchen_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  timings JSONB NOT NULL DEFAULT '{}'::jsonb,
  waiting JSONB NOT NULL DEFAULT '{}'::jsonb,
  attendance_cutoff JSONB NOT NULL DEFAULT '{}'::jsonb,
  pause_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  pricing JSONB NOT NULL DEFAULT '{}'::jsonb,
  offers JSONB NOT NULL DEFAULT '[]'::jsonb,
  profile_visits INT NOT NULL DEFAULT 0,
  meal_photos JSONB NOT NULL DEFAULT '{}'::jsonb,
  menu JSONB NOT NULL DEFAULT '{"breakfast":[],"lunch":[],"snacks":[],"dinner":[]}'::jsonb,
  yesterday_menu JSONB NOT NULL DEFAULT '{"breakfast":[],"lunch":[],"snacks":[],"dinner":[]}'::jsonb,
  menu_last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Verified Diner Reviews
CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  review_date TEXT NOT NULL,
  taste NUMERIC NOT NULL,
  quantity NUMERIC NOT NULL,
  hygiene NUMERIC NOT NULL,
  service NUMERIC NOT NULL,
  value NUMERIC NOT NULL,
  rating NUMERIC NOT NULL,
  comment TEXT NOT NULL,
  owner_reply TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_reviews_mess_id ON reviews(mess_id);

-- 5. NGOs (Admin approves before they can view/claim surplus)
CREATE TABLE ngos (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  org_name TEXT NOT NULL,
  reg_number TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  service_area TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Surplus Food Listings (atomic single-NGO claim)
CREATE TABLE surplus_listings (
  id TEXT PRIMARY KEY,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  mess_name TEXT NOT NULL,
  food_items TEXT NOT NULL,
  quantity NUMERIC NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg','servings')),
  servings_estimate INT NOT NULL DEFAULT 0,
  veg_type TEXT NOT NULL DEFAULT 'veg' CHECK (veg_type IN ('veg','non-veg')),
  cooked_at TEXT NOT NULL DEFAULT '',
  safe_till_iso TIMESTAMPTZ NOT NULL,
  pickup_address TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  safety_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','claimed','collected','expired')),
  claimed_by_ngo_id TEXT,
  claimed_by_ngo_name TEXT,
  pickup_condition_note TEXT NOT NULL DEFAULT '',
  claimed_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Bookings & Single-Use QR Meal Passes
CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  pass_code TEXT NOT NULL UNIQUE,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  mess_name TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_phone TEXT NOT NULL DEFAULT '',
  plan_type TEXT NOT NULL DEFAULT 'Single Meal',
  meal_type TEXT NOT NULL,
  order_mode TEXT NOT NULL DEFAULT 'dine-in' CHECK (order_mode IN ('dine-in','takeaway','delivery')),
  delivery_address TEXT NOT NULL DEFAULT '',
  meal_date TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','completed','cancelled')),
  qr_used BOOLEAN NOT NULL DEFAULT FALSE,
  redeemed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_bookings_student_id ON bookings(student_id);
CREATE INDEX idx_bookings_mess_id ON bookings(mess_id);

-- 8. "Am I Eating Today?" Attendance
CREATE TABLE attendance (
  id TEXT PRIMARY KEY,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  meal_date TEXT NOT NULL,
  meal TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('yes','no')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mess_id, student_id, meal_date, meal)
);

-- 9. Food Waste Dashboard Logs
CREATE TABLE waste_logs (
  id TEXT PRIMARY KEY,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  meal TEXT NOT NULL,
  cooked_kg NUMERIC NOT NULL DEFAULT 0,
  eaten_kg NUMERIC NOT NULL DEFAULT 0,
  donated_kg NUMERIC NOT NULL DEFAULT 0,
  thrown_kg NUMERIC NOT NULL DEFAULT 0,
  top_leftover_dish TEXT NOT NULL DEFAULT ''
);

-- 10. Meal Pause Requests
CREATE TABLE pauses (
  id TEXT PRIMARY KEY,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  days INT NOT NULL,
  benefit TEXT NOT NULL DEFAULT 'extra-days',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Menu Voting Polls
CREATE TABLE polls (
  id TEXT PRIMARY KEY,
  mess_id TEXT NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  voters JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TEXT NOT NULL
);

-- 12. Private Student Budget Expenses
CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  expense_date TEXT NOT NULL,
  mess_name TEXT NOT NULL,
  meal TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_expenses_student_id ON expenses(student_id);

-- 13. Notifications
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  mess_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Private Student Nutrition Intake Logs (strictly scoped to student_id in API!)
CREATE TABLE student_intake_logs (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  log_date TEXT NOT NULL,
  meal TEXT NOT NULL,
  mess_id TEXT,
  mess_name TEXT NOT NULL DEFAULT '',
  item_id TEXT NOT NULL DEFAULT '',
  item_name TEXT NOT NULL,
  serving_weight NUMERIC NOT NULL,
  unit TEXT NOT NULL DEFAULT 'g' CHECK (unit IN ('g','ml','pcs')),
  indb_code TEXT,
  ml_density NUMERIC,
  grams_per_piece NUMERIC,
  nutrition_source TEXT NOT NULL DEFAULT 'missing' CHECK (nutrition_source IN ('indb','ai','missing')),
  ai_per_100g JSONB,
  ai_ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  servings NUMERIC NOT NULL DEFAULT 1,
  extra_helpings NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_intake_student_date ON student_intake_logs(student_id, log_date);
