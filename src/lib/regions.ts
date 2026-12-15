export type RegionId = 'SA' | 'EU' | 'NA' | 'APAC';
export type SupportedLang = 'pt' | 'en' | 'es' | 'tr';

export interface CountrySpec {
  code: string;
  regionId: RegionId;
  flag: string;
  names: Record<SupportedLang, string>;
}

export interface RegionSpec {
  id: RegionId;
  names: Record<SupportedLang, string>;
}

export const REGION_SPECS: RegionSpec[] = [
  {
    id: 'SA',
    names: {
      pt: 'América do Sul',
      en: 'South America',
      es: 'Sudamérica',
      tr: 'Güney Amerika',
    },
  },
  {
    id: 'EU',
    names: {
      pt: 'Europa',
      en: 'Europe',
      es: 'Europa',
      tr: 'Avrupa',
    },
  },
  {
    id: 'NA',
    names: {
      pt: 'América do Norte',
      en: 'North America',
      es: 'Norteamérica',
      tr: 'Kuzey Amerika',
    },
  },
  {
    id: 'APAC',
    names: {
      pt: 'Ásia / Oceania',
      en: 'Asia / Oceania',
      es: 'Asia / Oceanía',
      tr: 'Asya / Okyanusya',
    },
  },
];

export const COUNTRY_CATALOG: CountrySpec[] = [
  // América do Sul — Todos os 12 países
  { code: 'BR', regionId: 'SA', flag: '🇧🇷', names: { pt: 'Brasil', en: 'Brazil', es: 'Brasil', tr: 'Brezilya' } },
  { code: 'AR', regionId: 'SA', flag: '🇦🇷', names: { pt: 'Argentina', en: 'Argentina', es: 'Argentina', tr: 'Arjantin' } },
  { code: 'UY', regionId: 'SA', flag: '🇺🇾', names: { pt: 'Uruguai', en: 'Uruguay', es: 'Uruguay', tr: 'Uruguay' } },
  { code: 'CL', regionId: 'SA', flag: '🇨🇱', names: { pt: 'Chile', en: 'Chile', es: 'Chile', tr: 'Şili' } },
  { code: 'CO', regionId: 'SA', flag: '🇨🇴', names: { pt: 'Colômbia', en: 'Colombia', es: 'Colombia', tr: 'Kolombiya' } },
  { code: 'PE', regionId: 'SA', flag: '🇵🇪', names: { pt: 'Peru', en: 'Peru', es: 'Perú', tr: 'Peru' } },
  { code: 'PY', regionId: 'SA', flag: '🇵🇾', names: { pt: 'Paraguai', en: 'Paraguay', es: 'Paraguay', tr: 'Paraguay' } },
  { code: 'BO', regionId: 'SA', flag: '🇧🇴', names: { pt: 'Bolívia', en: 'Bolivia', es: 'Bolivia', tr: 'Bolivya' } },
  { code: 'EC', regionId: 'SA', flag: '🇪🇨', names: { pt: 'Equador', en: 'Ecuador', es: 'Ecuador', tr: 'Ekvador' } },
  { code: 'VE', regionId: 'SA', flag: '🇻🇪', names: { pt: 'Venezuela', en: 'Venezuela', es: 'Venezuela', tr: 'Venezuela' } },
  { code: 'GY', regionId: 'SA', flag: '🇬🇾', names: { pt: 'Guiana', en: 'Guyana', es: 'Guyana', tr: 'Guyana' } },
  { code: 'SR', regionId: 'SA', flag: '🇸🇷', names: { pt: 'Suriname', en: 'Suriname', es: 'Surinam', tr: 'Surinam' } },

  // Europa — Principais países
  { code: 'PT', regionId: 'EU', flag: '🇵🇹', names: { pt: 'Portugal', en: 'Portugal', es: 'Portugal', tr: 'Portekiz' } },
  { code: 'ES', regionId: 'EU', flag: '🇪🇸', names: { pt: 'Espanha', en: 'Spain', es: 'España', tr: 'İspanya' } },
  { code: 'FR', regionId: 'EU', flag: '🇫🇷', names: { pt: 'França', en: 'France', es: 'Francia', tr: 'Fransa' } },
  { code: 'DE', regionId: 'EU', flag: '🇩🇪', names: { pt: 'Alemanha', en: 'Germany', es: 'Alemania', tr: 'Almanya' } },
  { code: 'GB', regionId: 'EU', flag: '🇬🇧', names: { pt: 'Reino Unido', en: 'United Kingdom', es: 'Reino Unido', tr: 'Birleşik Krallık' } },
  { code: 'DK', regionId: 'EU', flag: '🇩🇰', names: { pt: 'Dinamarca', en: 'Denmark', es: 'Dinamarca', tr: 'Danimarka' } },
  { code: 'SE', regionId: 'EU', flag: '🇸🇪', names: { pt: 'Suécia', en: 'Sweden', es: 'Suecia', tr: 'İsveç' } },
  { code: 'FI', regionId: 'EU', flag: '🇫🇮', names: { pt: 'Finlândia', en: 'Finland', es: 'Finlandia', tr: 'Finlandiya' } },
  { code: 'NO', regionId: 'EU', flag: '🇳🇴', names: { pt: 'Noruega', en: 'Norway', es: 'Noruega', tr: 'Norveç' } },
  { code: 'PL', regionId: 'EU', flag: '🇵🇱', names: { pt: 'Polônia', en: 'Poland', es: 'Polonia', tr: 'Polonya' } },
  { code: 'UA', regionId: 'EU', flag: '🇺🇦', names: { pt: 'Ucrânia', en: 'Ukraine', es: 'Ucrania', tr: 'Ukrayna' } },
  { code: 'RU', regionId: 'EU', flag: '🇷🇺', names: { pt: 'Rússia', en: 'Russia', es: 'Rusia', tr: 'Rusya' } },
  { code: 'TR', regionId: 'EU', flag: '🇹🇷', names: { pt: 'Turquia', en: 'Turkey', es: 'Turquía', tr: 'Türkiye' } },
  { code: 'NL', regionId: 'EU', flag: '🇳🇱', names: { pt: 'Países Baixos', en: 'Netherlands', es: 'Países Bajos', tr: 'Hollanda' } },
  { code: 'IT', regionId: 'EU', flag: '🇮🇹', names: { pt: 'Itália', en: 'Italy', es: 'Italia', tr: 'İtalya' } },

  // América do Norte — Principais
  { code: 'US', regionId: 'NA', flag: '🇺🇸', names: { pt: 'Estados Unidos', en: 'United States', es: 'Estados Unidos', tr: 'Amerika Birleşik Devletleri' } },
  { code: 'CA', regionId: 'NA', flag: '🇨🇦', names: { pt: 'Canadá', en: 'Canada', es: 'Canadá', tr: 'Kanada' } },
  { code: 'MX', regionId: 'NA', flag: '🇲🇽', names: { pt: 'México', en: 'Mexico', es: 'México', tr: 'Meksika' } },

  // Ásia / Oceania — Principais
  { code: 'MN', regionId: 'APAC', flag: '🇲🇳', names: { pt: 'Mongólia', en: 'Mongolia', es: 'Mongolia', tr: 'Moğolistan' } },
  { code: 'CN', regionId: 'APAC', flag: '🇨🇳', names: { pt: 'China', en: 'China', es: 'China', tr: 'Çin' } },
  { code: 'JP', regionId: 'APAC', flag: '🇯🇵', names: { pt: 'Japão', en: 'Japan', es: 'Japón', tr: 'Japonya' } },
  { code: 'KR', regionId: 'APAC', flag: '🇰🇷', names: { pt: 'Coreia do Sul', en: 'South Korea', es: 'Corea del Sur', tr: 'Güney Kore' } },
  { code: 'KZ', regionId: 'APAC', flag: '🇰🇿', names: { pt: 'Cazaquistão', en: 'Kazakhstan', es: 'Kazajistán', tr: 'Kazakistan' } },
  { code: 'AU', regionId: 'APAC', flag: '🇦🇺', names: { pt: 'Austrália', en: 'Australia', es: 'Australia', tr: 'Avustralya' } },
  { code: 'NZ', regionId: 'APAC', flag: '🇳🇿', names: { pt: 'Nova Zelândia', en: 'New Zealand', es: 'Nueva Zelanda', tr: 'Yeni Zelanda' } },
];

