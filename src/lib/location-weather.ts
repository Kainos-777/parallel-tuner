export type Locale = "ko" | "en";

export interface WeatherContext {
  placeNameKo: string;
  placeNameEn: string;
  lat: number;
  lon: number;
  temperatureC: number;
  weatherCode: number;
  weatherLabelKo: string;
  weatherLabelEn: string;
  windSpeedKmh: number;
  isDay: boolean;
  source: "gps" | "preset" | "custom";
  fetchedAt: string;
}

export interface CityPreset {
  id: string;
  nameKo: string;
  nameEn: string;
  shortKo: string;
  shortEn: string;
  lat: number;
  lon: number;
}

export const CITY_PRESETS: CityPreset[] = [
  {
    id: "seoul-gangnam",
    nameKo: "서울 강남구",
    nameEn: "Gangnam, Seoul",
    shortKo: "강남구",
    shortEn: "Gangnam",
    lat: 37.5172,
    lon: 127.0473,
  },
  {
    id: "seoul-hangang",
    nameKo: "서울 한강",
    nameEn: "Han River, Seoul",
    shortKo: "한강",
    shortEn: "Han River",
    lat: 37.5283,
    lon: 126.9326,
  },
  {
    id: "busan-haeundae",
    nameKo: "부산 해운대구",
    nameEn: "Haeundae, Busan",
    shortKo: "해운대구",
    shortEn: "Haeundae",
    lat: 35.1631,
    lon: 129.1636,
  },
  {
    id: "jeju-aewol",
    nameKo: "제주 애월읍",
    nameEn: "Aewol, Jeju",
    shortKo: "제주 애월",
    shortEn: "Aewol",
    lat: 33.4628,
    lon: 126.3292,
  },
  {
    id: "tokyo-shibuya",
    nameKo: "도쿄 시부야",
    nameEn: "Shibuya, Tokyo",
    shortKo: "시부야",
    shortEn: "Shibuya",
    lat: 35.6595,
    lon: 139.7004,
  },
  {
    id: "ny-manhattan",
    nameKo: "뉴욕 맨해튼",
    nameEn: "Manhattan, New York",
    shortKo: "맨해튼",
    shortEn: "Manhattan",
    lat: 40.758,
    lon: -73.9855,
  },
];

export function decodeWmoWeather(code: number): { ko: string; en: string } {
  if (code === 0) return { ko: "맑음", en: "Clear sky" };
  if (code === 1) return { ko: "대체로 맑음", en: "Mainly clear" };
  if (code === 2) return { ko: "구름 조금", en: "Partly cloudy" };
  if (code === 3) return { ko: "흐림", en: "Overcast" };
  if (code === 45 || code === 48) return { ko: "짙은 안개", en: "Dense fog" };
  if (code >= 51 && code <= 55) return { ko: "이슬비", en: "Drizzle" };
  if (code === 56 || code === 57) return { ko: "어는 이슬비", en: "Freezing drizzle" };
  if (code >= 61 && code <= 65) return { ko: "비", en: "Rain" };
  if (code === 66 || code === 67) return { ko: "어는 비", en: "Freezing rain" };
  if (code >= 71 && code <= 77) return { ko: "눈", en: "Snowfall" };
  if (code >= 80 && code <= 82) return { ko: "소나기", en: "Rain showers" };
  if (code === 85 || code === 86) return { ko: "눈보라", en: "Snow showers" };
  if (code === 95) return { ko: "뇌우", en: "Thunderstorm" };
  if (code === 96 || code === 99) return { ko: "우박 뇌우", en: "Hail thunderstorm" };
  return { ko: "안개 낀 하늘", en: "Hazy sky" };
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lon: number
): Promise<{
  temperatureC: number;
  weatherCode: number;
  windSpeedKmh: number;
  isDay: boolean;
}> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(
    4
  )}&longitude=${lon.toFixed(
    4
  )}&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=auto`;

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Open-Meteo error: ${res.status}`);
  }
  const data = (await res.json()) as {
    current?: {
      temperature_2m?: number;
      weather_code?: number;
      wind_speed_10m?: number;
      is_day?: number;
    };
  };

  const current = data.current ?? {};
  return {
    temperatureC: Math.round((current.temperature_2m ?? 18) * 10) / 10,
    weatherCode: current.weather_code ?? 2,
    windSpeedKmh: Math.round((current.wind_speed_10m ?? 7) * 10) / 10,
    isDay: (current.is_day ?? 1) === 1,
  };
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  borough?: string;
  suburb?: string;
  city_district?: string;
  quarter?: string;
  neighbourhood?: string;
  county?: string;
  state?: string;
  country?: string;
}

