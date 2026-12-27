import type { LatLng } from "@/lib/distance";

/** Drapeau « SRID présent » de l'en-tête EWKB. */
const EWKB_SRID = 0x20000000;
const WKB_POINT = 1;
/** Ordre d'octets (1) + type (4) + SRID (4) + x (8) + y (8), en hexadécimal. */
const LONGUEUR_MAX_HEX = 50;

function depuisEwkbHex(hex: string): LatLng | null {
  if (hex.length > LONGUEUR_MAX_HEX || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const octets = new Uint8Array(hex.length / 2);
  for (let i = 0; i < octets.length; i++) octets[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  if (octets.length < 21) return null;
  const vue = new DataView(octets.buffer);
  const petitBoutiste = octets[0] === 1;
  const type = vue.getUint32(1, petitBoutiste);
  const debut = type & EWKB_SRID ? 9 : 5;
  if ((type & 0xff) !== WKB_POINT || octets.length !== debut + 16) return null;
  return {
    lng: vue.getFloat64(debut, petitBoutiste),
    lat: vue.getFloat64(debut + 8, petitBoutiste),
  };
}

/**
 * Lit une colonne PostGIS `geography(Point)` rendue par PostgREST. En JSON,
 * PostgREST rend l'EWKB hexadécimal (« 0101000020E6100000… ») ; le GeoJSON
 * `{ type: "Point", coordinates: [lng, lat] }` n'arrive que pour une colonne
 * `geometry` ou une valeur déjà convertie. Les deux formes sont acceptées ;
 * tout le reste (y compris des coordonnées hors bornes) rend null.
 */
export function lirePoint(brut: unknown): LatLng | null {
  let point: LatLng | null = null;
  if (typeof brut === "string") {
    point = depuisEwkbHex(brut);
  } else if (brut && typeof brut === "object") {
    const obj = brut as Record<string, unknown>;
    if (obj.type === "Point" && Array.isArray(obj.coordinates)) {
      const [lng, lat] = obj.coordinates as unknown[];
      if (typeof lat === "number" && typeof lng === "number") point = { lat, lng };
    }
  }
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  if (Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return null;
  return point;
}
