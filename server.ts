import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INITIAL_COMBINATION_IMAGES,
  INITIAL_FOOD_ITEMS,
  INITIAL_PARTICIPANTS,
  INITIAL_PLATTERS,
  computePersonalCost,
  type AdminOverviewPayload,
  type AnonymousSubmissionView,
  type BudgetSummary,
  type CombinationImage,
  type FoodCategory,
  type FoodItem,
  type FoodStat,
  type LiveStatePayload,
  type ParticipantProfile,
  type PlatterStat,
  type PollSettings,
  type PredefinedPlatter,
  type ResponseRecord,
  type Suggestion,
  type SuggestionCategory,
  type SuggestionStatus,
  type VoteDirection,
} from './src/shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const FIREBASE_PROJECT_ID = 'ramna-477f6';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'picnic-v2-db.json');
const SAFE_UPLOAD_PATH_RE = /^\/api\/uploads\/[a-f0-9-]+\.(jpg|jpeg|png|webp|gif)$/;

const ADMIN_COOKIE = 'ramna_sunny_admin';
const MEMBER_COOKIE = 'ramna_member_id';
const VALID_MEMBER_IDS = new Set(INITIAL_PARTICIPANTS.map((p) => p.id));
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MEMBER_COOKIE_TTL_SEC = 365 * 24 * 60 * 60;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const ENV_ADMIN_PASSWORD = (process.env.SUNNY_ADMIN_PASSWORD || '').trim();
const FIREBASE_RTDB_URL = (
  process.env.FIREBASE_RTDB_URL || 'https://ramna-477f6-default-rtdb.firebaseio.com'
)
  .trim()
  .replace(/\/+$/, '');
const FIREBASE_DATABASE_SECRET = (process.env.FIREBASE_DATABASE_SECRET || '').trim();
const FIREBASE_SERVICE_ACCOUNT_JSON = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();

const VALID_FOOD_CATEGORIES: FoodCategory[] = [
  'breakfast',
  'lunch_base',
  'lunch_protein',
  'lunch_extra',
  'drinks',
  'evening',
  'dessert',
];

const VALID_SUGGESTION_CATEGORIES: SuggestionCategory[] = [
  'breakfast',
  'lunch',
  'evening',
  'drinks',
  'dessert',
  'other',
];

interface StoredSuggestion {
  suggestion_id: string;
  uid: string;
  name: string;
  category: SuggestionCategory;
  estimated_price: number;
  description: string;
  status: SuggestionStatus;
  created_at: string;
}

interface StoredSuggestionVote {
  suggestion_id: string;
  uid: string;
  vote: VoteDirection;
  updated_at: string;
}

interface DatabaseSchema {
  schema_version: 3;
  version: number;
  admin_password_hash: string | null;
  settings: PollSettings;
  participants: ParticipantProfile[];
  food_items: FoodItem[];
  combination_images: CombinationImage[];
  platters: PredefinedPlatter[];
  responses: Record<string, ResponseRecord>;
  suggestions: Record<string, StoredSuggestion>;
  suggestion_votes: Record<string, StoredSuggestionVote>;
}

interface AdminSessionPayload {
  role: 'sunny_admin';
  exp: number;
  nonce: string;
}

