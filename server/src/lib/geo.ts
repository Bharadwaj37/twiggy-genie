import type { City, SavedAddress } from "./types.js";

const EARTH_RADIUS_KM = 6371;

// Approximate average city delivery centers for fallback when user picks a city without switching address
export const CITY_CENTERS: Record<City, { lat: number; lng: number; area: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, area: "Indiranagar" },
  Mumbai: { lat: 19.076, lng: 72.8777, area: "Bandra West" },
  Delhi: { lat: 28.6139, lng: 77.209, area: "Connaught Place" },
  Hyderabad: { lat: 17.385, lng: 78.4867, area: "Banjara Hills" },
  Chennai: { lat: 13.0827, lng: 80.2707, area: "T. Nagar" },
  Pune: { lat: 18.5204, lng: 73.8567, area: "Koregaon Park" },
};

/** Indian state for each supported delivery city (used for interstate checks). */
export const CITY_STATES: Record<City, string> = {
  Bengaluru: "Karnataka",
  Mumbai: "Maharashtra",
  Delhi: "Delhi",
  Hyderabad: "Telangana",
  Chennai: "Tamil Nadu",
  Pune: "Maharashtra",
};

export function getStateForCity(city: City): string {
  return CITY_STATES[city] ?? city;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

/**
 * Estimates delivery travel time in minutes from restaurant coords to user coords.
 * Assumes ~24 km/h urban scooter speed + 3 min pickup/handoff buffer.
 */
export function estimateTravelMinutes(
  restLat: number,
  restLng: number,
  userLat: number,
  userLng: number
): { distance_km: number; travel_minutes: number } {
  const straightKm = haversineKm(restLat, restLng, userLat, userLng);
  // Apply modest road-winding factor of 1.25 for realistic city ETA
  const roadKm = Math.round(straightKm * 1.25 * 10) / 10;
  // Cap outlier distances inside demo city coordinates nicely
  const travelMinutes = Math.max(4, Math.min(35, Math.round((roadKm / 24) * 60 + 3)));
  return {
    distance_km: roadKm,
    travel_minutes: travelMinutes,
  };
}

export function computeEta(
  prepMinutes: number,
  restLat: number,
  restLng: number,
  address: SavedAddress
): { distance_km: number; travel_minutes: number; eta_minutes: number } {
  const { distance_km, travel_minutes } = estimateTravelMinutes(
    restLat,
    restLng,
    address.lat,
    address.lng
  );
  return {
    distance_km,
    travel_minutes,
    eta_minutes: prepMinutes + travel_minutes,
  };
}

/**
 * Interstate courier transit time (hours, not capped like local scooter ETAs).
 * Assumes a refrigerated long-haul truck averaging ~45 km/h plus handoff time.
 */
export function estimateInterstateTravelMinutes(distanceKm: number): number {
  return Math.max(90, Math.round((distanceKm / 45) * 60));
}
