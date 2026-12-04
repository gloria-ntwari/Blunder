import pool, { query } from '../config/db.js';
import { uploadImage } from '../config/cloudinary.js';

const SETTINGS = `SELECT * FROM christmas_market_settings WHERE id = 1`;
// PostgreSQL DATE values can be parsed by node-postgres as local-midnight Date
// objects, then serialize as the previous UTC day in positive-offset timezones.
// Return an explicit date-only string so date inputs and the banner stay exact.
const DAYS = `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, opens_at, closes_at, sort_order
              FROM christmas_market_days ORDER BY sort_order, event_date`;
const STALLS = `SELECT * FROM christmas_market_stalls ORDER BY name`;
const fields = ['name', 'category', 'hook', 'marker_icon', 'marker_image_url', 'description', 'opens_at', 'closes_at', 'prices', 'images', 'map_x', 'map_y', 'map_custom', 'map_slot'];
const validCategories = new Set(['food', 'drinks', 'clothes', 'gifts', 'jewellery', 'decorations', 'arts', 'other']);
const parseCategories = (value) => {
  const values = Array.isArray(value) ? value : String(value || 'other').split(',');
  const normalized = [...new Set(values.map((item) => String(item).trim().toLowerCase()).filter((item) => validCategories.has(item)))];
  return normalized.length ? normalized.join(',') : 'other';
};
const numericFields = new Set(['map_x', 'map_y', 'map_slot']);
const nullableFields = new Set(['opens_at', 'closes_at', ...numericFields]);
const requestFieldValue = (field, body) => {
  const value = body[field];
  if (field === 'map_custom') return value === 'true' || value === true;
  if (field === 'category') return parseCategories(value);
  if (nullableFields.has(field) && (value == null || String(value).trim() === '')) return null;
  if (numericFields.has(field)) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return value ?? null;
};
const parseJsonField = (value, fallback = []) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};
const normalize = (stall) => ({ ...stall, category: String(stall.category || 'other').toLowerCase().split(',').filter(Boolean), prices: typeof stall.prices === 'string' ? JSON.parse(stall.prices) : stall.prices, images: typeof stall.images === 'string' ? JSON.parse(stall.images) : stall.images });
const readMarket = async (userId) => {
  const [settings, days, stalls, ratings] = await Promise.all([
    query(SETTINGS), query(DAYS), query(STALLS),
    query(`SELECT stall_id, AVG(rating)::numeric(3,2) AS average_rating, COUNT(*)::int AS rating_count,
                  MAX(rating) FILTER (WHERE user_id=$1) AS user_rating
           FROM christmas_market_ratings GROUP BY stall_id`, [userId]),
  ]);
  const ratingsByStall = new Map(ratings.rows.map((rating) => [rating.stall_id, rating]));
  return {
    settings: settings.rows[0], days: days.rows,
    stalls: stalls.rows.map((stall) => ({
      ...normalize(stall),
      ...(stall.created_by ? {} : { opens_at: null, closes_at: null }),
      category: String(stall.category || 'other').toLowerCase().split(',').filter(Boolean),
      average_rating: Number(ratingsByStall.get(stall.id)?.average_rating || 0),
      rating_count: ratingsByStall.get(stall.id)?.rating_count || 0,
      user_rating: ratingsByStall.get(stall.id)?.user_rating || null,
    })),
  };
};