// ------------------------------------------------------------------
// Password & Cookie Helpers
// ------------------------------------------------------------------

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(plain: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const stored = Buffer.from(keyHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function isAdminConfigured(): boolean {
  return ENV_ADMIN_PASSWORD.length > 0 || Boolean(db.admin_password_hash);
}

function checkAdminPassword(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (ENV_ADMIN_PASSWORD.length > 0) {
    const a = Buffer.from(trimmed);
    const b = Buffer.from(ENV_ADMIN_PASSWORD);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifyPassword(trimmed, db.admin_password_hash);
}

function signAdminCookie(): string {
  const payload: AdminSessionPayload = {
    role: 'sunny_admin',
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setAdminCookie(req: Request, res: Response, value: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const base = `${ADMIN_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Max-Age=${maxAgeSec}`;
  if (isHttpsRequest(req)) {
    res.append('Set-Cookie', `${base}; Secure; SameSite=None; Partitioned`);
  } else {
    res.append('Set-Cookie', `${base}; SameSite=Lax`);
  }
}

function clearAdminCookie(req: Request, res: Response): void {
  const base = `${ADMIN_COOKIE}=; Path=/; HttpOnly; Max-Age=0`;
  if (isHttpsRequest(req)) {
    res.append('Set-Cookie', `${base}; Secure; SameSite=None; Partitioned`);
  } else {
    res.append('Set-Cookie', `${base}; SameSite=Lax`);
  }
}

function setMemberCookie(req: Request, res: Response, memberId: string): void {
  const base = `${MEMBER_COOKIE}=${encodeURIComponent(memberId)}; Path=/; HttpOnly; Max-Age=${MEMBER_COOKIE_TTL_SEC}`;
  if (isHttpsRequest(req)) {
    res.append('Set-Cookie', `${base}; Secure; SameSite=None; Partitioned`);
  } else {
    res.append('Set-Cookie', `${base}; SameSite=Lax`);
  }
}

function clearMemberCookie(req: Request, res: Response): void {
  const base = `${MEMBER_COOKIE}=; Path=/; HttpOnly; Max-Age=0`;
  if (isHttpsRequest(req)) {
    res.append('Set-Cookie', `${base}; Secure; SameSite=None; Partitioned`);
  } else {
    res.append('Set-Cookie', `${base}; SameSite=Lax`);
  }
}

function resolveActiveMemberId(req: Request): string | null {
  const fromCookie = parseCookies(req)[MEMBER_COOKIE];
  if (fromCookie && VALID_MEMBER_IDS.has(fromCookie)) {
    return fromCookie;
  }
  const fromHeader = String(req.headers['x-participant-id'] || '').trim().toLowerCase();
  if (fromHeader && VALID_MEMBER_IDS.has(fromHeader)) {
    return fromHeader;
  }
  return null;
}

function isAdminAuthenticated(req: Request): boolean {
  const token = parseCookies(req)[ADMIN_COOKIE];
  if (!token || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    return payload?.role === 'sunny_admin' && typeof payload.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------
// Firebase Anonymous ID Token Verification (RS256 via Google JWKS)
// ------------------------------------------------------------------

interface CachedJwks {
  expiresAt: number;
  keys: Map<string, crypto.KeyObject>;
}

let cachedJwks: CachedJwks | null = null;

async function getFirebasePublicKeys(): Promise<Map<string, crypto.KeyObject>> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public verification keys.');
  }
  const body = (await resp.json()) as { keys: Array<crypto.JsonWebKey & { kid: string }> };
  const map = new Map<string, crypto.KeyObject>();
  for (const jwk of body.keys || []) {
    if (jwk.kid) {
      map.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }));
    }
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedJwks = { expiresAt: Date.now() + Math.max(300, maxAgeSec - 60) * 1000, keys: map };
  return map;
}

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      sub?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;

    const keys = await getFirebasePublicKeys();
    const pubKey = keys.get(header.kid);
    if (!pubKey) return null;

    const signedData = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
    const signature = Buffer.from(parts[2], 'base64url');
    const valid = crypto.verify('RSA-SHA256', signedData, pubKey, signature);
    if (!valid) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

async function resolveUid(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length > 20) {
      const verified = await verifyFirebaseIdToken(token);
      if (verified) return verified;
    }
  }
  return null;
}

async function resolveActorUid(req: Request): Promise<string | null> {
  const memberId = resolveActiveMemberId(req);
  if (memberId) return memberId;
  return await resolveUid(req);
}

// ------------------------------------------------------------------
// Rate Limit & Validation Helpers
// ------------------------------------------------------------------

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, max = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

function isSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/')) return true;
  if (SAFE_UPLOAD_PATH_RE.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return 'gif';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function slugId(prefix: string, name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${prefix}-${clean || 'item'}-${crypto.randomBytes(3).toString('hex')}`;
}

function csvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// ------------------------------------------------------------------
// Database Persistence (Atomic File-Backed Store + Write Queue)
// ------------------------------------------------------------------

function isCustomImageUrl(url: string | undefined): boolean {
  return Boolean(url && !url.startsWith('/src/assets/') && isSafeUrl(url));
}

function createInitialDb(): DatabaseSchema {
  const now = new Date().toISOString();
  return {
    schema_version: 3,
    version: 1,
    admin_password_hash: null,
    settings: {
      voting_open: true,
      menu_finalized: false,
      allow_multiple_lunch_bases: false,
      water_budget: 300,
      water_litres: 24,
      group_size: 8,
      recommended_collection_per_person: 400,
      updated_at: now,
    },
    participants: INITIAL_PARTICIPANTS.map((p) => ({ ...p })),
    food_items: INITIAL_FOOD_ITEMS.map((i) => ({ ...i })),
    combination_images: INITIAL_COMBINATION_IMAGES.map((c) => ({ ...c, ingredient_ids: [...c.ingredient_ids] })),
    platters: INITIAL_PLATTERS.map((p) => ({ ...p, ingredient_ids: [...p.ingredient_ids] })),
    responses: {},
    suggestions: {},
    suggestion_votes: {},
  };
}

function persistDbSync(next: DatabaseSchema): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function ensureAllParticipants(existing: ParticipantProfile[] | undefined): ParticipantProfile[] {
  const existingMap = new Map((existing || []).map((p) => [p.id, p]));
  return INITIAL_PARTICIPANTS.map((def) => {
    const prev = existingMap.get(def.id);
    const color = prev && SAFE_HEX_COLOR_RE.test(prev.color) ? prev.color : def.color;
    const emoji =
      prev && typeof prev.emoji === 'string' && prev.emoji.trim().length > 0 && prev.emoji.trim().length <= 16
        ? prev.emoji.trim()
        : def.emoji;
    return { id: def.id, name: def.name, color, emoji };
  });
}

function loadDb(): DatabaseSchema {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const fresh = createInitialDb();
    persistDbSync(fresh);
    return fresh;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Omit<Partial<DatabaseSchema>, 'schema_version'> & {
      schema_version?: number;
    };
    if (raw && raw.schema_version === 3 && Array.isArray(raw.food_items)) {
      const upgraded: DatabaseSchema = {
        ...(raw as DatabaseSchema),
        participants: ensureAllParticipants(raw.participants),
      };
      return upgraded;
    }
    if (raw && raw.schema_version === 2 && Array.isArray(raw.food_items)) {
      // Clean migration from v2 -> v3 preserving admin password, suggestions, and any custom uploaded/external images
      const oldItems = raw.food_items || [];
      const oldItemById = new Map(oldItems.map((i) => [i.item_id, i]));
      const oldItemByName = new Map(oldItems.map((i) => [i.name.toLowerCase(), i]));

      const migratedItems: FoodItem[] = INITIAL_FOOD_ITEMS.map((item) => {
        const match = oldItemById.get(item.item_id) || oldItemByName.get(item.name.toLowerCase());
        if (match && isCustomImageUrl(match.image_url)) {
          return { ...item, image_url: match.image_url };
        }
        return { ...item };
      });

      const oldCombos = raw.combination_images || [];
      const oldComboById = new Map(oldCombos.map((c) => [c.combo_id, c]));
      const oldComboByName = new Map(oldCombos.map((c) => [c.name.toLowerCase(), c]));
      const migratedCombos: CombinationImage[] = INITIAL_COMBINATION_IMAGES.map((combo) => {
        const match = oldComboById.get(combo.combo_id) || oldComboByName.get(combo.name.toLowerCase());
        if (match && isCustomImageUrl(match.image_url)) {
          return {
            ...combo,
            ingredient_ids: [...combo.ingredient_ids],
            image_url: match.image_url,
            fallback_image_url: isCustomImageUrl(match.fallback_image_url)
              ? match.fallback_image_url
              : combo.fallback_image_url,
          };
        }
        return { ...combo, ingredient_ids: [...combo.ingredient_ids] };
      });

      const oldPlatters = raw.platters || [];
      const oldPlatterById = new Map(oldPlatters.map((p) => [p.platter_id, p]));
      const oldPlatterByName = new Map(oldPlatters.map((p) => [p.name.toLowerCase(), p]));
      const migratedPlatters: PredefinedPlatter[] = INITIAL_PLATTERS.map((platter) => {
        const match = oldPlatterById.get(platter.platter_id) || oldPlatterByName.get(platter.name.toLowerCase());
        if (match && isCustomImageUrl(match.image_url)) {
          return { ...platter, ingredient_ids: [...platter.ingredient_ids], image_url: match.image_url };
        }
        return { ...platter, ingredient_ids: [...platter.ingredient_ids] };
      });

      const oldResponses = raw.responses || {};
      const migratedResponses: Record<string, ResponseRecord> = { ...oldResponses };

      for (const resp of Object.values(migratedResponses)) {
        resp.estimated_cost = computePersonalCost(resp.items, migratedItems, 8);
      }

      const now = new Date().toISOString();
      const migrated: DatabaseSchema = {
        schema_version: 3,
        version: (raw.version || 1) + 1,
        admin_password_hash: raw.admin_password_hash || null,
        settings: {
          voting_open: raw.settings?.voting_open ?? true,
          menu_finalized: raw.settings?.menu_finalized ?? false,
          allow_multiple_lunch_bases: raw.settings?.allow_multiple_lunch_bases ?? false,
          water_budget: raw.settings?.water_budget ?? 300,
          water_litres: raw.settings?.water_litres ?? 24,
          group_size: 8,
          recommended_collection_per_person: raw.settings?.recommended_collection_per_person ?? 400,
          updated_at: now,
        },
        participants: INITIAL_PARTICIPANTS.map((p) => ({ ...p })),
        food_items: migratedItems,
        combination_images: migratedCombos,
        platters: migratedPlatters,
        responses: migratedResponses,
        suggestions: raw.suggestions || {},
        suggestion_votes: raw.suggestion_votes || {},
      };
      persistDbSync(migrated);
      console.log('Migrated picnic DB cleanly from schema v2 to v3 (CSV data + 8 members).');
      return migrated;
    }
    throw new Error('Incompatible DB schema');
  } catch (err) {
    console.error('Initializing fresh v3 DB after read issue:', err);
    const fresh = createInitialDb();
    persistDbSync(fresh);
    return fresh;
  }
}

let db: DatabaseSchema = loadDb();

let writeQueue: Promise<unknown> = Promise.resolve();
function withWriteLock<T>(task: () => T | Promise<T>): Promise<T> {
  const next = writeQueue.then(async () => await task());
  writeQueue = next.catch(() => {});
  return next;
}

// ------------------------------------------------------------------
// Firebase Realtime Database Cloud Persistence (Spark Plan Compatible)
// ------------------------------------------------------------------

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedServiceAccount: ServiceAccountKey | null | undefined = undefined;
let cachedGoogleToken: { token: string; expiresAt: number } | null = null;

type RtdbStatus = 'connected' | 'not_configured' | 'error';
let rtdbStatus: RtdbStatus = 'not_configured';
let rtdbLastSyncAt: string | null = null;
let rtdbError: string | null = null;
let rtdbQueue: Promise<void> = Promise.resolve();

function getServiceAccount(): ServiceAccountKey | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  if (!FIREBASE_SERVICE_ACCOUNT_JSON) {
    cachedServiceAccount = null;
    return null;
  }
  try {
    const parsed = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON) as ServiceAccountKey;
    if (parsed && typeof parsed.client_email === 'string' && typeof parsed.private_key === 'string') {
      cachedServiceAccount = {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
        token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
      };
      return cachedServiceAccount;
    }
  } catch (err) {
    console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err instanceof Error ? err.message : err);
  }
  cachedServiceAccount = null;
  return null;
}

function hasFirebaseCredentials(): boolean {
  return Boolean(FIREBASE_DATABASE_SECRET || getServiceAccount());
}

async function getRtdbAuthQuery(): Promise<string> {
  if (FIREBASE_DATABASE_SECRET) {
    return `?auth=${encodeURIComponent(FIREBASE_DATABASE_SECRET)}`;
  }
  const sa = getServiceAccount();
  if (!sa) return '';

  if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) {
    return `?access_token=${encodeURIComponent(cachedGoogleToken.token)}`;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  ).toString('base64url');
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(`${header}.${claim}`);
  const signature = sign.sign(sa.private_key, 'base64url');
  const assertion = `${header}.${claim}.${signature}`;

  const tokenResp = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenResp.ok) {
    const body = await tokenResp.text();
    throw new Error(`Google OAuth token failed (${tokenResp.status}): ${body.slice(0, 180)}`);
  }
  const tokenData = (await tokenResp.json()) as { access_token: string; expires_in?: number };
  cachedGoogleToken = {
    token: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
  };
  return `?access_token=${encodeURIComponent(cachedGoogleToken.token)}`;
}

function buildRtdbSnapshot(source: DatabaseSchema): Record<string, unknown> {
  const foodItemsMap: Record<string, FoodItem> = {};
  for (const item of source.food_items) foodItemsMap[item.item_id] = item;

  const combosMap: Record<string, CombinationImage> = {};
  for (const c of source.combination_images) combosMap[c.combo_id] = c;

  const plattersMap: Record<string, PredefinedPlatter> = {};
  for (const p of source.platters) plattersMap[p.platter_id] = p;

  const participantsMap: Record<string, ParticipantProfile> = {};
  for (const p of source.participants) participantsMap[p.id] = p;

  return {
    settings: source.settings,
    participants: participantsMap,
    food_items: foodItemsMap,
    combination_images: combosMap,
    platters: plattersMap,
    responses: source.responses,
    suggestions: source.suggestions,
    suggestion_votes: source.suggestion_votes,
    meta: {
      schema_version: source.schema_version,
      version: source.version,
      admin_password_hash: source.admin_password_hash,
      updated_at: new Date().toISOString(),
    },
  };
}

function parseRtdbSnapshot(raw: Record<string, unknown>, fallback: DatabaseSchema): DatabaseSchema | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawFood = raw.food_items;
  if (!rawFood) return null;

  const foodList: FoodItem[] = Array.isArray(rawFood)
    ? (rawFood.filter(Boolean) as FoodItem[])
    : Object.values(rawFood as Record<string, FoodItem>).filter(Boolean);
  if (foodList.length === 0) return null;

  const rawCombos = raw.combination_images;
  const comboList: CombinationImage[] = Array.isArray(rawCombos)
    ? (rawCombos.filter(Boolean) as CombinationImage[])
    : rawCombos && typeof rawCombos === 'object'
      ? Object.values(rawCombos as Record<string, CombinationImage>).filter(Boolean)
      : fallback.combination_images;

  const rawPlatters = raw.platters;
  const platterList: PredefinedPlatter[] = Array.isArray(rawPlatters)
    ? (rawPlatters.filter(Boolean) as PredefinedPlatter[])
    : rawPlatters && typeof rawPlatters === 'object'
      ? Object.values(rawPlatters as Record<string, PredefinedPlatter>).filter(Boolean)
      : fallback.platters;

  const rawParticipants = raw.participants;
  const participantList: ParticipantProfile[] = Array.isArray(rawParticipants)
    ? (rawParticipants.filter(Boolean) as ParticipantProfile[])
    : rawParticipants && typeof rawParticipants === 'object'
      ? Object.values(rawParticipants as Record<string, ParticipantProfile>).filter(Boolean)
      : fallback.participants;

  const meta = (raw.meta && typeof raw.meta === 'object' ? raw.meta : {}) as {
    version?: number;
    admin_password_hash?: string | null;
  };

  return {
    schema_version: 3,
    version: typeof meta.version === 'number' ? meta.version : fallback.version,
    admin_password_hash:
      meta.admin_password_hash !== undefined ? meta.admin_password_hash : fallback.admin_password_hash,
    settings:
      raw.settings && typeof raw.settings === 'object'
        ? { ...fallback.settings, ...(raw.settings as Partial<PollSettings>) }
        : fallback.settings,
    participants: ensureAllParticipants(participantList),
    food_items: foodList,
    combination_images: comboList,
    platters: platterList,
    responses:
      raw.responses && typeof raw.responses === 'object'
        ? (raw.responses as Record<string, ResponseRecord>)
        : {},
    suggestions:
      raw.suggestions && typeof raw.suggestions === 'object'
        ? (raw.suggestions as Record<string, StoredSuggestion>)
        : {},
    suggestion_votes:
      raw.suggestion_votes && typeof raw.suggestion_votes === 'object'
        ? (raw.suggestion_votes as Record<string, StoredSuggestionVote>)
        : {},
  };
}

async function pushDbToFirebaseRtdb(): Promise<void> {
  if (!hasFirebaseCredentials()) {
    rtdbStatus = 'not_configured';
    rtdbError = null;
    return;
  }
  const authQuery = await getRtdbAuthQuery();
  const payload = buildRtdbSnapshot(db);
  const res = await fetch(`${FIREBASE_RTDB_URL}/.json${authQuery}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firebase RTDB write failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  rtdbStatus = 'connected';
  rtdbLastSyncAt = new Date().toISOString();
  rtdbError = null;
}

function enqueueRtdbPush(): void {
  if (!hasFirebaseCredentials()) return;
  rtdbQueue = rtdbQueue
    .then(() => pushDbToFirebaseRtdb())
    .catch((err) => {
      rtdbStatus = 'error';
      rtdbError = err instanceof Error ? err.message : 'Firebase sync error.';
      console.error('Firebase RTDB sync error:', rtdbError);
    });
}

async function initFirebaseRtdbSync(): Promise<void> {
  if (!hasFirebaseCredentials()) {
    rtdbStatus = 'not_configured';
    rtdbError = null;
    console.log(
      'Firebase RTDB server credentials not set — saving locally to data/picnic-v2-db.json until FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_DATABASE_SECRET is added.',
    );
    return;
  }
  try {
    const authQuery = await getRtdbAuthQuery();
    const res = await fetch(`${FIREBASE_RTDB_URL}/.json${authQuery}`);
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firebase RTDB read failed (${res.status}): ${errText.slice(0, 180)}`);
    }
    const remote = (await res.json()) as Record<string, unknown> | null;
    const hydrated = remote ? parseRtdbSnapshot(remote, db) : null;
    if (hydrated) {
      db = hydrated;
      persistDbSync(db);
      rtdbStatus = 'connected';
      rtdbLastSyncAt = new Date().toISOString();
      rtdbError = null;
      console.log(
        `Hydrated state from Firebase RTDB (${FIREBASE_RTDB_URL}): ${db.food_items.length} items, ${Object.keys(db.responses).length} votes.`,
      );
    } else {
      await pushDbToFirebaseRtdb();
      console.log(`Seeded Firebase RTDB (${FIREBASE_RTDB_URL}) with current menu and members.`);
    }
  } catch (err) {
    rtdbStatus = 'error';
    rtdbError = err instanceof Error ? err.message : 'Unable to connect to Firebase RTDB.';
    console.error('Firebase RTDB init error:', rtdbError);
  }
}

function commitDb(): void {
  db.version += 1;
  persistDbSync(db);
  enqueueRtdbPush();
  broadcastLiveUpdate();
}

// ------------------------------------------------------------------
// State Projection & Live SSE Broadcast
// ------------------------------------------------------------------

function buildLiveState(viewerUid: string | null, includeInactive = false): LiveStatePayload {
  const allItems = [...db.food_items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const itemsForView = includeInactive ? allItems : allItems.filter((i) => i.active);
  const activeItemIds = new Set(allItems.filter((i) => i.active).map((i) => i.item_id));
  const groupSize = Math.max(1, db.settings.group_size || 8);

  const responsesList = Object.values(db.responses);
  const voteCounts = new Map<string, number>();
  const qtyTotals = new Map<string, number>();
  for (const item of allItems) {
    voteCounts.set(item.item_id, 0);
    qtyTotals.set(item.item_id, 0);
  }
  for (const resp of responsesList) {
    for (const [itemId, qty] of Object.entries(resp.items || {})) {
      if (!activeItemIds.has(itemId) || !qty || qty <= 0) continue;
      voteCounts.set(itemId, (voteCounts.get(itemId) || 0) + 1);
      qtyTotals.set(itemId, (qtyTotals.get(itemId) || 0) + qty);
    }
  }

  const food_stats: FoodStat[] = itemsForView.map((item) => {
    const votes = voteCounts.get(item.item_id) || 0;
    const total_qty = qtyTotals.get(item.item_id) || 0;
    const percentage = Math.round((votes / Math.max(groupSize, responsesList.length || 1)) * 1000) / 10;
    const projected_cost = item.is_shared
      ? votes > 0
        ? item.price * (item.planned_qty || 1)
        : 0
      : item.price * total_qty;
    return {
      item_id: item.item_id,
      name: item.name,
      category: item.category,
      price: item.price,
      image_url: item.image_url,
      is_shared: item.is_shared,
      votes,
      total_qty,
      percentage: Math.min(100, percentage),
      projected_cost,
    };
  });

  const activePlatters = [...db.platters]
    .filter((p) => includeInactive || p.active)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  const platterVotes = new Map<string, number>();
  for (const p of activePlatters) platterVotes.set(p.platter_id, 0);
  for (const resp of responsesList) {
    if (resp.selected_platter_id && platterVotes.has(resp.selected_platter_id)) {
      platterVotes.set(resp.selected_platter_id, (platterVotes.get(resp.selected_platter_id) || 0) + 1);
    }
  }

  const platter_stats: PlatterStat[] = activePlatters.map((p) => {
    const votes = platterVotes.get(p.platter_id) || 0;
    return {
      platter_id: p.platter_id,
      name: p.name,
      image_url: p.image_url,
      votes,
      percentage: Math.min(100, Math.round((votes / Math.max(groupSize, responsesList.length || 1)) * 1000) / 10),
    };
  });

  const projectedItemsTotal = food_stats.reduce((acc, s) => acc + s.projected_cost, 0);
  const water_budget = db.settings.water_budget;
  const water_share_per_person = Math.round((water_budget / groupSize) * 100) / 100;
  const projected_grand_total = Math.round((projectedItemsTotal + water_budget) * 100) / 100;
  const recommended_collection_per_person = db.settings.recommended_collection_per_person;
  const total_collection = recommended_collection_per_person * groupSize;
  const totalMealCosts = responsesList.reduce((acc, r) => acc + computePersonalCost(r.items, allItems, groupSize), 0);

  const budget: BudgetSummary = {
    water_budget,
    water_share_per_person,
    group_size: groupSize,
    recommended_collection_per_person,
    total_collection,
    projected_grand_total,
    projected_per_person: Math.round((projected_grand_total / groupSize) * 100) / 100,
    average_meal_cost: responsesList.length > 0 ? Math.round((totalMealCosts / responsesList.length) * 100) / 100 : 0,
    projected_remaining_balance: Math.round((total_collection - projected_grand_total) * 100) / 100,
  };

  const votesList = Object.values(db.suggestion_votes);
  const suggestions: Suggestion[] = Object.values(db.suggestions)
    .map((s) => {
      const relevant = votesList.filter((v) => v.suggestion_id === s.suggestion_id);
      const upvotes = relevant.filter((v) => v.vote === 'up').length;
      const downvotes = relevant.filter((v) => v.vote === 'down').length;
      const mine = viewerUid ? relevant.find((v) => v.uid === viewerUid)?.vote || null : null;
      return { ...s, upvotes, downvotes, net_votes: upvotes - downvotes, my_vote: mine };
    })
    .sort((a, b) => b.net_votes - a.net_votes || b.created_at.localeCompare(a.created_at));

  const rawMine = viewerUid ? db.responses[viewerUid] || null : null;
  const my_response: ResponseRecord | null = rawMine
    ? {
        ...rawMine,
        estimated_cost: computePersonalCost(rawMine.items, allItems, groupSize),
      }
    : null;

  const enrichedParticipants: ParticipantProfile[] = db.participants.map((p) => {
    const resp = db.responses[p.id];
    const fallbackEmoji = INITIAL_PARTICIPANTS.find((d) => d.id === p.id)?.emoji || '🙂';
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      emoji: p.emoji || fallbackEmoji,
      has_voted: Boolean(resp),
      estimated_cost: resp ? computePersonalCost(resp.items, allItems, groupSize) : 0,
      updated_at: resp?.updated_at || null,
    };
  });

  const my_participant =
    viewerUid && VALID_MEMBER_IDS.has(viewerUid)
      ? enrichedParticipants.find((p) => p.id === viewerUid) || null
      : null;

  return {
    version: db.version,
    settings: { ...db.settings },
    participants: enrichedParticipants,
    my_participant,
    food_items: itemsForView.map((i) => ({ ...i })),
    combination_images: [...db.combination_images].sort((a, b) => b.priority - a.priority),
    platters: activePlatters.map((p) => ({ ...p, ingredient_ids: [...p.ingredient_ids] })),
    total_participants: groupSize,
    response_count: responsesList.length,
    food_stats,
    platter_stats,
    budget,
    suggestions,
    my_response,
    server_time: new Date().toISOString(),
  };
}

interface SseClient {
  id: string;
  res: Response;
  uid: string | null;
}
const sseClients = new Map<string, SseClient>();

function broadcastLiveUpdate(): void {
  for (const client of sseClients.values()) {
    try {
      const payload = buildLiveState(client.uid, false);
      client.res.write(`event: state\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      sseClients.delete(client.id);
    }
  }
}

setInterval(() => {
  for (const client of sseClients.values()) {
    try {
      client.res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      sseClients.delete(client.id);
    }
  }
}, 25_000).unref();

// ------------------------------------------------------------------
// Express App & Middleware
// ------------------------------------------------------------------

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const standardJson = express.json({ limit: '256kb' });
const uploadJson = express.json({ limit: '6mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/admin/upload' && req.method === 'POST') {
    next();
    return;
  }
  standardJson(req, res, next);
});

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function verifyOriginForMutation(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (req.headers['x-requested-with'] === 'RamnaPicnic') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      if (new URL(origin).host === host) {
        next();
        return;
      }
    } catch {
      // deny below
    }
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  next();
}

