import { RegionId, VrsMacroRegion } from './regions.ts';

export type CityTier = 'Metrópole Global' | 'Polo Consolidado' | 'Polo Emergente';

export interface CitySpec {
  id: string;
  name: string;
  countryCode: string;
  regionId: RegionId;
  macroRegion: VrsMacroRegion;
  tier: CityTier;
  baseEconomy: number; // 55..98
  costIndex: number; // 0.62..1.45 (operating cost multiplier)
  baseHype: number; // 50..88 (initial CS passion)
  youthTalentBonus: number; // 0..28 (% bonus to wonderkid odds)
  description: string;
}

export const GLOBAL_CITIES: CitySpec[] = [
  // SOUTH AMERICA
  {
    id: 'sao_paulo',
    name: 'São Paulo',
    countryCode: 'BR',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Consolidado',
    baseEconomy: 76,
    costIndex: 0.84,
    baseHype: 86,
    youthTalentBonus: 26,
    description: 'Coração do CS sul-americano: torcida explosiva, base fértil e custo competitivo.',
  },
  {
    id: 'rio_de_janeiro',
    name: 'Rio de Janeiro',
    countryCode: 'BR',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 70,
    costIndex: 0.78,
    baseHype: 84,
    youthTalentBonus: 24,
    description: 'Arena lendária, engajamento massivo em watch parties e revelação constante de talentos.',
  },
  {
    id: 'curitiba',
    name: 'Curitiba',
    countryCode: 'BR',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 68,
    costIndex: 0.72,
    baseHype: 74,
    youthTalentBonus: 22,
    description: 'Hub sulista de custo enxuto, excelente para projetos de longo prazo e academia forte.',
  },
  {
    id: 'buenos_aires',
    name: 'Buenos Aires',
    countryCode: 'AR',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 66,
    costIndex: 0.68,
    baseHype: 82,
    youthTalentBonus: 24,
    description: 'Paixão intensa por CS, custos reduzidos e público fiel que cresce rápido com títulos.',
  },
  {
    id: 'santiago',
    name: 'Santiago',
    countryCode: 'CL',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 72,
    costIndex: 0.76,
    baseHype: 70,
    youthTalentBonus: 18,
    description: 'Economia andina estável e mercado pouco saturado para monopolizar marcas locais.',
  },
  {
    id: 'bogota',
    name: 'Bogotá',
    countryCode: 'CO',
    regionId: 'SA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 64,
    costIndex: 0.65,
    baseHype: 68,
    youthTalentBonus: 18,
    description: 'Oceano azul no norte da América do Sul com baixíssima manutenção operacional.',
  },

  // NORTH AMERICA
  {
    id: 'new_york',
    name: 'Nova York',
    countryCode: 'US',
    regionId: 'NA',
    macroRegion: 'AMERICAS',
    tier: 'Metrópole Global',
    baseEconomy: 98,
    costIndex: 1.44,
    baseHype: 76,
    youthTalentBonus: 10,
    description: 'Maior centro comercial do planeta: patrocínios milionários, mas custo operacional elevadíssimo.',
  },
  {
    id: 'dallas',
    name: 'Dallas',
    countryCode: 'US',
    regionId: 'NA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Consolidado',
    baseEconomy: 90,
    costIndex: 1.18,
    baseHype: 80,
    youthTalentBonus: 14,
    description: 'Capital do CS norte-americano, equilíbrio sólido entre grandes marcas e custo controlado.',
  },
  {
    id: 'los_angeles',
    name: 'Los Angeles',
    countryCode: 'US',
    regionId: 'NA',
    macroRegion: 'AMERICAS',
    tier: 'Metrópole Global',
    baseEconomy: 94,
    costIndex: 1.35,
    baseHype: 78,
    youthTalentBonus: 12,
    description: 'Meca da mídia e entretenimento: forte venda de camisas e agências comerciais.',
  },
  {
    id: 'toronto',
    name: 'Toronto',
    countryCode: 'CA',
    regionId: 'NA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Consolidado',
    baseEconomy: 86,
    costIndex: 1.14,
    baseHype: 72,
    youthTalentBonus: 14,
    description: 'Mercado canadense maduro e aberto para marcas de tecnologia e hardware.',
  },
  {
    id: 'mexico_city',
    name: 'Cidade do México',
    countryCode: 'MX',
    regionId: 'NA',
    macroRegion: 'AMERICAS',
    tier: 'Polo Emergente',
    baseEconomy: 71,
    costIndex: 0.74,
    baseHype: 76,
    youthTalentBonus: 18,
    description: 'Gigante demográfico com ótimo potencial de torcida e watch parties lotadas.',
  },

  // EUROPE
  {
    id: 'stockholm',
    name: 'Estocolmo',
    countryCode: 'SE',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 92,
    costIndex: 1.28,
    baseHype: 88,
    youthTalentBonus: 22,
    description: 'Berço histórico do Counter-Strike: alto poder de patrocínio e tradição competitiva.',
  },
  {
    id: 'copenhagen',
    name: 'Copenhague',
    countryCode: 'DK',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 91,
    costIndex: 1.26,
    baseHype: 86,
    youthTalentBonus: 22,
    description: 'Excelência tática dinamarquesa, mercado premium e público exigente.',
  },
  {
    id: 'berlin',
    name: 'Berlim',
    countryCode: 'DE',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 90,
    costIndex: 1.2,
    baseHype: 82,
    youthTalentBonus: 16,
    description: 'Hub central europeu para bootcamps internacionais, hardware e grandes patrocinadores.',
  },
  {
    id: 'london',
    name: 'Londres',
    countryCode: 'GB',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 95,
    costIndex: 1.38,
    baseHype: 75,
    youthTalentBonus: 12,
    description: 'Potência financeira global com contratos comerciais pesados e custos altos.',
  },
  {
    id: 'paris',
    name: 'Paris',
    countryCode: 'FR',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 91,
    costIndex: 1.28,
    baseHype: 82,
    youthTalentBonus: 16,
    description: 'Forte mercado de moda/camisas e arenas apaixonadas por títulos internacionais.',
  },
  {
    id: 'lisbon',
    name: 'Lisboa',
    countryCode: 'PT',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Polo Consolidado',
    baseEconomy: 79,
    costIndex: 0.88,
    baseHype: 78,
    youthTalentBonus: 18,
    description: 'Ponte natural entre Brasil e Europa com incentivos fiscais e boa qualidade de vida.',
  },
  {
    id: 'warsaw',
    name: 'Varsóvia',
    countryCode: 'PL',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Polo Emergente',
    baseEconomy: 76,
    costIndex: 0.78,
    baseHype: 85,
    youthTalentBonus: 25,
    description: 'Tradição polonesa absurda no CS: custo baixo, base fortíssima e torcida fanática.',
  },
  {
    id: 'belgrade',
    name: 'Belgrado',
    countryCode: 'RS',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Polo Emergente',
    baseEconomy: 68,
    costIndex: 0.66,
    baseHype: 84,
    youthTalentBonus: 28,
    description: 'Fábrica de estrelas dos Bálcãs e do Leste Europeu com operação super econômica.',
  },
  {
    id: 'istanbul',
    name: 'Istambul',
    countryCode: 'TR',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Polo Emergente',
    baseEconomy: 73,
    costIndex: 0.72,
    baseHype: 86,
    youthTalentBonus: 24,
    description: 'Uma das torcidas mais barulhentas do mundo, ideal para explodir fanbase e merch.',
  },
  {
    id: 'zurich',
    name: 'Zurique',
    countryCode: 'CH',
    regionId: 'EU',
    macroRegion: 'EUROPE',
    tier: 'Metrópole Global',
    baseEconomy: 97,
    costIndex: 1.45,
    baseHype: 66,
    youthTalentBonus: 8,
    description: 'Capital bancária europeia: contratos corporativos altíssimos e manutenção de elite.',
  },

  // APAC
  {
    id: 'seoul',
    name: 'Seul',
    countryCode: 'KR',
    regionId: 'APAC',
    macroRegion: 'APAC',
    tier: 'Metrópole Global',
    baseEconomy: 92,
    costIndex: 1.22,
    baseHype: 88,
    youthTalentBonus: 20,
    description: 'Capital mundial dos esports: infraestrutura impecável, marcas tech e público fiel.',
  },
  {
    id: 'tokyo',
    name: 'Tóquio',
    countryCode: 'JP',
    regionId: 'APAC',
    macroRegion: 'APAC',
    tier: 'Metrópole Global',
    baseEconomy: 93,
    costIndex: 1.3,
    baseHype: 74,
    youthTalentBonus: 14,
    description: 'Mercado de altíssimo ticket médio em camisas, periféricos e colecionáveis.',
  },
  {
    id: 'sydney',
    name: 'Sydney',
    countryCode: 'AU',
    regionId: 'APAC',
    macroRegion: 'APAC',
    tier: 'Polo Consolidado',
    baseEconomy: 87,
    costIndex: 1.15,
    baseHype: 82,
    youthTalentBonus: 18,
    description: 'Torcida australiana elétrica em LANs e mercado sólido na Oceania.',
  },
  {
    id: 'singapore',
    name: 'Singapura',
    countryCode: 'SG',
    regionId: 'APAC',
    macroRegion: 'APAC',
    tier: 'Metrópole Global',
    baseEconomy: 94,
    costIndex: 1.32,
    baseHype: 72,
    youthTalentBonus: 12,
    description: 'Hub financeiro do Sudeste Asiático perfeito para escritórios internacionais.',
  },
];