const COUNTRY_BY_CODE = new Map<string, CountrySpec>(
  COUNTRY_CATALOG.map((c) => [c.code, c])
);

export function isValidCountryCode(code: unknown): code is string {
  return typeof code === 'string' && COUNTRY_BY_CODE.has(code.trim().toUpperCase());
}

export function normalizeCountryCode(code: unknown, fallback = 'BR'): string {
  if (typeof code === 'string') {
    const clean = code.trim().toUpperCase();
    if (COUNTRY_BY_CODE.has(clean)) return clean;
  }
  return fallback;
}

export function getCountrySpec(code: string): CountrySpec | undefined {
  return COUNTRY_BY_CODE.get(code.trim().toUpperCase());
}

export function getCountriesByRegion(regionId: RegionId): CountrySpec[] {
  return COUNTRY_CATALOG.filter((c) => c.regionId === regionId);
}

export function formatTeamRegionBadge(code: string): string {
  const spec = getCountrySpec(code);
  if (spec) return `${spec.flag} ${spec.code}`;
  return code;
}

export type VrsMacroRegion = 'AMERICAS' | 'EUROPE' | 'APAC';

export interface VrsMacroRegionSpec {
  id: VrsMacroRegion;
  directMajorSlots: number;
  rmrSlots: number;
  cupName: string;
  names: Record<SupportedLang, string>;
}