app.use('/api', verifyOriginForMutation);

// Serve uploaded food images directly from server disk (no Firebase Storage)
app.get('/api/uploads/:filename', (req: Request, res: Response) => {
  const safeName = path.basename(req.params.filename);
  if (!/^[a-f0-9-]+\.(jpg|jpeg|png|webp|gif)$/.test(safeName)) {
    res.status(404).end();
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    version: db.version,
    admin_configured: isAdminConfigured(),
    rtdb_status: rtdbStatus,
    rtdb_last_sync_at: rtdbLastSyncAt,
  });
});

app.get('/api/state', async (req: Request, res: Response) => {
  const uid = await resolveActorUid(req);
  res.json(buildLiveState(uid, false));
});

// ------------------------------------------------------------------
// 8-Member Selection & Box Color Customization
// ------------------------------------------------------------------

app.post('/api/participants/select', async (req: Request, res: Response) => {
  const participantId = typeof req.body?.participant_id === 'string' ? req.body.participant_id.trim().toLowerCase() : '';
  if (!VALID_MEMBER_IDS.has(participantId)) {
    res.status(400).json({ error: 'Please select one of the 8 picnic members.' });
    return;
  }
  setMemberCookie(req, res, participantId);
  const state = buildLiveState(participantId, false);
  res.json({ participant: state.my_participant, state });
});