function formatNominatimPlace(
  address: NominatimAddress | undefined,
  lang: Locale
): string {
  if (!address) return lang === "ko" ? "미확인 구역" : "Unknown Sector";

  const primary =
    address.city ||
    address.state ||
    address.town ||
    address.county ||
    address.country ||
    "";
  const district =
    address.borough ||
    address.city_district ||
    address.suburb ||
    address.quarter ||
    address.town ||
    address.village ||
    address.neighbourhood ||
    "";

  if (lang === "ko") {
    const cleanPrimary = primary
      .replace(/특별시|광역시|특별자치시|특별자치도/g, "")
      .trim();
    if (cleanPrimary && district && !cleanPrimary.includes(district)) {
      return `${cleanPrimary} ${district}`.trim();
    }
    return cleanPrimary || district || "미확인 구역";
  }

  if (district && primary && district !== primary) {
    return `${district}, ${primary}`;
  }
  return primary || district || "Unknown Sector";
}

export async function reverseGeocodeNominatim(
  lat: number,
  lon: number
): Promise<{ ko: string; en: string }> {
  const fetchLang = async (lang: Locale) => {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(
      5
    )}&lon=${lon.toFixed(5)}&zoom=14&accept-language=${lang}`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
    });
    if (!res.ok) throw new Error(`Nominatim ${lang} error: ${res.status}`);
    const data = (await res.json()) as { address?: NominatimAddress };
    return formatNominatimPlace(data.address, lang);
  };

  try {
    const [ko, en] = await Promise.all([fetchLang("ko"), fetchLang("en")]);
    return { ko, en };
  } catch {
    return {
      ko: `위도 ${lat.toFixed(2)}° 구역`,
      en: `Sector ${lat.toFixed(2)}°N`,
    };
  }
}

export async function buildWeatherContextFromPreset(
  preset: CityPreset
): Promise<WeatherContext> {
  try {
    const weather = await fetchOpenMeteoWeather(preset.lat, preset.lon);
    const label = decodeWmoWeather(weather.weatherCode);
    return {
      placeNameKo: preset.nameKo,
      placeNameEn: preset.nameEn,
      lat: preset.lat,
      lon: preset.lon,
      temperatureC: weather.temperatureC,
      weatherCode: weather.weatherCode,
      weatherLabelKo: label.ko,
      weatherLabelEn: label.en,
      windSpeedKmh: weather.windSpeedKmh,
      isDay: weather.isDay,
      source: "preset",
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return {
      placeNameKo: preset.nameKo,
      placeNameEn: preset.nameEn,
      lat: preset.lat,
      lon: preset.lon,
      temperatureC: 19.4,
      weatherCode: 2,
      weatherLabelKo: "구름 조금",
      weatherLabelEn: "Partly cloudy",
      windSpeedKmh: 9.2,
      isDay: new Date().getHours() >= 6 && new Date().getHours() < 19,
      source: "preset",
      fetchedAt: new Date().toISOString(),
    };
  }
}

export async function buildWeatherContextFromGps(): Promise<WeatherContext> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    throw new Error("Geolocation unavailable");
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 120000,
    });
  });

  const { latitude: lat, longitude: lon } = position.coords;

  const [place, weather] = await Promise.all([
    reverseGeocodeNominatim(lat, lon),
    fetchOpenMeteoWeather(lat, lon).catch(() => ({
      temperatureC: 18.5,
      weatherCode: 1,
      windSpeedKmh: 8.4,
      isDay: new Date().getHours() >= 6 && new Date().getHours() < 19,
    })),
  ]);

  const label = decodeWmoWeather(weather.weatherCode);

  return {
    placeNameKo: place.ko,
    placeNameEn: place.en,
    lat,
    lon,
    temperatureC: weather.temperatureC,
    weatherCode: weather.weatherCode,
    weatherLabelKo: label.ko,
    weatherLabelEn: label.en,
    windSpeedKmh: weather.windSpeedKmh,
    isDay: weather.isDay,
    source: "gps",
    fetchedAt: new Date().toISOString(),
  };
}

export function buildCustomPlaceContext(
  customName: string,
  base: WeatherContext
): WeatherContext {
  const cleaned = customName.trim();
  if (!cleaned) return base;
  return {
    ...base,
    placeNameKo: cleaned,
    placeNameEn: cleaned,
    source: "custom",
    fetchedAt: new Date().toISOString(),
  };
}

export function formatCurrentClock(locale: Locale, date = new Date()): string {
  const h = date.getHours();
  const m = date.getMinutes();
  const mm = m.toString().padStart(2, "0");
  if (locale === "ko") {
    const period = h < 6 ? "새벽" : h < 12 ? "오전" : h < 18 ? "오후" : "밤";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${period} ${h12}시 ${mm}분`;
  }
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${period}`;
}
