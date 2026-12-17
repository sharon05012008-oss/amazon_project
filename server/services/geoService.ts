export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface GeocodedLocation {
  address: string;
  city: string;
  area: string;
  postalCode: string | null;
  latitude: number;
  longitude: number;
}

const KNOWN_LANDMARKS: Array<{
  name: string;
  area: string;
  city: string;
  postalCode: string;
  lat: number;
  lng: number;
}> = [
  { name: 'MG Road & Brigade Junction', area: 'Central Business District', city: 'Bengaluru', postalCode: '560001', lat: 12.9756, lng: 77.6066 },
  { name: 'Indiranagar 100 Feet Road', area: 'Indiranagar', city: 'Bengaluru', postalCode: '560038', lat: 12.9784, lng: 77.6408 },
  { name: 'Koramangala 80 Feet Road', area: 'Koramangala', city: 'Bengaluru', postalCode: '560034', lat: 12.9352, lng: 77.6245 },
  { name: 'Whitefield Main Road', area: 'Whitefield', city: 'Bengaluru', postalCode: '560066', lat: 12.9698, lng: 77.7500 },
  { name: 'Jayanagar 4th Block Complex', area: 'Jayanagar', city: 'Bengaluru', postalCode: '560011', lat: 12.9279, lng: 77.5838 },
  { name: 'HSR Layout Sector 2', area: 'HSR Layout', city: 'Bengaluru', postalCode: '560102', lat: 12.9121, lng: 77.6446 },
  { name: 'Connaught Place Outer Circle', area: 'Connaught Place', city: 'New Delhi', postalCode: '110001', lat: 28.6315, lng: 77.2167 },
  { name: 'Marine Drive Promenade', area: 'Nariman Point', city: 'Mumbai', postalCode: '400021', lat: 18.9432, lng: 72.8235 },
];

export async function reverseGeocode(lat: number, lng: number): Promise<GeocodedLocation> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FIXTRACE-CivicIntelligence/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string;
        address?: Record<string, string>;
      };
      const addr = data.address || {};
      const city = addr.city || addr.town || addr.village || addr.state_district || 'Metro City';
      const area =
        addr.suburb || addr.neighbourhood || addr.road || addr.quarter || addr.county || 'Urban Sector';
      const street = [addr.house_number, addr.road].filter(Boolean).join(' ');
      const shortAddress = street ? `${street}, ${area}, ${city}` : data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      return {
        address: shortAddress,
        city,
        area,
        postalCode: addr.postcode || null,
        latitude: lat,
        longitude: lng,
      };
    }
  } catch {
    // Graceful offline fallback below
  }

  // Fallback: match nearest known landmark if within 15km, else synthesize clean coordinate label
  let nearest = KNOWN_LANDMARKS[0];
  let bestDist = Infinity;
  for (const lm of KNOWN_LANDMARKS) {
    const d = haversineDistanceMeters(lat, lng, lm.lat, lm.lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = lm;
    }
  }

  if (bestDist < 15000) {
    return {
      address: `Near ${nearest.name}, ${nearest.area}`,
      city: nearest.city,
      area: nearest.area,
      postalCode: nearest.postalCode,
      latitude: lat,
      longitude: lng,
    };
  }

  return {
    address: `Civic Sector (${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E)`,
    city: 'Metro District',
    area: 'Municipal Zone',
    postalCode: null,
    latitude: lat,
    longitude: lng,
  };
}

export async function searchLocations(query: string): Promise<GeocodedLocation[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      trimmed
    )}&addressdetails=1&limit=6`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FIXTRACE-CivicIntelligence/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const items = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
        address?: Record<string, string>;
      }>;
      if (items.length > 0) {
        return items.map((item) => {
          const addr = item.address || {};
          return {
            address: item.display_name,
            city: addr.city || addr.town || addr.state_district || addr.state || 'Metro City',
            area: addr.suburb || addr.neighbourhood || addr.road || addr.county || 'Central',
            postalCode: addr.postcode || null,
            latitude: Number(item.lat),
            longitude: Number(item.lon),
          };
        });
      }
    }
  } catch {
    // Fallback to local landmark search
  }

  const lower = trimmed.toLowerCase();
  const matched = KNOWN_LANDMARKS.filter(
    (lm) =>
      lm.name.toLowerCase().includes(lower) ||
      lm.area.toLowerCase().includes(lower) ||
      lm.city.toLowerCase().includes(lower) ||
      lm.postalCode.includes(lower)
  );

  return (matched.length > 0 ? matched : KNOWN_LANDMARKS.slice(0, 4)).map((lm) => ({
    address: `${lm.name}, ${lm.area}, ${lm.city}`,
    city: lm.city,
    area: lm.area,
    postalCode: lm.postalCode,
    latitude: lm.lat,
    longitude: lm.lng,
  }));
}

export function detectSensitiveZone(address: string, description: string): string | null {
  const text = `${address} ${description}`.toLowerCase();
  if (/(hospital|clinic|medical|ambulance|emergency)/.test(text)) return 'Hospital / Emergency Corridor';
  if (/(school|college|university|campus|kindergarten|children)/.test(text)) return 'School / Educational Zone';
  if (/(metro|station|bus stand|junction|highway|arterial|bridge|flyover)/.test(text)) return 'High-Traffic Transit Arterial';
  if (/(market|commercial|plaza|mall|civic center)/.test(text)) return 'High-Density Pedestrian Hub';
  return null;
}