app.post('/api/participants/logout', (req: Request, res: Response) => {
  clearMemberCookie(req, res);
  res.json({ ok: true });
});

app.put('/api/participants/:participantId/color', async (req: Request, res: Response) => {
  const participantId = String(req.params.participantId || '').trim().toLowerCase();
  const color = typeof req.body?.color === 'string' ? req.body.color.trim() : '';
  if (!VALID_MEMBER_IDS.has(participantId)) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (!SAFE_HEX_COLOR_RE.test(color)) {
    res.status(400).json({ error: 'Choose a valid hex color (e.g. #246A42).' });
    return;
  }
  await withWriteLock(() => {
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw Object.assign(new Error('Member not found.'), { status: 404 });
    target.color = color;
    commitDb();
  });
  const actorUid = await resolveActorUid(req);
  const state = buildLiveState(actorUid, false);
  const updated = state.participants.find((p) => p.id === participantId) || null;
  res.json({ participant: updated, state });
});

app.put('/api/participants/:participantId/emoji', async (req: Request, res: Response) => {
  const participantId = String(req.params.participantId || '').trim().toLowerCase();
  const rawEmoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : '';
  if (!VALID_MEMBER_IDS.has(participantId)) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }
  if (!rawEmoji || rawEmoji.length > 16) {
    res.status(400).json({ error: 'Please pick or type a valid emoji.' });
    return;
  }
  // Reject plain HTML/control chars just to keep badge clean
  if (/[<>\r\n\t]/.test(rawEmoji)) {
    res.status(400).json({ error: 'Invalid emoji characters.' });
    return;
  }
  await withWriteLock(() => {
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw Object.assign(new Error('Member not found.'), { status: 404 });
    target.emoji = rawEmoji;
    commitDb();
  });
  const actorUid = await resolveActorUid(req);
  const state = buildLiveState(actorUid, false);
  const updated = state.participants.find((p) => p.id === participantId) || null;
  res.json({ participant: updated, state });
});

