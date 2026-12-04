CREATE TABLE IF NOT EXISTS christmas_market_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title VARCHAR(150) NOT NULL DEFAULT 'Weihnachtsmarkt',
  location VARCHAR(200) NOT NULL DEFAULT 'Louisenlund',
  description TEXT NOT NULL DEFAULT 'Find a stall, check prices and opening times, and plan your visit.',
  last_day DATE,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS christmas_market_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date DATE NOT NULL UNIQUE,
  opens_at TIME NOT NULL,
  closes_at TIME NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS christmas_market_stalls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'other',
  hook VARCHAR(220) NOT NULL DEFAULT '',
  marker_icon VARCHAR(12),
  marker_image_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  opens_at TIME,
  closes_at TIME,
  prices JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  map_x NUMERIC(5,2),
  map_y NUMERIC(5,2),
  map_custom BOOLEAN NOT NULL DEFAULT FALSE,
  map_slot SMALLINT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE christmas_market_stalls ADD COLUMN IF NOT EXISTS marker_icon VARCHAR(12);
ALTER TABLE christmas_market_stalls ADD COLUMN IF NOT EXISTS marker_image_url TEXT;
ALTER TABLE christmas_market_stalls ADD COLUMN IF NOT EXISTS map_custom BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE christmas_market_stalls ALTER COLUMN map_custom SET DEFAULT FALSE;
UPDATE christmas_market_stalls SET map_custom=FALSE WHERE map_custom IS NULL;
ALTER TABLE christmas_market_stalls ALTER COLUMN map_custom SET NOT NULL;
ALTER TABLE christmas_market_stalls ADD COLUMN IF NOT EXISTS map_slot SMALLINT;
ALTER TABLE christmas_market_stalls ALTER COLUMN category TYPE VARCHAR(100);
ALTER TABLE christmas_market_stalls DROP CONSTRAINT IF EXISTS christmas_market_stalls_category_check;
ALTER TABLE christmas_market_stalls ADD CONSTRAINT christmas_market_stalls_category_check CHECK (category ~ '^(food|drinks|clothes|gifts|jewellery|decorations|arts|other)(,(food|drinks|clothes|gifts|jewellery|decorations|arts|other))*$');
UPDATE christmas_market_stalls SET map_slot = CASE
  WHEN LOWER(name) LIKE 'shop 1%' OR LOWER(name) LIKE 'getränke%' THEN 1
  WHEN LOWER(name) LIKE 'shop 20%' OR LOWER(name) LIKE 'crêpes%' OR LOWER(name) LIKE 'crepes%' THEN 20
  ELSE NULL
END
WHERE map_slot IS NULL;

CREATE TABLE IF NOT EXISTS christmas_market_ratings (
  stall_id UUID NOT NULL REFERENCES christmas_market_stalls(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (stall_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_christmas_market_days_date ON christmas_market_days(event_date);
CREATE INDEX IF NOT EXISTS idx_christmas_market_stalls_category ON christmas_market_stalls(category);

INSERT INTO christmas_market_settings (id, last_day) VALUES (1, DATE '2026-12-06') ON CONFLICT (id) DO NOTHING;
INSERT INTO christmas_market_days (event_date, opens_at, closes_at, sort_order) VALUES
  (DATE '2026-12-04', TIME '14:00', TIME '19:00', 1),
  (DATE '2026-12-05', TIME '11:00', TIME '19:00', 2),
  (DATE '2026-12-06', TIME '11:00', TIME '18:00', 3)
ON CONFLICT (event_date) DO NOTHING;

