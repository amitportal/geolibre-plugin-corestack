import type {
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  GeoJsonPoint,
  GeoJsonPolygon,
  GeoLibreAppAPI,
} from "./host-api";

// ---------------------------------------------------------------------------
// 1. Indic Digit Normalization
// ---------------------------------------------------------------------------

const INDIC_ZERO_CODEPOINTS = [
  0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66,
];

export function normalizeIndicDigits(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    let mapped = false;
    for (let z = 0; z < INDIC_ZERO_CODEPOINTS.length; z += 1) {
      const zero = INDIC_ZERO_CODEPOINTS[z];
      if (code >= zero && code <= zero + 9) {
        out += String(code - zero);
        mapped = true;
        break;
      }
    }
    if (!mapped) out += input[i];
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Open Location Code (Plus Code) — Spec-Compliant, 15-Digit Cap, O(1) Wrap
// ---------------------------------------------------------------------------

export const OLC_ALPHABET = "23456789CFGHJMPQRVWX";
const OLC_SEPARATOR = "+";
const OLC_SEPARATOR_POSITION = 8;
const OLC_PADDING_CHAR = "0";
const OLC_ENCODING_BASE = 20;
const OLC_LATITUDE_MAX = 90;
const OLC_LONGITUDE_MAX = 180;
const OLC_PAIR_CODE_LENGTH = 10;
const OLC_MAX_DIGIT_COUNT = 15;
const OLC_GRID_CODE_LENGTH = OLC_MAX_DIGIT_COUNT - OLC_PAIR_CODE_LENGTH;
const OLC_GRID_ROWS = 5;
const OLC_GRID_COLUMNS = 4;
const OLC_PAIR_PRECISION = OLC_ENCODING_BASE ** 3;
const OLC_FINAL_LAT_PRECISION = OLC_PAIR_PRECISION * OLC_GRID_ROWS ** OLC_GRID_CODE_LENGTH;
const OLC_FINAL_LON_PRECISION = OLC_PAIR_PRECISION * OLC_GRID_COLUMNS ** OLC_GRID_CODE_LENGTH;

const OLC_CHAR_VALUES = new Map<string, number>(
  Array.from(OLC_ALPHABET).map((ch, idx) => [ch, idx]),
);

export interface OlcArea {
  code: string;
  latitudeLo: number;
  longitudeLo: number;
  latitudeHi: number;
  longitudeHi: number;
  latitudeCenter: number;
  longitudeCenter: number;
  codeLength: number;
  bbox: [number, number, number, number];
}

function clipLatitude(lat: number): number {
  return Math.min(OLC_LATITUDE_MAX, Math.max(-OLC_LATITUDE_MAX, lat));
}

function normalizeLongitude(lon: number): number {
  const wrapped = ((((lon + OLC_LONGITUDE_MAX) % 360) + 360) % 360) - OLC_LONGITUDE_MAX;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function olcLatPrecision(len: number): number {
  if (len <= OLC_PAIR_CODE_LENGTH) return OLC_ENCODING_BASE ** Math.floor(len / -2 + 2);
  return OLC_ENCODING_BASE ** -3 / OLC_GRID_ROWS ** (len - OLC_PAIR_CODE_LENGTH);
}

export function isValidOlc(code: string): boolean {
  if (typeof code !== "string" || code.length <= 1) return false;
  const sepIndex = code.indexOf(OLC_SEPARATOR);
  if (sepIndex === -1 || sepIndex !== code.lastIndexOf(OLC_SEPARATOR)) return false;
  if (sepIndex > OLC_SEPARATOR_POSITION || sepIndex % 2 === 1) return false;
  if (code.length - sepIndex - 1 === 1) return false;

  const upper = code.toUpperCase();
  const padIndex = upper.indexOf(OLC_PADDING_CHAR);
  if (padIndex !== -1) {
    if (sepIndex < OLC_SEPARATOR_POSITION) return false;
    if (padIndex === 0 || padIndex % 2 === 1) return false;
    if (upper.length !== sepIndex + 1) return false;
    for (let i = padIndex; i < sepIndex; i += 1) {
      if (upper[i] !== OLC_PADDING_CHAR) return false;
    }
  }
  if (upper.replace(/[+0]/g, "").length > OLC_MAX_DIGIT_COUNT) return false;

  for (let i = 0; i < upper.length; i += 1) {
    const ch = upper[i];
    if (ch !== OLC_SEPARATOR && ch !== OLC_PADDING_CHAR && !OLC_CHAR_VALUES.has(ch)) {
      return false;
    }
  }
  return true;
}

export function isShortOlc(code: string): boolean {
  if (!isValidOlc(code)) return false;
  const sepIndex = code.indexOf(OLC_SEPARATOR);
  return sepIndex >= 0 && sepIndex < OLC_SEPARATOR_POSITION;
}

export function isFullOlc(code: string): boolean {
  if (!isValidOlc(code) || isShortOlc(code)) return false;
  const upper = code.toUpperCase();
  const firstLatValue = (OLC_CHAR_VALUES.get(upper[0]) ?? 0) * OLC_ENCODING_BASE;
  if (firstLatValue >= OLC_LATITUDE_MAX * 2) return false;
  if (upper.length > 1) {
    const firstLonValue = (OLC_CHAR_VALUES.get(upper[1]) ?? 0) * OLC_ENCODING_BASE;
    if (firstLonValue >= OLC_LONGITUDE_MAX * 2) return false;
  }
  return true;
}

export function encodeOlc(latitude: number, longitude: number, codeLength = 10): string {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error("encodeOlc: coordinates must be finite");
  }
  if (
    !Number.isInteger(codeLength) ||
    codeLength < 2 ||
    (codeLength < OLC_PAIR_CODE_LENGTH && codeLength % 2 === 1)
  ) {
    throw new Error(`Invalid OLC length: ${codeLength}`);
  }
  const len = Math.min(codeLength, OLC_MAX_DIGIT_COUNT);
  let lat = clipLatitude(latitude);
  const lon = normalizeLongitude(longitude);
  if (lat === OLC_LATITUDE_MAX) lat -= olcLatPrecision(len);

  let latInt = Math.floor(
    Math.round((lat + OLC_LATITUDE_MAX) * OLC_FINAL_LAT_PRECISION * 1e6) / 1e6,
  );
  let lonInt = Math.floor(
    Math.round((lon + OLC_LONGITUDE_MAX) * OLC_FINAL_LON_PRECISION * 1e6) / 1e6,
  );
  const maxLatInt = OLC_LATITUDE_MAX * 2 * OLC_FINAL_LAT_PRECISION;
  if (latInt >= maxLatInt) latInt = maxLatInt - 1;
  if (latInt < 0) latInt = 0;
  const maxLonInt = OLC_LONGITUDE_MAX * 2 * OLC_FINAL_LON_PRECISION;
  lonInt = ((lonInt % maxLonInt) + maxLonInt) % maxLonInt;

  const digits = new Array<string>(OLC_MAX_DIGIT_COUNT);
  for (let i = OLC_MAX_DIGIT_COUNT - 1; i >= OLC_PAIR_CODE_LENGTH; i -= 1) {
    const latDigit = latInt % OLC_GRID_ROWS;
    const lonDigit = lonInt % OLC_GRID_COLUMNS;
    digits[i] = OLC_ALPHABET[latDigit * OLC_GRID_COLUMNS + lonDigit];
    latInt = Math.floor(latInt / OLC_GRID_ROWS);
    lonInt = Math.floor(lonInt / OLC_GRID_COLUMNS);
  }
  for (let pos = OLC_PAIR_CODE_LENGTH - 2; pos >= 0; pos -= 2) {
    const latDigit = latInt % OLC_ENCODING_BASE;
    const lonDigit = lonInt % OLC_ENCODING_BASE;
    digits[pos] = OLC_ALPHABET[latDigit];
    digits[pos + 1] = OLC_ALPHABET[lonDigit];
    latInt = Math.floor(latInt / OLC_ENCODING_BASE);
    lonInt = Math.floor(lonInt / OLC_ENCODING_BASE);
  }
  if (len < OLC_SEPARATOR_POSITION) {
    return digits.slice(0, len).join("").padEnd(OLC_SEPARATOR_POSITION, OLC_PADDING_CHAR) + OLC_SEPARATOR;
  }
  return (
    digits.slice(0, OLC_SEPARATOR_POSITION).join("") +
    OLC_SEPARATOR +
    digits.slice(OLC_SEPARATOR_POSITION, len).join("")
  );
}

export function decodeOlc(code: string): OlcArea {
  if (!isFullOlc(code)) {
    throw new Error(`Invalid full OLC: ${code}`);
  }
  const upper = code.toUpperCase();
  const clean = upper.replace(/[+0]/g, "");
  const codeLength = clean.length;

  let latRes = OLC_ENCODING_BASE * OLC_FINAL_LAT_PRECISION;
  let lonRes = OLC_ENCODING_BASE * OLC_FINAL_LON_PRECISION;
  let latInt = 0;
  let lonInt = 0;

  const pairCount = Math.min(codeLength, OLC_PAIR_CODE_LENGTH);
  for (let i = 0; i < pairCount; i += 2) {
    if (i > 0) {
      latRes /= OLC_ENCODING_BASE;
      lonRes /= OLC_ENCODING_BASE;
    }
    latInt += (OLC_CHAR_VALUES.get(clean[i]) ?? 0) * latRes;
    lonInt += (OLC_CHAR_VALUES.get(clean[i + 1]) ?? 0) * lonRes;
  }
  for (let i = OLC_PAIR_CODE_LENGTH; i < codeLength; i += 1) {
    latRes /= OLC_GRID_ROWS;
    lonRes /= OLC_GRID_COLUMNS;
    const digit = OLC_CHAR_VALUES.get(clean[i]) ?? 0;
    latInt += Math.floor(digit / OLC_GRID_COLUMNS) * latRes;
    lonInt += (digit % OLC_GRID_COLUMNS) * lonRes;
  }

  const latitudeLo = -OLC_LATITUDE_MAX + latInt / OLC_FINAL_LAT_PRECISION;
  const latitudeHi = -OLC_LATITUDE_MAX + (latInt + latRes) / OLC_FINAL_LAT_PRECISION;
  const longitudeLo = -OLC_LONGITUDE_MAX + lonInt / OLC_FINAL_LON_PRECISION;
  const longitudeHi = -OLC_LONGITUDE_MAX + (lonInt + lonRes) / OLC_FINAL_LON_PRECISION;

  return {
    code: upper,
    latitudeLo,
    longitudeLo,
    latitudeHi,
    longitudeHi,
    latitudeCenter: Math.min(latitudeLo + (latitudeHi - latitudeLo) / 2, OLC_LATITUDE_MAX),
    longitudeCenter: Math.min(longitudeLo + (longitudeHi - longitudeLo) / 2, OLC_LONGITUDE_MAX),
    codeLength,
    bbox: [longitudeLo, latitudeLo, longitudeHi, latitudeHi],
  };
}

export function recoverNearestOlc(
  shortCode: string,
  referenceLatitude: number,
  referenceLongitude: number,
): string {
  if (isFullOlc(shortCode)) return shortCode.toUpperCase();
  if (!isShortOlc(shortCode)) throw new Error(`Invalid short OLC: ${shortCode}`);
  const refLat = clipLatitude(referenceLatitude);
  const refLon = normalizeLongitude(referenceLongitude);
  const upperShort = shortCode.toUpperCase();
  const paddingLength = OLC_SEPARATOR_POSITION - upperShort.indexOf(OLC_SEPARATOR);
  const resolution = OLC_ENCODING_BASE ** (2 - paddingLength / 2);
  const halfResolution = resolution / 2;

  const refFull = encodeOlc(refLat, refLon, OLC_PAIR_CODE_LENGTH);
  const area = decodeOlc(refFull.slice(0, paddingLength) + upperShort);

  let latCenter = area.latitudeCenter;
  let lonCenter = area.longitudeCenter;
  if (refLat + halfResolution < latCenter && latCenter - resolution >= -OLC_LATITUDE_MAX) {
    latCenter -= resolution;
  } else if (refLat - halfResolution > latCenter && latCenter + resolution <= OLC_LATITUDE_MAX) {
    latCenter += resolution;
  }
  if (refLon + halfResolution < lonCenter) lonCenter -= resolution;
  else if (refLon - halfResolution > lonCenter) lonCenter += resolution;

  return encodeOlc(latCenter, lonCenter, area.codeLength);
}

// ---------------------------------------------------------------------------
// 3. India Post DIGIPIN Codec (Levels 1..10)
// ---------------------------------------------------------------------------

export const DIGIPIN_BOUNDS = {
  minLat: 2.5,
  maxLat: 38.5,
  minLon: 63.5,
  maxLon: 99.5,
} as const;

const DIGIPIN_GRID: readonly (readonly [string, string, string, string])[] = [
  ["F", "C", "9", "8"],
  ["J", "3", "2", "7"],
  ["K", "4", "5", "6"],
  ["L", "M", "P", "T"],
] as const;

const DIGIPIN_CELL_MAP = new Map<string, readonly [number, number]>(
  DIGIPIN_GRID.flatMap((row, r) => row.map((ch, c) => [ch, [r, c]] as const)),
);

export interface DigipinArea {
  code: string;
  displayCode: string;
  level: number;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
}

export function normalizeDigipin(input: string): string | null {
  if (typeof input !== "string") return null;
  let body = normalizeIndicDigits(input).trim().replace(/\./g, "-");
  if (!body) return null;
  body = body.replace(/^digipin\s*:\s*/i, "").trim();
  if (!body || /^-|-$|--/.test(body)) return null;
  if (!/^[23456789CFJKLMPT\s-]+$/i.test(body)) return null;
  const compact = body.replace(/[\s-]+/g, "").toUpperCase();
  if (compact.length < 1 || compact.length > 10) return null;
  for (let i = 0; i < compact.length; i += 1) {
    if (!DIGIPIN_CELL_MAP.has(compact[i])) return null;
  }
  return compact;
}

export function formatDigipinDisplay(input: string): string {
  const code = normalizeDigipin(input);
  if (!code) throw new Error(`Invalid DIGIPIN: ${input}`);
  if (code.length <= 3) return code;
  if (code.length <= 7) return `${code.slice(0, 3)}-${code.slice(3)}`;
  return `${code.slice(0, 3)}-${code.slice(3, 7)}-${code.slice(7)}`;
}

export function encodeDigipin(lat: number, lon: number, level = 10): string | null {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < DIGIPIN_BOUNDS.minLat ||
    lat > DIGIPIN_BOUNDS.maxLat ||
    lon < DIGIPIN_BOUNDS.minLon ||
    lon > DIGIPIN_BOUNDS.maxLon
  ) {
    return null;
  }
  let minLat: number = DIGIPIN_BOUNDS.minLat;
  let maxLat: number = DIGIPIN_BOUNDS.maxLat;
  let minLon: number = DIGIPIN_BOUNDS.minLon;
  let maxLon: number = DIGIPIN_BOUNDS.maxLon;
  let code = "";
  for (let l = 1; l <= level; l += 1) {
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;
    let row = 3;
    let nextMaxLat = maxLat;
    let nextMinLat = maxLat - latDiv;
    for (let r = 0; r < 4; r += 1) {
      if (lat >= nextMinLat && lat <= nextMaxLat) {
        row = r;
        break;
      }
      nextMaxLat = nextMinLat;
      nextMinLat = nextMaxLat - latDiv;
    }
    let col = 3;
    let nextMinLon = minLon;
    let nextMaxLon = minLon + lonDiv;
    for (let c = 0; c < 4; c += 1) {
      if (lon >= nextMinLon && lon <= nextMaxLon) {
        col = c;
        break;
      }
      nextMinLon = nextMaxLon;
      nextMaxLon = nextMinLon + lonDiv;
    }
    code += DIGIPIN_GRID[row][col];
    minLat = nextMinLat;
    maxLat = nextMaxLat;
    minLon = nextMinLon;
    maxLon = nextMaxLon;
  }
  return code;
}