export const VRS_MACRO_REGIONS: VrsMacroRegionSpec[] = [
  {
    id: 'AMERICAS',
    directMajorSlots: 6,
    rmrSlots: 3,
    cupName: 'Copa das Américas',
    names: {
      pt: 'Américas',
      en: 'Americas',
      es: 'Américas',
      tr: 'Amerika',
    },
  },
  {
    id: 'EUROPE',
    directMajorSlots: 4,
    rmrSlots: 3,
    cupName: 'Euro Championship',
    names: {
      pt: 'Europa',
      en: 'Europe',
      es: 'Europa',
      tr: 'Avrupa',
    },
  },
  {
    id: 'APAC',
    directMajorSlots: 2,
    rmrSlots: 2,
    cupName: 'APAC Cup',
    names: {
      pt: 'Ásia / Oceania',
      en: 'Asia / Oceania',
      es: 'Asia / Oceanía',
      tr: 'Asya / Okyanusya',
    },
  },
];

export function getVrsMacroRegion(regionOrCountry: string): VrsMacroRegion {
  const clean = (regionOrCountry || '').trim().toUpperCase();
  const country = COUNTRY_BY_CODE.get(clean);
  if (country) {
    if (country.regionId === 'EU') return 'EUROPE';
    if (country.regionId === 'APAC') return 'APAC';
    return 'AMERICAS';
  }
  if (clean === 'EU' || clean === 'CIS' || clean === 'EUROPE') return 'EUROPE';
  if (clean === 'ASIA' || clean === 'APAC' || clean === 'OCE') return 'APAC';
  return 'AMERICAS';
}

export function getVrsMacroRegionSpec(id: VrsMacroRegion): VrsMacroRegionSpec {
  return VRS_MACRO_REGIONS.find((r) => r.id === id) ?? VRS_MACRO_REGIONS[0];
}