export const CITIES_BY_ID: Record<string, CitySpec> = Object.fromEntries(
  GLOBAL_CITIES.map((c) => [c.id, c])
);

export function getCityById(cityId?: string | null): CitySpec {
  if (cityId && CITIES_BY_ID[cityId]) return CITIES_BY_ID[cityId];
  return CITIES_BY_ID['sao_paulo'];
}

export function getCitiesByRegion(regionId: RegionId): CitySpec[] {
  const list = GLOBAL_CITIES.filter((c) => c.regionId === regionId);
  return list.length > 0 ? list : GLOBAL_CITIES;
}

export function getCitiesByMacroRegion(macro: VrsMacroRegion): CitySpec[] {
  return GLOBAL_CITIES.filter((c) => c.macroRegion === macro);
}

export function pickDefaultCityForCountry(countryCode?: string | null, seedIndex = 0): CitySpec {
  const code = (countryCode || '').toUpperCase();
  const exact = GLOBAL_CITIES.filter((c) => c.countryCode === code);
  if (exact.length > 0) {
    return exact[Math.abs(seedIndex) % exact.length];
  }
  // Map other countries to nearest regional hub
  const saCodes = new Set(['BR', 'AR', 'CL', 'UY', 'CO', 'PE']);
  const naCodes = new Set(['US', 'CA', 'MX']);
  const cisCodes = new Set(['RU', 'UA', 'KZ', 'BY', 'RS', 'BA', 'BG']);
  const apacCodes = new Set(['AU', 'NZ', 'CN', 'MN', 'KR', 'JP', 'ID', 'PH', 'SG', 'IN']);
  if (saCodes.has(code)) {
    const pool = GLOBAL_CITIES.filter((c) => c.regionId === 'SA');
    return pool[Math.abs(seedIndex) % pool.length];
  }
  if (naCodes.has(code)) {
    const pool = GLOBAL_CITIES.filter((c) => c.regionId === 'NA');
    return pool[Math.abs(seedIndex) % pool.length];
  }
  if (cisCodes.has(code)) {
    const pool = GLOBAL_CITIES.filter((c) => c.id === 'belgrade' || c.id === 'warsaw' || c.id === 'istanbul');
    return pool[Math.abs(seedIndex) % pool.length];
  }
  if (apacCodes.has(code)) {
    const pool = GLOBAL_CITIES.filter((c) => c.regionId === 'APAC');
    return pool[Math.abs(seedIndex) % pool.length];
  }
  const euPool = GLOBAL_CITIES.filter((c) => c.regionId === 'EU');
  return euPool[Math.abs(seedIndex) % euPool.length];
}