app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const id = crypto.randomUUID();
  const client: SseClient = { id, res, uid: null };
  sseClients.set(id, client);

  // Send initial public aggregate state immediately (never expose personal data via SSE)
  const initial = buildLiveState(null, false);
  res.write(`event: state\ndata: ${JSON.stringify(initial)}\n\n`);

  req.on('close', () => sseClients.delete(id));
});

// Middleware allowing selected picnic member ID (cross-browser) OR verified Firebase Anonymous UID
async function requireParticipantOrFirebase(req: Request, res: Response, next: NextFunction): Promise<void> {
  const uid = await resolveActorUid(req);
  if (!uid) {
    res.status(401).json({ error: 'Please pick your name box first to save your vote.' });
    return;
  }
  (req as Request & { uid: string }).uid = uid;
  next();
}

function sanitizeResponseItems(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw Object.assign(new Error('Invalid selection payload.'), { status: 400 });
  }
  const activeMap = new Map(db.food_items.filter((i) => i.active).map((i) => [i.item_id, i]));
  const cleaned: Record<string, number> = {};
  let baseCount = 0;

  for (const [itemId, rawQty] of Object.entries(raw as Record<string, unknown>)) {
    const item = activeMap.get(itemId);
    if (!item) continue;
    const qty = Math.floor(Number(rawQty));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const clamped = Math.min(qty, Math.max(1, item.max_qty));
    cleaned[itemId] = clamped;
    if (item.category === 'lunch_base') baseCount += 1;
  }

  if (Object.keys(cleaned).length === 0) {
    throw Object.assign(new Error('Add at least one item before submitting your picnic menu.'), { status: 400 });
  }
  if (!db.settings.allow_multiple_lunch_bases && baseCount > 1) {
    throw Object.assign(new Error('Please choose only one rice or main lunch base.'), { status: 400 });
  }
  return cleaned;
}

// One-response-per-member/UID initial submit
app.post('/api/responses', requireParticipantOrFirebase, async (req: Request, res: Response) => {
  const uid = (req as Request & { uid: string }).uid;
  try {
    const saved = await withWriteLock(() => {
      if (!db.settings.voting_open) {
        throw Object.assign(new Error('Voting is currently closed by the organizer.'), { status: 403 });
      }
      if (db.responses[uid]) {
        throw Object.assign(
          new Error('You already submitted a response. Use "Update My Response" to edit it.'),
          { status: 409 },
        );
      }
      const items = sanitizeResponseItems(req.body?.items);
      const selected_platter_id =
        typeof req.body?.selected_platter_id === 'string' &&
        db.platters.some((p) => p.platter_id === req.body.selected_platter_id)
          ? req.body.selected_platter_id
          : null;
      const member = db.participants.find((p) => p.id === uid);
      const now = new Date().toISOString();
      const record: ResponseRecord = {
        uid,
        participant_name: member?.name,
        source: member ? 'member' : undefined,
        items,
        selected_platter_id,
        estimated_cost: computePersonalCost(items, db.food_items, db.settings.group_size),
        submitted_at: now,
        updated_at: now,
        edit_count: 0,
      };
      db.responses[uid] = record;
      commitDb();
      return record;
    });
    res.status(201).json({ response: saved, state: buildLiveState(uid, false) });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not save response.' });
  }
});

// Edit existing response for same member ID or Firebase Anonymous UID
app.put('/api/responses/me', requireParticipantOrFirebase, async (req: Request, res: Response) => {
  const uid = (req as Request & { uid: string }).uid;
  try {
    const saved = await withWriteLock(() => {
      if (!db.settings.voting_open) {
        throw Object.assign(new Error('Voting is currently closed by the organizer.'), { status: 403 });
      }
      const existing = db.responses[uid];
      if (!existing) {
        throw Object.assign(new Error('Submit your initial menu first before editing.'), { status: 404 });
      }
      const items = sanitizeResponseItems(req.body?.items);
      const selected_platter_id =
        typeof req.body?.selected_platter_id === 'string' &&
        db.platters.some((p) => p.platter_id === req.body.selected_platter_id)
          ? req.body.selected_platter_id
          : null;
      const member = db.participants.find((p) => p.id === uid);
      const updated: ResponseRecord = {
        uid,
        participant_name: member?.name || existing.participant_name,
        source: member ? 'member' : existing.source,
        items,
        selected_platter_id,
        estimated_cost: computePersonalCost(items, db.food_items, db.settings.group_size),
        submitted_at: existing.submitted_at,
        updated_at: new Date().toISOString(),
        edit_count: existing.edit_count + 1,
      };
      db.responses[uid] = updated;
      commitDb();
      return updated;
    });
    res.json({ response: saved, state: buildLiveState(uid, false) });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not update response.' });
  }
});

// Community food suggestions
app.post('/api/suggestions', requireParticipantOrFirebase, async (req: Request, res: Response) => {
  const uid = (req as Request & { uid: string }).uid;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const category = req.body?.category as SuggestionCategory;
  const estimated_price = Number(req.body?.estimated_price);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Food name must be 2–100 characters.' });
    return;
  }
  if (!VALID_SUGGESTION_CATEGORIES.includes(category)) {
    res.status(400).json({ error: 'Choose a valid food category.' });
    return;
  }
  if (!Number.isFinite(estimated_price) || estimated_price < 0 || estimated_price > 50000) {
    res.status(400).json({ error: 'Estimated price must be between ৳0 and ৳50,000.' });
    return;
  }
  if (description.length > 400) {
    res.status(400).json({ error: 'Description must be under 400 characters.' });
    return;
  }

  try {
    await withWriteLock(() => {
      if (!db.settings.voting_open) {
        throw Object.assign(new Error('Voting is closed; new suggestions are paused.'), { status: 403 });
      }
      const suggestion_id = slugId('sug', name);
      const now = new Date().toISOString();
      db.suggestions[suggestion_id] = {
        suggestion_id,
        uid,
        name,
        category,
        estimated_price: Math.round(estimated_price * 100) / 100,
        description,
        status: 'pending',
        created_at: now,
      };
      db.suggestion_votes[`${suggestion_id}__${uid}`] = {
        suggestion_id,
        uid,
        vote: 'up',
        updated_at: now,
      };
      commitDb();
    });
    res.status(201).json({ state: buildLiveState(uid, false) });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to save suggestion.' });
  }
});

app.put('/api/suggestions/:suggestionId/vote', requireParticipantOrFirebase, async (req: Request, res: Response) => {
  const uid = (req as Request & { uid: string }).uid;
  const suggestionId = req.params.suggestionId;
  const vote = req.body?.vote as VoteDirection | null;

  if (vote !== 'up' && vote !== 'down' && vote !== null) {
    res.status(400).json({ error: 'Invalid vote.' });
    return;
  }
  try {
    await withWriteLock(() => {
      if (!db.settings.voting_open) {
        throw Object.assign(new Error('Voting is closed.'), { status: 403 });
      }
      if (!db.suggestions[suggestionId]) {
        throw Object.assign(new Error('Suggestion not found.'), { status: 404 });
      }
      const key = `${suggestionId}__${uid}`;
      if (vote === null) {
        delete db.suggestion_votes[key];
      } else {
        db.suggestion_votes[key] = { suggestion_id: suggestionId, uid, vote, updated_at: new Date().toISOString() };
      }
      commitDb();
    });
    res.json({ state: buildLiveState(uid, false) });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to vote.' });
  }
});