export function decodeDigipin(input: string): DigipinArea {
  const code = normalizeDigipin(input);
  if (!code) throw new Error(`Invalid DIGIPIN: ${input}`);
  let minLat: number = DIGIPIN_BOUNDS.minLat;
  let maxLat: number = DIGIPIN_BOUNDS.maxLat;
  let minLon: number = DIGIPIN_BOUNDS.minLon;
  let maxLon: number = DIGIPIN_BOUNDS.maxLon;
  for (let i = 0; i < code.length; i += 1) {
    const [row, col] = DIGIPIN_CELL_MAP.get(code[i])!;
    const latDiv = (maxLat - minLat) / 4;
    const lonDiv = (maxLon - minLon) / 4;
    const newMaxLat = maxLat - row * latDiv;
    minLat = newMaxLat - latDiv;
    maxLat = newMaxLat;
    const newMinLon = minLon + col * lonDiv;
    maxLon = newMinLon + lonDiv;
    minLon = newMinLon;
  }
  return {
    code,
    displayCode: formatDigipinDisplay(code),
    level: code.length,
    lat: (minLat + maxLat) / 2,
    lon: (minLon + maxLon) / 2,
    bbox: [minLon, minLat, maxLon, maxLat],
  };
}

// ---------------------------------------------------------------------------
// 4. Coordinates (Bug-Free: Curly Quotes OK, No Silent Global Lon/Lat Swap)
// ---------------------------------------------------------------------------