// Keep the feature usable on existing installations where the incremental SQL
// migration has not yet been applied. Schema creation is idempotent.
let schemaReady;
const ensureMarketSchema = () => {
  if (!schemaReady) {
    schemaReady = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS christmas_market_settings (
          id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1), title VARCHAR(150) NOT NULL DEFAULT 'Weihnachtsmarkt',
          location VARCHAR(200) NOT NULL DEFAULT 'Louisenlund', description TEXT NOT NULL DEFAULT '', last_day DATE,
          updated_by UUID REFERENCES users(id) ON DELETE SET NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS christmas_market_days (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(), event_date DATE NOT NULL UNIQUE,
          opens_at TIME NOT NULL, closes_at TIME NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS christmas_market_stalls (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(150) NOT NULL,
          category VARCHAR(100) NOT NULL DEFAULT 'other',
          hook VARCHAR(220) NOT NULL DEFAULT '', marker_icon VARCHAR(12), marker_image_url TEXT, description TEXT NOT NULL DEFAULT '', opens_at TIME, closes_at TIME,
          prices JSONB NOT NULL DEFAULT '[]'::jsonb, images JSONB NOT NULL DEFAULT '[]'::jsonb,
          map_x NUMERIC(5,2), map_y NUMERIC(5,2), map_custom BOOLEAN NOT NULL DEFAULT FALSE, map_slot SMALLINT, created_by UUID REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS christmas_market_ratings (
          stall_id UUID NOT NULL REFERENCES christmas_market_stalls(id) ON DELETE CASCADE,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (stall_id, user_id)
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
        END WHERE map_slot IS NULL;
        CREATE INDEX IF NOT EXISTS idx_christmas_market_days_date ON christmas_market_days(event_date);
        CREATE INDEX IF NOT EXISTS idx_christmas_market_stalls_category ON christmas_market_stalls(category);
        INSERT INTO christmas_market_settings (id, last_day) VALUES (1, DATE '2026-12-06') ON CONFLICT (id) DO NOTHING;
        INSERT INTO christmas_market_days (event_date, opens_at, closes_at, sort_order) VALUES
          (DATE '2026-12-04', TIME '14:00', TIME '19:00', 1),
          (DATE '2026-12-05', TIME '11:00', TIME '19:00', 2),
          (DATE '2026-12-06', TIME '11:00', TIME '18:00', 3)
        ON CONFLICT (event_date) DO NOTHING;
      `);
    })().catch((error) => { schemaReady = null; throw error; });
  }
  return schemaReady;
};

const ensureFixedShopRecords = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(48392017)');
    await client.query(`
    INSERT INTO christmas_market_stalls (name, category, hook, description, prices, images, map_custom)
    SELECT 'Olive Tree Restaurant', 'food', 'Restaurant food and drinks', 'Menu and details for Olive Tree Restaurant.',
           '[{"name":"Menu item","price":"Ask at stall"}]'::jsonb, '[]'::jsonb, FALSE
    WHERE NOT EXISTS (SELECT 1 FROM christmas_market_stalls WHERE LOWER(name) IN ('olive tree restaurant', 'burger'));
    INSERT INTO christmas_market_stalls (name, category, hook, description, prices, images, map_custom)
    SELECT 'Leuchtfeuer-Kitchen', 'food', 'Kitchen food and drinks', 'Menu and details for Leuchtfeuer-Kitchen.',
           '[{"name":"Menu item","price":"Ask at stall"}]'::jsonb, '[]'::jsonb, FALSE
    WHERE NOT EXISTS (SELECT 1 FROM christmas_market_stalls WHERE LOWER(name) IN ('leuchtfeuer-kitchen', 'wurst'));
  `);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getMarket = async (req, res, next) => {
  try {
    await ensureMarketSchema();
    await ensureFixedShopRecords();
    // Keep the initially supplied sample schedule visible until a super admin
    // replaces it; if an older setup was saved with no days, restore defaults.
    const count = await query('SELECT COUNT(*)::int AS count FROM christmas_market_days');
    if (count.rows[0].count === 0) {
      await query(`INSERT INTO christmas_market_days (event_date, opens_at, closes_at, sort_order) VALUES
        (DATE '2026-12-04', TIME '14:00', TIME '19:00', 1),
        (DATE '2026-12-05', TIME '11:00', TIME '19:00', 2),
        (DATE '2026-12-06', TIME '11:00', TIME '18:00', 3) ON CONFLICT (event_date) DO NOTHING`);
    }
    res.json(await readMarket(req.user.id));
  } catch (err) { next(err); }
};

export const rateStall = async (req, res, next) => {
  try {
    await ensureMarketSchema();
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Choose a rating from 1 to 5 stars' });
    }
    const result = await query(
      `INSERT INTO christmas_market_ratings (stall_id, user_id, rating) VALUES ($1, $2, $3)
       ON CONFLICT (stall_id, user_id) DO UPDATE SET rating=EXCLUDED.rating, updated_at=NOW()
       RETURNING stall_id`,
      [req.params.id, req.user.id, rating],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Stall not found' });
    const summary = await query(
      `SELECT AVG(rating)::numeric(3,2) AS average_rating, COUNT(*)::int AS rating_count,
              MAX(rating) FILTER (WHERE user_id=$2) AS user_rating
       FROM christmas_market_ratings WHERE stall_id=$1`,
      [req.params.id, req.user.id],
    );
    res.json({ ...summary.rows[0], average_rating: Number(summary.rows[0].average_rating || 0) });
  } catch (err) { next(err); }
};

export const removeStallRating = async (req, res, next) => {
  try {
    await ensureMarketSchema();
    await query('DELETE FROM christmas_market_ratings WHERE stall_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    const summary = await query(
      `SELECT AVG(rating)::numeric(3,2) AS average_rating, COUNT(*)::int AS rating_count
       FROM christmas_market_ratings WHERE stall_id=$1`,
      [req.params.id],
    );
    res.json({ ...summary.rows[0], average_rating: Number(summary.rows[0].average_rating || 0), user_rating: null });
  } catch (err) { next(err); }
};

export const updateMarket = async (req, res, next) => {
  const client = await pool.connect();
  try {
    await ensureMarketSchema();
    const { settings = {}, days = [] } = req.body;
    await client.query('BEGIN');
    await client.query(`UPDATE christmas_market_settings SET title=$1, location=$2, description=$3, last_day=$4, updated_by=$5, updated_at=NOW() WHERE id=1`, [settings.title || 'Weihnachtsmarkt', settings.location || 'Louisenlund', settings.description || '', settings.last_day || null, req.user.id]);
    await client.query('DELETE FROM christmas_market_days');
    for (const [index, day] of days.entries()) {
      if (!day.event_date || !day.opens_at || !day.closes_at) throw new Error('Each market day needs a date, opening time and closing time');
      await client.query('INSERT INTO christmas_market_days (event_date, opens_at, closes_at, sort_order) VALUES ($1,$2,$3,$4)', [day.event_date, day.opens_at, day.closes_at, index]);
    }
    await client.query('COMMIT');
    res.json(await readMarket());
  } catch (err) { await client.query('ROLLBACK'); next(err); }
  finally { client.release(); }
};

export const createStall = async (req, res, next) => {
  try {
    await ensureMarketSchema();
    const images = [...parseJsonField(req.body.images)];
    const uploadedImages = req.files?.images || [];
    if (uploadedImages.length) {
      if (uploadedImages.length + images.length > 5) return res.status(400).json({ message: 'A stall can have at most 5 images' });
      for (const file of uploadedImages) images.push(await uploadImage(file.buffer, 'blunder/christmas-market'));
    }
    const markerImage = req.files?.marker_image?.[0];
    const values = fields.map((field) => field === 'images' ? images : field === 'marker_image_url' && markerImage ? null : field === 'prices' ? parseJsonField(req.body.prices) : requestFieldValue(field, req.body));
    const markerIndex = fields.indexOf('marker_image_url');
    if (markerImage) values[markerIndex] = await uploadImage(markerImage.buffer, 'blunder/christmas-market/markers');
    const result = await query(`INSERT INTO christmas_market_stalls (${fields.join(',')}, created_by) VALUES (${fields.map((_, i) => `$${i + 1}`).join(',')}, $${fields.length + 1}) RETURNING *`, [...values.map((v, i) => ['prices', 'images'].includes(fields[i]) ? JSON.stringify(v) : v), req.user.id]);
    res.status(201).json(normalize(result.rows[0]));
  } catch (err) { next(err); }
};

export const updateStall = async (req, res, next) => {
  try {
    await ensureMarketSchema();
    const existing = await query('SELECT images, map_slot FROM christmas_market_stalls WHERE id=$1', [req.params.id]);
    if (!existing.rows.length) return res.status(404).json({ message: 'Stall not found' });
    let images = req.body.images ? parseJsonField(req.body.images) : normalize(existing.rows[0]).images || [];
    const uploadedImages = req.files?.images || [];
    if (uploadedImages.length) {
      if (uploadedImages.length + images.length > 5) return res.status(400).json({ message: 'A stall can have at most 5 images' });
      for (const file of uploadedImages) images.push(await uploadImage(file.buffer, 'blunder/christmas-market'));
    }
    const sets = fields.map((field, i) => `${field}=$${i + 1}`).join(', ');
    const values = fields.map((field) => {
      if (field === 'images') return JSON.stringify(images);
      if (field === 'prices') return JSON.stringify(parseJsonField(req.body.prices));
      const value = requestFieldValue(field, req.body);
      if (field === 'map_slot' && value == null) return existing.rows[0].map_slot;
      return value;
    });
    const markerImage = req.files?.marker_image?.[0];
    const markerIndex = fields.indexOf('marker_image_url');
    if (markerImage) values[markerIndex] = await uploadImage(markerImage.buffer, 'blunder/christmas-market/markers');
    const result = await query(`UPDATE christmas_market_stalls SET ${sets}, created_by=COALESCE(created_by,$${fields.length + 2}), updated_at=NOW() WHERE id=$${fields.length + 1} RETURNING *`, [...values, req.params.id, req.user.id]);
    if (!result.rows.length) return res.status(404).json({ message: 'Stall not found' });
    res.json(normalize(result.rows[0]));
  } catch (err) { next(err); }
};

export const deleteStall = async (req, res, next) => {
  try {
    const result = await query('DELETE FROM christmas_market_stalls WHERE id=$1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ message: 'Stall not found' });
    res.json({ message: 'Stall deleted' });
  } catch (err) { next(err); }
};