// ------------------------------------------------------------------
// /sunny ADMIN ROUTES (Server-Side Password Verification Only)
// ------------------------------------------------------------------

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminAuthenticated(req)) {
    res.status(403).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

app.get('/api/admin/status', (req: Request, res: Response) => {
  res.json({
    admin_authenticated: isAdminAuthenticated(req),
    admin_configured: isAdminConfigured(),
  });
});

app.post('/api/admin/claim', async (req: Request, res: Response) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'local').split(',')[0].trim();
  if (!checkRateLimit(`admin-claim:${ip}`, 15, 60_000)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
    return;
  }
  if (isAdminConfigured()) {
    res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (password.length < 6 || password.length > 64) {
    res.status(400).json({ error: 'Password must be 6–64 characters.' });
    return;
  }
  await withWriteLock(() => {
    if (isAdminConfigured()) {
      throw Object.assign(new Error('Already configured.'), { status: 409 });
    }
    db.admin_password_hash = hashPassword(password);
    commitDb();
  });
  setAdminCookie(req, res, signAdminCookie());
  res.json({ ok: true, admin_authenticated: true });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'local').split(',')[0].trim();
  if (!checkRateLimit(`admin-login:${ip}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
    return;
  }
  if (!isAdminConfigured()) {
    res.status(409).json({ error: 'Admin password is not set yet. Create it on this page first.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!checkAdminPassword(password)) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }
  setAdminCookie(req, res, signAdminCookie());
  res.json({ ok: true, admin_authenticated: true });
});

app.post('/api/admin/logout', (req: Request, res: Response) => {
  clearAdminCookie(req, res);
  res.json({ ok: true });
});

function getSubmissionDisplay(r: ResponseRecord): { name: string; color: string; is_guest: boolean } {
  const member = db.participants.find((p) => p.id === r.uid);
  if (member) {
    return { name: member.name, color: member.color, is_guest: false };
  }
  const fallbackName =
    r.participant_name ||
    (r.uid.startsWith('Guest-')
      ? r.uid
      : `Guest-${crypto.createHash('sha256').update(r.uid).digest('hex').slice(0, 6).toUpperCase()}`);
  return { name: fallbackName, color: '#8A8374', is_guest: true };
}

app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
  const live = buildLiveState(null, true);
  const submissions: AnonymousSubmissionView[] = Object.values(db.responses)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((r) => {
      const display = getSubmissionDisplay(r);
      return {
        uid: r.uid,
        short_id: display.name,
        participant_name: display.name,
        participant_color: display.color,
        is_guest: display.is_guest,
        status: r.edit_count > 0 ? 'updated' : 'submitted',
        items: r.items,
        selected_platter_id: r.selected_platter_id,
        estimated_cost: computePersonalCost(r.items, db.food_items, db.settings.group_size),
        submitted_at: r.submitted_at,
        updated_at: r.updated_at,
        edit_count: r.edit_count,
      };
    });

  const payload: AdminOverviewPayload = {
    admin_authenticated: true,
    admin_configured: isAdminConfigured(),
    participants: live.participants,
    food_items: live.food_items,
    combination_images: live.combination_images,
    platters: live.platters,
    submissions,
    settings: live.settings,
    suggestions: live.suggestions,
    food_stats: live.food_stats,
    platter_stats: live.platter_stats,
    budget: live.budget,
    response_count: live.response_count,
    rtdb_status: rtdbStatus,
    rtdb_last_sync_at: rtdbLastSyncAt,
    rtdb_error: rtdbError,
  };
  res.json(payload);
});

app.post('/api/admin/sync-firebase', requireAdmin, async (_req: Request, res: Response) => {
  if (!hasFirebaseCredentials()) {
    res.status(400).json({
      error:
        'Add FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_DATABASE_SECRET in AI Studio Secrets first, then restart.',
      rtdb_status: 'not_configured',
    });
    return;
  }
  try {
    await pushDbToFirebaseRtdb();
    res.json({ ok: true, rtdb_status: rtdbStatus, rtdb_last_sync_at: rtdbLastSyncAt, rtdb_error: null });
  } catch (err) {
    rtdbStatus = 'error';
    rtdbError = err instanceof Error ? err.message : 'Firebase sync failed.';
    res.status(502).json({ error: rtdbError, rtdb_status: rtdbStatus });
  }
});

// Per-entry vote management for /sunny (supports adding/creating votes for any of the 8 members + editing existing)
app.put('/api/admin/responses/:uid', requireAdmin, async (req: Request, res: Response) => {
  const targetUid = String(req.params.uid || '').trim();
  try {
    const updated = await withWriteLock(() => {
      const existing = db.responses[targetUid];
      const member = db.participants.find((p) => p.id === targetUid);
      if (!existing && !member) {
        throw Object.assign(new Error('Vote entry not found.'), { status: 404 });
      }
      const items = sanitizeResponseItems(req.body?.items);
      const selected_platter_id =
        req.body?.selected_platter_id === undefined
          ? existing?.selected_platter_id ?? null
          : typeof req.body?.selected_platter_id === 'string' &&
              db.platters.some((p) => p.platter_id === req.body.selected_platter_id)
            ? req.body.selected_platter_id
            : null;
      const now = new Date().toISOString();
      const next: ResponseRecord = existing
        ? {
            ...existing,
            participant_name: member?.name || existing.participant_name,
            source: member ? 'member' : existing.source,
            items,
            selected_platter_id,
            estimated_cost: computePersonalCost(items, db.food_items, db.settings.group_size),
            updated_at: now,
            edit_count: existing.edit_count + 1,
          }
        : {
            uid: targetUid,
            participant_name: member?.name,
            source: 'member',
            items,
            selected_platter_id,
            estimated_cost: computePersonalCost(items, db.food_items, db.settings.group_size),
            submitted_at: now,
            updated_at: now,
            edit_count: 0,
          };
      db.responses[targetUid] = next;
      commitDb();
      return next;
    });
    res.json({ response: updated });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.post('/api/admin/responses/:uid/assign', requireAdmin, async (req: Request, res: Response) => {
  const sourceUid = String(req.params.uid || '').trim();
  const targetId =
    typeof req.body?.target_participant_id === 'string' ? req.body.target_participant_id.trim().toLowerCase() : '';
  const overwrite = Boolean(req.body?.overwrite);

  if (!VALID_MEMBER_IDS.has(targetId)) {
    res.status(400).json({ error: 'Choose one of the 8 picnic members.' });
    return;
  }
  try {
    await withWriteLock(() => {
      const existing = db.responses[sourceUid];
      if (!existing) throw Object.assign(new Error('Vote entry not found.'), { status: 404 });
      if (sourceUid === targetId) return;
      if (db.responses[targetId] && !overwrite) {
        const targetMember = db.participants.find((p) => p.id === targetId);
        throw Object.assign(
          new Error(`${targetMember?.name || targetId} already has a saved vote. Delete it first before reassigning.`),
          { status: 409 },
        );
      }
      const member = db.participants.find((p) => p.id === targetId);
      db.responses[targetId] = {
        ...existing,
        uid: targetId,
        participant_name: member?.name,
        source: 'member',
        updated_at: new Date().toISOString(),
      };
      delete db.responses[sourceUid];
      commitDb();
    });
    res.json({ ok: true });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/responses/:uid', requireAdmin, async (req: Request, res: Response) => {
  const targetUid = String(req.params.uid || '').trim();
  try {
    await withWriteLock(() => {
      if (!db.responses[targetUid]) throw Object.assign(new Error('Vote entry not found.'), { status: 404 });
      delete db.responses[targetUid];
      commitDb();
    });
    res.json({ ok: true });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

// Direct photo upload for /sunny (stored locally on server — no Firebase Storage)
app.post('/api/admin/upload', requireAdmin, uploadJson, (req: Request, res: Response) => {
  const rawBase64 = typeof req.body?.content_base64 === 'string' ? req.body.content_base64 : '';
  const cleaned = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  if (!cleaned || cleaned.length > 5_600_000) {
    res.status(400).json({ error: 'Please upload a valid image under 4 MB.' });
    return;
  }
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
    return;
  }
  const ext = detectImageExtension(buffer);
  if (!ext) {
    res.status(400).json({ error: 'Only JPEG, PNG, WebP, and GIF images are supported.' });
    return;
  }
  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid destination path.' });
    return;
  }
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(targetPath, buffer);
  res.json({ url: `/api/uploads/${filename}` });
});

// Food items CRUD + reorder
app.post('/api/admin/food-items', requireAdmin, async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const category = req.body?.category as FoodCategory;
  const price = Number(req.body?.price);
  const max_qty = Number(req.body?.max_qty ?? 1);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
  const image_url = typeof req.body?.image_url === 'string' ? req.body.image_url.trim() : '';
  const is_shared = Boolean(req.body?.is_shared);
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim().slice(0, 8) : '';

  if (name.length < 1 || name.length > 100) {
    res.status(400).json({ error: 'Item name is required (max 100 chars).' });
    return;
  }
  if (!VALID_FOOD_CATEGORIES.includes(category)) {
    res.status(400).json({ error: 'Invalid food category.' });
    return;
  }
  if (!Number.isFinite(price) || price < 0 || price > 50000) {
    res.status(400).json({ error: 'Invalid price.' });
    return;
  }
  if (!isSafeUrl(image_url)) {
    res.status(400).json({ error: 'Image URL must be a direct http(s) link or left empty.' });
    return;
  }

  const created = await withWriteLock(() => {
    const maxOrder = db.food_items.reduce((m, i) => Math.max(m, i.sort_order), 0);
    const item: FoodItem = {
      item_id: slugId('food', name),
      name,
      category,
      price: Math.round(price * 100) / 100,
      description,
      image_url,
      max_qty: Math.max(1, Math.min(20, Math.round(max_qty || 1))),
      is_shared,
      active: true,
      sort_order: maxOrder + 1,
      planned_qty: is_shared ? 1 : db.settings.group_size,
      emoji,
    };
    db.food_items.push(item);
    commitDb();
    return item;
  });
  res.status(201).json({ item: created });
});

app.put('/api/admin/food-items/:itemId', requireAdmin, async (req: Request, res: Response) => {
  const itemId = req.params.itemId;
  try {
    const updated = await withWriteLock(() => {
      const target = db.food_items.find((i) => i.item_id === itemId);
      if (!target) throw Object.assign(new Error('Food item not found.'), { status: 404 });

      if (typeof req.body?.name === 'string' && req.body.name.trim()) target.name = req.body.name.trim().slice(0, 100);
      if (VALID_FOOD_CATEGORIES.includes(req.body?.category)) target.category = req.body.category;
      if (req.body?.price !== undefined) {
        const p = Number(req.body.price);
        if (Number.isFinite(p) && p >= 0 && p <= 50000) target.price = Math.round(p * 100) / 100;
      }
      if (req.body?.max_qty !== undefined) {
        const q = Number(req.body.max_qty);
        if (Number.isFinite(q) && q >= 1 && q <= 20) target.max_qty = Math.round(q);
      }
      if (typeof req.body?.description === 'string') target.description = req.body.description.trim().slice(0, 400);
      if (typeof req.body?.image_url === 'string') {
        const nextUrl = req.body.image_url.trim();
        if (!isSafeUrl(nextUrl)) {
          throw Object.assign(new Error('Image URL must be a direct http(s) link or left empty.'), { status: 400 });
        }
        target.image_url = nextUrl;
      }
      if (typeof req.body?.is_shared === 'boolean') target.is_shared = req.body.is_shared;
      if (typeof req.body?.active === 'boolean') target.active = req.body.active;
      if (typeof req.body?.emoji === 'string') target.emoji = req.body.emoji.trim().slice(0, 8);
      if (req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))) {
        target.sort_order = Number(req.body.sort_order);
      }

      // Recalculate existing response costs without losing any responses
      for (const resp of Object.values(db.responses)) {
        resp.estimated_cost = computePersonalCost(resp.items, db.food_items, db.settings.group_size);
      }
      commitDb();
      return target;
    });
    res.json({ item: updated });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/food-items/:itemId', requireAdmin, async (req: Request, res: Response) => {
  await withWriteLock(() => {
    db.food_items = db.food_items.filter((i) => i.item_id !== req.params.itemId);
    commitDb();
  });
  res.json({ ok: true });
});

// Combination image CRUD
app.post('/api/admin/combinations', requireAdmin, async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const ingredient_ids = Array.isArray(req.body?.ingredient_ids)
    ? req.body.ingredient_ids.filter((id: unknown): id is string => typeof id === 'string')
    : [];
  const image_url = typeof req.body?.image_url === 'string' ? req.body.image_url.trim() : '';
  const fallback_image_url =
    typeof req.body?.fallback_image_url === 'string' ? req.body.fallback_image_url.trim() : '';
  const category = (['lunch', 'breakfast', 'evening', 'platter'].includes(req.body?.category)
    ? req.body.category
    : 'lunch') as CombinationImage['category'];
  const priority = Number.isFinite(Number(req.body?.priority)) ? Number(req.body.priority) : 10;

  if (!name || ingredient_ids.length === 0 || !image_url || !isSafeUrl(image_url) || !isSafeUrl(fallback_image_url)) {
    res.status(400).json({ error: 'Name, at least one ingredient, and a valid image are required.' });
    return;
  }

  const created = await withWriteLock(() => {
    const combo: CombinationImage = {
      combo_id: slugId('combo', name),
      name: name.slice(0, 120),
      category,
      ingredient_ids: Array.from(new Set(ingredient_ids)),
      image_url,
      fallback_image_url: fallback_image_url || image_url,
      priority,
    };
    db.combination_images.push(combo);
    commitDb();
    return combo;
  });
  res.status(201).json({ combination: created });
});

app.put('/api/admin/combinations/:comboId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const updated = await withWriteLock(() => {
      const target = db.combination_images.find((c) => c.combo_id === req.params.comboId);
      if (!target) throw Object.assign(new Error('Combination not found.'), { status: 404 });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) target.name = req.body.name.trim().slice(0, 120);
      if (Array.isArray(req.body?.ingredient_ids)) {
        const clean = req.body.ingredient_ids.filter((id: unknown): id is string => typeof id === 'string');
        if (clean.length > 0) target.ingredient_ids = Array.from(new Set(clean));
      }
      if (typeof req.body?.image_url === 'string') {
        const nextUrl = req.body.image_url.trim();
        if (!nextUrl || !isSafeUrl(nextUrl)) {
          throw Object.assign(new Error('Combination image URL must be a direct http(s) link.'), { status: 400 });
        }
        target.image_url = nextUrl;
      }
      if (typeof req.body?.fallback_image_url === 'string') {
        const nextFallback = req.body.fallback_image_url.trim();
        if (!isSafeUrl(nextFallback)) {
          throw Object.assign(new Error('Fallback image URL must be a direct http(s) link or left empty.'), { status: 400 });
        }
        target.fallback_image_url = nextFallback;
      }
      if (['lunch', 'breakfast', 'evening', 'platter'].includes(req.body?.category)) {
        target.category = req.body.category;
      }
      if (req.body?.priority !== undefined && Number.isFinite(Number(req.body.priority))) {
        target.priority = Number(req.body.priority);
      }
      commitDb();
      return target;
    });
    res.json({ combination: updated });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/combinations/:comboId', requireAdmin, async (req: Request, res: Response) => {
  await withWriteLock(() => {
    db.combination_images = db.combination_images.filter((c) => c.combo_id !== req.params.comboId);
    commitDb();
  });
  res.json({ ok: true });
});

// Predefined platters CRUD
app.post('/api/admin/platters', requireAdmin, async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
  const ingredient_ids = Array.isArray(req.body?.ingredient_ids)
    ? req.body.ingredient_ids.filter((id: unknown): id is string => typeof id === 'string')
    : [];
  const image_url = typeof req.body?.image_url === 'string' ? req.body.image_url.trim() : '';
  const price_override =
    req.body?.price_override === null || req.body?.price_override === '' || req.body?.price_override === undefined
      ? null
      : Number(req.body.price_override);

  if (!name || ingredient_ids.length === 0 || !isSafeUrl(image_url)) {
    res.status(400).json({ error: 'Platter name, ingredients, and valid image URL are required.' });
    return;
  }

  const created = await withWriteLock(() => {
    const maxOrder = db.platters.reduce((m, p) => Math.max(m, p.sort_order), 0);
    const platter: PredefinedPlatter = {
      platter_id: slugId('platter', name),
      name: name.slice(0, 120),
      description,
      ingredient_ids: Array.from(new Set(ingredient_ids)),
      image_url,
      price_override: price_override !== null && Number.isFinite(price_override) && price_override >= 0 ? price_override : null,
      active: true,
      sort_order: maxOrder + 1,
    };
    db.platters.push(platter);
    commitDb();
    return platter;
  });
  res.status(201).json({ platter: created });
});

app.put('/api/admin/platters/:platterId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const updated = await withWriteLock(() => {
      const target = db.platters.find((p) => p.platter_id === req.params.platterId);
      if (!target) throw Object.assign(new Error('Platter not found.'), { status: 404 });
      if (typeof req.body?.name === 'string' && req.body.name.trim()) target.name = req.body.name.trim().slice(0, 120);
      if (typeof req.body?.description === 'string') target.description = req.body.description.trim().slice(0, 400);
      if (Array.isArray(req.body?.ingredient_ids)) {
        target.ingredient_ids = Array.from(
          new Set(req.body.ingredient_ids.filter((id: unknown): id is string => typeof id === 'string')),
        );
      }
      if (typeof req.body?.image_url === 'string') {
        const nextUrl = req.body.image_url.trim();
        if (!isSafeUrl(nextUrl)) {
          throw Object.assign(new Error('Platter image URL must be a direct http(s) link or left empty.'), { status: 400 });
        }
        target.image_url = nextUrl;
      }
      if ('price_override' in (req.body || {})) {
        const val = req.body.price_override;
        target.price_override =
          val === null || val === '' ? null : Number.isFinite(Number(val)) && Number(val) >= 0 ? Number(val) : target.price_override;
      }
      if (typeof req.body?.active === 'boolean') target.active = req.body.active;
      if (req.body?.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))) {
        target.sort_order = Number(req.body.sort_order);
      }
      commitDb();
      return target;
    });
    res.json({ platter: updated });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/platters/:platterId', requireAdmin, async (req: Request, res: Response) => {
  await withWriteLock(() => {
    db.platters = db.platters.filter((p) => p.platter_id !== req.params.platterId);
    commitDb();
  });
  res.json({ ok: true });
});

// Approve / reject suggestions & optionally add straight to official menu
app.put('/api/admin/suggestions/:suggestionId', requireAdmin, async (req: Request, res: Response) => {
  const status = req.body?.status as SuggestionStatus;
  const addToMenu = Boolean(req.body?.add_to_menu);
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  try {
    await withWriteLock(() => {
      const sug = db.suggestions[req.params.suggestionId];
      if (!sug) throw Object.assign(new Error('Suggestion not found.'), { status: 404 });
      sug.status = status;
      if (status === 'approved' && addToMenu) {
        const mappedCat: FoodCategory =
          sug.category === 'breakfast'
            ? 'breakfast'
            : sug.category === 'drinks'
              ? 'drinks'
              : sug.category === 'dessert'
                ? 'dessert'
                : sug.category === 'lunch'
                  ? 'lunch_extra'
                  : 'evening';
        const exists = db.food_items.some((i) => i.name.toLowerCase() === sug.name.toLowerCase());
        if (!exists) {
          const maxOrder = db.food_items.reduce((m, i) => Math.max(m, i.sort_order), 0);
          db.food_items.push({
            item_id: slugId('sugitem', sug.name),
            name: sug.name,
            category: mappedCat,
            price: sug.estimated_price,
            description: sug.description || 'Added from community suggestions.',
            image_url: '',
            max_qty: 2,
            is_shared: false,
            active: true,
            sort_order: maxOrder + 1,
            emoji: '✨',
          });
        }
      }
      commitDb();
    });
    res.json({ ok: true });
  } catch (err) {
    res.status((err as { status?: number }).status || 500).json({ error: (err as Error).message });
  }
});

app.delete('/api/admin/suggestions/:suggestionId', requireAdmin, async (req: Request, res: Response) => {
  const suggestionId = req.params.suggestionId;
  await withWriteLock(() => {
    delete db.suggestions[suggestionId];
    for (const [key, vote] of Object.entries(db.suggestion_votes)) {
      if (vote.suggestion_id === suggestionId) {
        delete db.suggestion_votes[key];
      }
    }
    commitDb();
  });
  res.json({ ok: true });
});

// Settings & poll controls
app.put('/api/admin/settings', requireAdmin, async (req: Request, res: Response) => {
  await withWriteLock(() => {
    if (typeof req.body?.voting_open === 'boolean') db.settings.voting_open = req.body.voting_open;
    if (typeof req.body?.menu_finalized === 'boolean') db.settings.menu_finalized = req.body.menu_finalized;
    if (typeof req.body?.allow_multiple_lunch_bases === 'boolean') {
      db.settings.allow_multiple_lunch_bases = req.body.allow_multiple_lunch_bases;
    }
    if (req.body?.water_budget !== undefined && Number.isFinite(Number(req.body.water_budget))) {
      db.settings.water_budget = Math.max(0, Number(req.body.water_budget));
    }
    if (req.body?.water_litres !== undefined && Number.isFinite(Number(req.body.water_litres))) {
      db.settings.water_litres = Math.max(0, Number(req.body.water_litres));
    }
    if (req.body?.group_size !== undefined && Number.isFinite(Number(req.body.group_size))) {
      db.settings.group_size = Math.max(1, Math.min(100, Math.round(Number(req.body.group_size))));
    }
    if (
      req.body?.recommended_collection_per_person !== undefined &&
      Number.isFinite(Number(req.body.recommended_collection_per_person))
    ) {
      db.settings.recommended_collection_per_person = Math.max(0, Number(req.body.recommended_collection_per_person));
    }
    db.settings.updated_at = new Date().toISOString();
    commitDb();
  });
  res.json({ settings: db.settings });
});

app.post('/api/admin/reset-poll', requireAdmin, async (req: Request, res: Response) => {
  if (String(req.body?.confirmation || '').trim() !== 'RESET') {
    res.status(400).json({ error: 'Type RESET to confirm.' });
    return;
  }
  await withWriteLock(() => {
    db.responses = {};
    if (req.body?.clear_suggestions) {
      db.suggestions = {};
      db.suggestion_votes = {};
    }
    commitDb();
  });
  res.json({ ok: true });
});

app.get('/api/admin/export-csv', requireAdmin, (_req: Request, res: Response) => {
  const live = buildLiveState(null, true);
  const itemNames = new Map(live.food_items.map((i) => [i.item_id, i.name]));
  const rows: string[] = [
    ['Section', 'Name', 'Category', 'Votes', 'Total Qty', 'Price (BDT)', 'Projected (BDT)', 'Details'].map(csvCell).join(','),
  ];
  for (const s of live.food_stats) {
    rows.push(['Food Item', s.name, s.category, s.votes, s.total_qty, s.price, s.projected_cost, `${s.percentage}%`].map(csvCell).join(','));
  }
  for (const p of live.platter_stats) {
    rows.push(['Platter', p.name, 'platter', p.votes, p.votes, '', '', `${p.percentage}%`].map(csvCell).join(','));
  }
  for (const r of Object.values(db.responses)) {
    const display = getSubmissionDisplay(r);
    const summary = Object.entries(r.items)
      .map(([id, qty]) => `${itemNames.get(id) || id} x${qty}`)
      .join('; ');
    rows.push(['Submission', display.name, r.edit_count > 0 ? 'updated' : 'submitted', '', '', '', computePersonalCost(r.items, db.food_items, db.settings.group_size), summary].map(csvCell).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ramna-picnic-results.csv"');
  res.send(rows.join('\r\n'));
});

// Start server with Vite dev middleware or built static SPA (supports /sunny SPA route!)
async function startServer(): Promise<void> {
  await initFirebaseRtdbSync();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = fs.existsSync(path.join(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ramna Picnic Planner server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