export interface ParsedCoordinate {
  lat: number;
  lon: number;
  /** Suggested India `(lon, lat)` swap ONLY when both orders are plausible in India. */
  alternateIndiaSwap?: { lat: number; lon: number };
}

const DMS_PART_RE =
  /^([+-]?\d+(?:\.\d+)?)\s*°(?:\s*(\d+(?:\.\d+)?)\s*['′’])?(?:\s*(\d+(?:\.\d+)?)\s*(?:"|″|”|''))?\s*([NSEW])?$/i;

function parseDmsPart(raw: string): { value: number; hemi?: "N" | "S" | "E" | "W" } | null {
  const m = DMS_PART_RE.exec(raw.trim());
  if (!m) return null;
  const deg = Number(m[1]);
  const min = m[2] !== undefined ? Number(m[2]) : 0;
  const sec = m[3] !== undefined ? Number(m[3]) : 0;
  if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
  if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return null;
  const sign = deg < 0 ? -1 : 1;
  let value = sign * (Math.abs(deg) + min / 60 + sec / 3600);
  const hemi = m[4]?.toUpperCase() as "N" | "S" | "E" | "W" | undefined;
  if (hemi === "S" || hemi === "W") value = -Math.abs(value);
  return { value, hemi };
}

/**
 * Parse DD or DMS coordinates (supporting straight and curly quotes `’` `”`).
 * Never silently swaps unlabeled global pairs (so `69.6492, 18.9553` stays
 * Tromsø, Norway instead of flipping to the Arabian Sea).
 */
export function parseCoordinate(input: string): ParsedCoordinate | null {
  const clean = normalizeIndicDigits(input).trim();
  if (!clean) return null;

  // DMS pair (comma- or whitespace-separated)
  if (clean.includes("°")) {
    const parts = clean.includes(",")
      ? clean.split(",").map((s) => s.trim())
      : clean.match(/[+-]?\d+(?:\.\d+)?\s*°[^NSEW°]*[NSEW]?/gi)?.map((s) => s.trim()) ?? null;
    if (parts && parts.length === 2) {
      const a = parseDmsPart(parts[0]);
      const b = parseDmsPart(parts[1]);
      if (a && b) {
        let lat = a.value;
        let lon = b.value;
        if ((a.hemi === "E" || a.hemi === "W") && (b.hemi === "N" || b.hemi === "S")) {
          lat = b.value;
          lon = a.value;
        }
        if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
          return { lat, lon };
        }
      }
    }
  }

  // Reject bare 6-digit Indian PINs like `110 001` or `120 045` when there is no
  // decimal point, sign, comma, or hemisphere (both halves are 3-digit ints >= 100
  // outside latitude range anyway, or small space-separated ints).
  const ddRe =
    /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([NS])?\s*(?:,|;|\s+)\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([EW])?$/i;
  const dd = ddRe.exec(clean);
  if (dd) {
    const hasDelimiterOrDecimal = /[,;.]|[NSEW+-]/i.test(clean);
    let lat = Number(dd[1]);
    let lon = Number(dd[3]);
    if (dd[2]?.toUpperCase() === "S") lat = -Math.abs(lat);
    if (dd[4]?.toUpperCase() === "W") lon = -Math.abs(lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    // Plain space-separated integers like `120 045` have |120| > 90 already;
    // require delimiter/decimal/hemisphere if both are bare 3-digit zero-padded tokens.
    if (!hasDelimiterOrDecimal && /^0\d+$/.test(dd[3])) return null;

    const unlabeled = !dd[2] && !dd[4];
    const swapInIndia =
      unlabeled &&
      lat >= DIGIPIN_BOUNDS.minLon &&
      lat <= DIGIPIN_BOUNDS.maxLon &&
      lon >= DIGIPIN_BOUNDS.minLat &&
      lon <= DIGIPIN_BOUNDS.maxLat;

    return {
      lat,
      lon,
      ...(swapInIndia ? { alternateIndiaSwap: { lat: lon, lon: lat } } : {}),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// 5. CoRE Stack `CS-*` Entity Handles & Unified Offline Location Resolver
// ---------------------------------------------------------------------------

export const CORESTACK_ENTITY_TYPES = [
  "STATE",
  "DIST",
  "TEH",
  "GP",
  "BASIN",
  "SUBBASIN",
  "MWS",
  "VIL",
  "WB",
  "ZOI",
  "PLAN",
  "PT",
] as const;

export type CoreStackEntityType = (typeof CORESTACK_ENTITY_TYPES)[number];

export interface ResolvedLocationCode {
  kind: "olc" | "olc-short" | "digipin" | "coords" | "cs-handle";
  code: string;
  label: string;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
  geometry: GeoJsonPoint | GeoJsonPolygon;
  olc: string;
  digipin: string | null;
  csHandle: string;
  entityType?: CoreStackEntityType;
  entityId?: string;
  alternateIndiaSwap?: { lat: number; lon: number };
}

function bboxToPolygon(bbox: [number, number, number, number]): GeoJsonPolygon {
  const [w, s, e, n] = bbox;
  return {
    type: "Polygon",
    coordinates: [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ],
  };
}

export function buildCoreStackHandle(
  entityType: CoreStackEntityType,
  lat: number,
  lon: number,
  entityId?: string | number | null,
): { olc: string; digipin: string | null; csHandle: string } {
  const olc = encodeOlc(lat, lon, 10);
  const rawDigi = encodeDigipin(lat, lon, 10);
  const digipin = rawDigi ? formatDigipinDisplay(rawDigi) : null;
  const cleanId =
    entityId !== undefined && entityId !== null && String(entityId).trim() !== ""
      ? String(entityId).trim().replace(/[\s@]+/g, "_")
      : undefined;
  const prefix = cleanId ? `CS-${entityType}:${cleanId}` : `CS-${entityType}`;
  return { olc, digipin, csHandle: `${prefix}@${olc}` };
}

function shouldAcceptUnprefixedDigipin(raw: string, compact: string): boolean {
  if (/^\s*digipin\s*:/i.test(raw)) return true;
  const hasSep = /[.\s-]/.test(raw.trim());
  const hasLetter = /[CFJKLMPT]/.test(compact);
  if (compact.length === 10) return hasLetter || hasSep;
  return hasSep && compact.length >= 4 && hasLetter;
}

const CS_HANDLE_RE =
  /^CS-(STATE|DIST|TEH|GP|BASIN|SUBBASIN|MWS|VIL|WB|ZOI|PLAN|PT)(?::([^@\s]+))?@(.+)$/i;

/**
 * Resolve any CoRE Stack `CS-*` entity handle, Plus Code (full or short with
 * viewport center), India Post DIGIPIN, or DD/DMS coordinate offline.
 */
export function resolveLocationCode(
  input: string,
  referenceCenter?: readonly [number, number] | null,
): ResolvedLocationCode | null {
  if (typeof input !== "string") return null;
  const trimmed = normalizeIndicDigits(input).trim();
  if (!trimmed) return null;

  // 1. CoRE Stack structured handle: `CS-MWS:123@7JWV439J+26`
  const handleMatch = CS_HANDLE_RE.exec(trimmed);
  if (handleMatch) {
    const entityType = handleMatch[1].toUpperCase() as CoreStackEntityType;
    const entityId = handleMatch[2]?.trim() || undefined;
    const target = handleMatch[3].trim();
    const inner = resolveLocationCode(target, referenceCenter) ?? (normalizeDigipin(target) ? digipinToResolved(decodeDigipin(target)) : null);
    if (!inner) return null;
    const codes = buildCoreStackHandle(entityType, inner.lat, inner.lon, entityId);
    return {
      ...inner,
      kind: "cs-handle",
      code: codes.csHandle,
      label: `${entityId ? `CS-${entityType}:${entityId}` : `CS-${entityType}`} (${inner.label})`,
      entityType,
      entityId,
      csHandle: codes.csHandle,
    };
  }

  // 2. Open Location Code (Plus Code) — standalone token only
  const strippedOlc = trimmed.replace(/^olc\s*:\s*/i, "").trim();
  if (strippedOlc && !/\s/.test(strippedOlc)) {
    if (isFullOlc(strippedOlc)) {
      const area = decodeOlc(strippedOlc);
      const codes = buildCoreStackHandle("PT", area.latitudeCenter, area.longitudeCenter);
      return {
        kind: "olc",
        code: area.code,
        label: `Plus Code ${area.code}`,
        lat: area.latitudeCenter,
        lon: area.longitudeCenter,
        bbox: area.bbox,
        geometry: bboxToPolygon(area.bbox),
        olc: area.code,
        digipin: codes.digipin,
        csHandle: `CS-PT@${area.code}`,
      };
    }
    if (
      isShortOlc(strippedOlc) &&
      referenceCenter &&
      Number.isFinite(referenceCenter[0]) &&
      Number.isFinite(referenceCenter[1])
    ) {
      const full = recoverNearestOlc(strippedOlc, referenceCenter[1], referenceCenter[0]);
      const area = decodeOlc(full);
      const codes = buildCoreStackHandle("PT", area.latitudeCenter, area.longitudeCenter);
      return {
        kind: "olc-short",
        code: area.code,
        label: `Plus Code ${area.code}`,
        lat: area.latitudeCenter,
        lon: area.longitudeCenter,
        bbox: area.bbox,
        geometry: bboxToPolygon(area.bbox),
        olc: area.code,
        digipin: codes.digipin,
        csHandle: `CS-PT@${area.code}`,
      };
    }
  }

  // 3. Coordinate pair (DD / DMS) before unprefixed DIGIPIN so space-separated
  //    numeric pairs like `28 77` or `28.6239 77.23` are never misread as DIGIPINs.
  const hasExplicitDigipinPrefix = /^digipin\s*:/i.test(trimmed);
  if (!hasExplicitDigipinPrefix) {
    const coord = parseCoordinate(trimmed);
    if (coord) {
      const codes = buildCoreStackHandle("PT", coord.lat, coord.lon);
      return {
        kind: "coords",
        code: `${coord.lat.toFixed(6)}, ${coord.lon.toFixed(6)}`,
        label: `${coord.lat.toFixed(5)}°, ${coord.lon.toFixed(5)}°`,
        lat: coord.lat,
        lon: coord.lon,
        bbox: [coord.lon, coord.lat, coord.lon, coord.lat],
        geometry: { type: "Point", coordinates: [coord.lon, coord.lat] },
        olc: codes.olc,
        digipin: codes.digipin,
        csHandle: codes.csHandle,
        ...(coord.alternateIndiaSwap ? { alternateIndiaSwap: coord.alternateIndiaSwap } : {}),
      };
    }
  }

  // 4. India Post DIGIPIN (strict unprefixed guard prevents false matches on `KL`, `110001`, `120 045`)
  const digiCompact = normalizeDigipin(trimmed);
  if (digiCompact && shouldAcceptUnprefixedDigipin(trimmed, digiCompact)) {
    return digipinToResolved(decodeDigipin(digiCompact));
  }

  return null;
}

function digipinToResolved(area: DigipinArea): ResolvedLocationCode {
  const codes = buildCoreStackHandle("PT", area.lat, area.lon);
  return {
    kind: "digipin",
    code: area.displayCode,
    label: `DIGIPIN ${area.displayCode} (L${area.level})`,
    lat: area.lat,
    lon: area.lon,
    bbox: area.bbox,
    geometry: bboxToPolygon(area.bbox),
    olc: codes.olc,
    digipin: area.displayCode,
    csHandle: codes.csHandle,
  };
}

/** Recognize a 6-digit Indian PIN code (`110001` or `110 001` starting with 1–8). */
export function normalizeIndianPin(input: string): string | null {
  const clean = normalizeIndicDigits(input).trim();
  const m = /^(?:pin\s*[:#-]?\s*)?([1-8]\d{2})\s?-?\s?(\d{3})$/i.exec(clean);
  return m ? `${m[1]}${m[2]}` : null;
}

// ---------------------------------------------------------------------------
// 6. Unicode-Safe Fuzzy Text Scorer & Loaded-Layer Feature Search
//    (Fixes BigInt coercion, property-key leak, double-space crash, and CJK = 0)
// ---------------------------------------------------------------------------

function normalizeUnicodeTokens(text: string): string[] {
  return normalizeIndicDigits(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function diceBigrams(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a.includes(b) || b.includes(a) ? 0.7 : 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) ?? 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const prev = counts.get(bg) ?? 0;
    if (prev > 0) {
      overlap += 1;
      counts.set(bg, prev - 1);
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

/**
 * Score how well `query` matches `candidate` in `[0, 1]`. Safe on empty tokens,
 * multi-space gaps (`"house 123  456"`), Indic scripts, and CJK (`"北京"`).
 */
export function scoreFuzzyText(query: string, candidate: string): number {
  const qTokens = normalizeUnicodeTokens(query);
  const cTokens = normalizeUnicodeTokens(candidate);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  const qJoined = qTokens.join(" ");
  const cJoined = cTokens.join(" ");
  if (qJoined === cJoined) return 1;
  if (cJoined.startsWith(qJoined)) return 0.92;
  if (cJoined.includes(qJoined)) return 0.84;

  let total = 0;
  for (const qt of qTokens) {
    let best = 0;
    for (const ct of cTokens) {
      if (ct === qt) {
        best = 1;
        break;
      }
      if (ct.startsWith(qt)) {
        best = Math.max(best, 0.88);
      } else if (ct.includes(qt)) {
        best = Math.max(best, 0.75);
      } else {
        best = Math.max(best, diceBigrams(qt, ct) * 0.8);
      }
    }
    total += best;
  }
  return total / qTokens.length;
}

export function safePropertyValueToString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return null;
  return null;
}

export function geometryBoundsAndCenter(
  geometry: unknown,
): { bbox: [number, number, number, number]; center: [number, number] } | null {
  if (!geometry || typeof geometry !== "object") return null;
  const g = geometry as { type?: string; coordinates?: unknown };
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (
      node.length >= 2 &&
      typeof node[0] === "number" &&
      typeof node[1] === "number" &&
      Number.isFinite(node[0]) &&
      Number.isFinite(node[1])
    ) {
      minLon = Math.min(minLon, node[0]);
      maxLon = Math.max(maxLon, node[0]);
      minLat = Math.min(minLat, node[1]);
      maxLat = Math.max(maxLat, node[1]);
      return;
    }
    for (const child of node) walk(child);
  };
  walk(g.coordinates);
  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null;
  return {
    bbox: [minLon, minLat, maxLon, maxLat],
    center: [(minLon + maxLon) / 2, (minLat + maxLat) / 2],
  };
}

export interface LoadedLayerSearchHit {
  layerId: string;
  layerName: string;
  field: string;
  value: string;
  score: number;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
  inView: boolean;
  olc: string;
  digipin: string | null;
  csHandle: string;
  geometry: GeoJsonPoint | GeoJsonPolygon;
}

function inferEntityTypeFromLayer(layerName: string, props: Record<string, unknown>): CoreStackEntityType {
  const lower = layerName.toLowerCase();
  if (lower.includes("mws") || lower.includes("watershed") || "mws_uid" in props || "uid" in props) {
    return "MWS";
  }
  if (lower.includes("waterbod") || lower.includes("pond") || lower.includes("tank")) return "WB";
  if (lower.includes("village") || "village_name" in props) return "VIL";
  if (lower.includes("tehsil") || lower.includes("block")) return "TEH";
  if (lower.includes("district")) return "DIST";
  return "PT";
}

function bboxesOverlap(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/**
 * Search attribute *values* (never property names!) across loaded visible vector
 * layers in GeoLibre, safely coercing `BigInt` values and computing OLC/DIGIPIN/`CS-*`
 * handles for every matched feature.
 */
export function searchLoadedLayers(
  app: Pick<GeoLibreAppAPI, "listLayers" | "getLayerFeatures">,
  query: string,
  viewBounds?: readonly [number, number, number, number] | null,
  limit = 10,
): LoadedLayerSearchHit[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const layers = app.listLayers?.() ?? [];
  const hits: LoadedLayerSearchHit[] = [];

  for (const layer of layers) {
    if (!layer.visible) continue;
    const features = app.getLayerFeatures?.(layer.id) ?? [];
    for (const feature of features) {
      const props = feature.properties;
      if (!props || typeof props !== "object") continue;
      let bestField = "";
      let bestVal = "";
      let bestScore = 0;

      // Match property VALUES only (never property keys!).
      for (const [key, rawVal] of Object.entries(props)) {
        const text = safePropertyValueToString(rawVal);
        if (!text) continue;
        const score = scoreFuzzyText(trimmed, text);
        if (score > bestScore) {
          bestScore = score;
          bestField = key;
          bestVal = text;
        }
      }
      if (bestScore < 0.55) continue;

      const geomInfo = geometryBoundsAndCenter(feature.geometry);
      if (!geomInfo) continue;
      const [lon, lat] = geomInfo.center;
      const entityType = inferEntityTypeFromLayer(layer.name, props);
      const rawId = props.mws_uid ?? props.uid ?? props.id ?? feature.id;
      const codes = buildCoreStackHandle(entityType, lat, lon, rawId as string | number | undefined);
      const inView = Boolean(viewBounds && bboxesOverlap(geomInfo.bbox, viewBounds));
      const isArea = geomInfo.bbox[2] > geomInfo.bbox[0] && geomInfo.bbox[3] > geomInfo.bbox[1];
      hits.push({
        layerId: layer.id,
        layerName: layer.name,
        field: bestField,
        value: bestVal,
        score: bestScore + (inView ? 0.15 : 0),
        lat,
        lon,
        bbox: geomInfo.bbox,
        inView,
        olc: codes.olc,
        digipin: codes.digipin,
        csHandle: codes.csHandle,
        geometry: isArea ? bboxToPolygon(geomInfo.bbox) : { type: "Point", coordinates: [lon, lat] },
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}

export function utmEpsgForLatLon(lat: number, lon: number): number {
  const zone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  return lat >= 0 ? 32600 + zone : 32700 + zone;
}

// ---------------------------------------------------------------------------
// 7. Nine-Script Indic Transliteration & Phonetic Fuzzy Search
// ---------------------------------------------------------------------------

const INDIC_BLOCK_BASES = [
  0x0900, // Devanagari (Hindi, Marathi, Nepali, Sanskrit)
  0x0980, // Bengali / Assamese
  0x0a00, // Gurmukhi (Punjabi)
  0x0a80, // Gujarati
  0x0b00, // Odia
  0x0b80, // Tamil
  0x0c00, // Telugu
  0x0c80, // Kannada
  0x0d00, // Malayalam
];

const INDIC_VOWELS: Record<number, string> = {
  0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "ee", 0x09: "u", 0x0a: "oo",
  0x0b: "ri", 0x0e: "e", 0x0f: "e", 0x10: "ai", 0x12: "o", 0x13: "o", 0x14: "au",
};

const INDIC_CONSONANTS: Record<number, string> = {
  0x15: "k", 0x16: "kh", 0x17: "g", 0x18: "gh", 0x19: "ng",
  0x1a: "ch", 0x1b: "chh", 0x1c: "j", 0x1d: "jh", 0x1e: "ny",
  0x1f: "t", 0x20: "th", 0x21: "d", 0x22: "dh", 0x23: "n",
  0x24: "t", 0x25: "th", 0x26: "d", 0x27: "dh", 0x28: "n", 0x29: "n",
  0x2a: "p", 0x2b: "ph", 0x2c: "b", 0x2d: "bh", 0x2e: "m",
  0x2f: "y", 0x30: "r", 0x31: "r", 0x32: "l", 0x33: "l", 0x34: "l",
  0x35: "v", 0x36: "sh", 0x37: "sh", 0x38: "s", 0x39: "h",
  0x58: "k", 0x59: "kh", 0x5a: "g", 0x5b: "z", 0x5c: "r", 0x5d: "rh",
  0x5e: "f", 0x5f: "y",
};

const INDIC_MATRAS: Record<number, string> = {
  0x3e: "a", 0x3f: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri",
  0x46: "e", 0x47: "e", 0x48: "ai", 0x4a: "o", 0x4b: "o", 0x4c: "au",
};

const INDIC_ANUSVARA: Record<number, string> = { 0x01: "n", 0x02: "n", 0x03: "h" };
const INDIC_VIRAMA = 0x4d;
const INDIC_NUKTA = 0x3c;

export function transliterateIndic(text: string): string {
  if (typeof text !== "string" || !text) return "";
  const input = normalizeIndicDigits(text);
  let out = "";
  const n = input.length;
  let i = 0;
  while (i < n) {
    const cp = input.charCodeAt(i);
    let base = -1;
    for (let b = 0; b < INDIC_BLOCK_BASES.length; b += 1) {
      if (cp >= INDIC_BLOCK_BASES[b] && cp < INDIC_BLOCK_BASES[b] + 0x80) {
        base = INDIC_BLOCK_BASES[b];
        break;
      }
    }
    if (base === -1) {
      out += input[i];
      i += 1;
      continue;
    }
    const off = cp - base;
    if (INDIC_VOWELS[off]) {
      out += INDIC_VOWELS[off];
      i += 1;
    } else if (INDIC_CONSONANTS[off]) {
      let cons = INDIC_CONSONANTS[off];
      i += 1;
      if (i < n && input.charCodeAt(i) - base === INDIC_NUKTA) {
        if (off === 0x21) cons = "r";
        else if (off === 0x22) cons = "rh";
        else if (off === 0x1c) cons = "z";
        else if (off === 0x2b) cons = "f";
        i += 1;
      }
      if (i < n) {
        const nextCp = input.charCodeAt(i);
        if (nextCp >= base && nextCp < base + 0x80) {
          const nxt = nextCp - base;
          if (nxt === INDIC_VIRAMA) {
            out += cons;
            i += 1;
          } else if (INDIC_MATRAS[nxt]) {
            out += cons + INDIC_MATRAS[nxt];
            i += 1;
          } else {
            out += `${cons}a`;
          }
        } else {
          out += cons;
        }
      } else {
        out += cons;
      }
    } else if (INDIC_MATRAS[off]) {
      out += INDIC_MATRAS[off];
      i += 1;
    } else if (INDIC_ANUSVARA[off]) {
      out += INDIC_ANUSVARA[off];
      i += 1;
    } else {
      i += 1;
    }
  }
  return out;
}

const INDIAN_TOPONYM_ALIASES: Record<string, string> = {
  orissa: "odisha",
  uttaranchal: "uttarakhand",
  pondicherry: "puducherry",
  bangalore: "bengaluru",
  bombay: "mumbai",
  calcutta: "kolkata",
  madras: "chennai",
  ananthapur: "anantapur",
  ananthapuramu: "anantapur",
  anantapuramu: "anantapur",
  ahmednagar: "ahmadnagar",
  ahilyanagar: "ahmadnagar",
  bandipura: "bandipora",
  bandipore: "bandipora",
  karsiyang: "kurseong",
  mandlgarh: "mandalgarh",
  masaliya: "masalia",
  seraikela: "saraikela",
  daltonganj: "medininagar",
  allahabad: "prayagraj",
  faizabad: "ayodhya",
  gurgaon: "gurugram",
  mysore: "mysuru",
  mangalore: "mangaluru",
  belgaum: "belagavi",
  gulbarga: "kalaburagi",
  bellary: "ballari",
  bijapur: "vijayapura",
  shimoga: "shivamogga",
  trivandrum: "thiruvananthapuram",
  cochin: "kochi",
  baroda: "vadodara",
  poona: "pune",
  banaras: "varanasi",
  benares: "varanasi",
  jh: "jharkhand",
  rj: "rajasthan",
  mp: "madhya pradesh",
  up: "uttar pradesh",
  ap: "andhra pradesh",
  wb: "west bengal",
  mh: "maharashtra",
  gj: "gujarat",
  tn: "tamil nadu",
  ka: "karnataka",
  kl: "kerala",
  cg: "chhattisgarh",
  od: "odisha",
  br: "bihar",
  hp: "himachal pradesh",
  uk: "uttarakhand",
  pb: "punjab",
  hr: "haryana",
  as: "assam",
  ts: "telangana",
};

export function normalizeIndianSearchText(text: string): string {
  if (typeof text !== "string" || !text) return "";
  const clean = transliterateIndic(text.normalize("NFKC"))
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim();
  if (!clean) return "";
  const tokens = clean.split(/\s+/).filter(Boolean);
  const joined = tokens.join(" ");
  if (INDIAN_TOPONYM_ALIASES[joined]) return INDIAN_TOPONYM_ALIASES[joined];
  return tokens.map((tok) => INDIAN_TOPONYM_ALIASES[tok] ?? tok).join(" ");
}

export function phoneticSkeleton(text: string): string {
  const norm = normalizeIndianSearchText(text);
  if (!norm) return "";
  return norm
    .split(/\s+/)
    .map((raw) => {
      let w = raw
        .replace(/ph/g, "f")
        .replace(/sh/g, "s")
        .replace(/kh/g, "k")
        .replace(/gh/g, "g")
        .replace(/bh/g, "b")
        .replace(/dh/g, "d")
        .replace(/th/g, "t")
        .replace(/chh/g, "c")
        .replace(/ch/g, "c")
        .replace(/zh/g, "j")
        .replace(/w/g, "v")
        .replace(/z/g, "j")
        .replace(/q/g, "k")
        .replace(/([a-z])\1+/g, "$1")
        .replace(/ee/g, "i")
        .replace(/oo/g, "u")
        .replace(/ou/g, "u")
        .replace(/au/g, "o")
        .replace(/iya/g, "ia")
        .replace(/ya/g, "ia");
      if (w.length > 4 && w.endsWith("a")) w = w.slice(0, -1);
      if (w.length >= 4) {
        w = w.replace(/(?<=[bcdfghjklmnpqrstvwxyz])a(?=[bcdfghjklmnpqrstvwxyz])/g, "");
      }
      return w;
    })
    .join(" ");
}

function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > Math.max(la, lb) * 0.65) return 0;
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i += 1) {
    const curr = new Array<number>(lb + 1);
    curr[0] = i;
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return Math.max(0, 1 - prev[lb] / Math.max(la, lb));
}

function extractNumericOrdinals(text: string): string[] {
  return normalizeIndicDigits(text).match(/\b\d+\b/g) ?? [];
}

/**
 * 9-script Indic-phonetic, ordinal-protected fuzzy text scorer in `[0, 1]`.
 * Matches e.g. `पिंडवाड़ा` -> `Pindwara`, `అనంతపురం` -> `Ananthapur`, `दुमका` -> `Dumka`.
 */
export function scoreIndicFuzzy(query: string, candidate: string): number {
  if (!query || !candidate) return 0;
  const rawQ = query.normalize("NFKC").trim().toLowerCase();
  const rawC = candidate.normalize("NFKC").trim().toLowerCase();
  if (!rawQ || !rawC) return 0;
  if (rawQ === rawC) return 1;

  // Ordinal protection: "Ward 1" never fuzzy-matches "Ward 2"
  const qNums = extractNumericOrdinals(rawQ);
  const cNums = extractNumericOrdinals(rawC);
  if (qNums.length > 0 && cNums.length > 0) {
    const qs = new Set(qNums);
    const cs = new Set(cNums);
    if (qs.size !== cs.size || [...qs].some((n) => !cs.has(n))) return 0;
  }

  const baseUnicode = scoreFuzzyText(rawQ, rawC);
  const nq = normalizeIndianSearchText(rawQ);
  const nc = normalizeIndianSearchText(rawC);
  if (!nq || !nc) return baseUnicode;
  if (nq === nc) return 1;
  if (nc.startsWith(nq)) return Math.max(baseUnicode, 0.95);
  if (nc.includes(nq)) return Math.max(baseUnicode, 0.88);

  const pq = phoneticSkeleton(nq);
  const pc = phoneticSkeleton(nc);
  let phoneticScore = 0;
  if (pq && pc) {
    if (pq === pc) phoneticScore = 0.96;
    else if (pc.startsWith(pq)) phoneticScore = 0.91;
    else if (pc.includes(pq)) phoneticScore = 0.84;
    else {
      const qToks = pq.split(/\s+/).filter(Boolean);
      const cToks = pc.split(/\s+/).filter(Boolean);
      let acc = 0;
      for (const qt of qToks) {
        let best = 0;
        for (const ct of cToks) {
          if (ct === qt) {
            best = 1;
            break;
          }
          if (ct.startsWith(qt)) best = Math.max(best, 0.9);
          else if (ct.includes(qt)) best = Math.max(best, 0.8);
          else best = Math.max(best, levenshteinRatio(qt, ct) * 0.86);
        }
        acc += best;
      }
      phoneticScore = qToks.length > 0 ? acc / qToks.length : 0;
    }
  }
  return Math.max(baseUnicode, phoneticScore);
}

/**
 * Enrich every feature in a GeoJSON FeatureCollection with computed `olc`,
 * `digipin`, and `cs_handle` properties without mutating the caller's features.
 */
export function enrichFeatureCollectionWithLocationCodes(
  layerName: string,
  features: readonly GeoJsonFeature[],
): { fc: GeoJsonFeatureCollection; enrichedCount: number } {
  let enrichedCount = 0;
  const nextFeatures: GeoJsonFeature[] = features.map((feature) => {
    const geomInfo = geometryBoundsAndCenter(feature.geometry);
    if (!geomInfo) return feature;
    const [lon, lat] = geomInfo.center;
    const props = feature.properties && typeof feature.properties === "object" ? feature.properties : {};
    const entityType = inferEntityTypeFromLayer(layerName, props);
    const rawId = props.mws_uid ?? props.uid ?? props.id ?? feature.id;
    const codes = buildCoreStackHandle(entityType, lat, lon, rawId as string | number | undefined);
    enrichedCount += 1;
    return {
      ...feature,
      properties: {
        ...props,
        olc: codes.olc,
        ...(codes.digipin ? { digipin: codes.digipin } : {}),
        cs_handle: codes.csHandle,
      },
    };
  });
  return {
    fc: { type: "FeatureCollection", features: nextFeatures },
    enrichedCount,
  };
}
