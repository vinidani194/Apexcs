import {
  ARENA_MODULES_CATALOG,
  ArenaModuleKey,
  CityEconomyState,
  ClubArenaState,
  CompanyEntity,
  CompanyPresidentStyle,
  Match,
  Team,
  WorldArenaListing,
  getArenaSeatCapacity,
} from '../types/game.ts';
import { GLOBAL_CITIES, CITIES_BY_ID } from '../lib/cities.ts';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

// ===================== 1. ARENAS & ESTÁDIOS (2.000 ATÉ 205.000+ LUGARES) =====================

const INITIAL_ARENA_TEMPLATES: {
  name: string;
  cityId: string;
  seatingLevel: number;
  stageLevel: number;
  vipLevel: number;
}[] = [
  { name: 'Coliseu Paulistano Esports', cityId: 'sao_paulo', seatingLevel: 9, stageLevel: 5, vipLevel: 5 },
  { name: 'Maracanãzinho Cyber Arena', cityId: 'rio_de_janeiro', seatingLevel: 8, stageLevel: 4, vipLevel: 4 },
  { name: 'Estádio Obelisco LAN', cityId: 'buenos_aires', seatingLevel: 6, stageLevel: 3, vipLevel: 3 },
  { name: 'Manhattan Madison Esports Dome', cityId: 'new_york', seatingLevel: 10, stageLevel: 6, vipLevel: 6 },
  { name: 'Pacific Coliseum LA', cityId: 'los_angeles', seatingLevel: 9, stageLevel: 5, vipLevel: 6 },
  { name: 'Texas Mega-Arena Dallas', cityId: 'dallas', seatingLevel: 8, stageLevel: 5, vipLevel: 4 },
  { name: 'Copenhagen Royal LAN Arena', cityId: 'copenhagen', seatingLevel: 9, stageLevel: 6, vipLevel: 5 },
  { name: 'Katowice Spodek Colossus', cityId: 'katowice', seatingLevel: 10, stageLevel: 7, vipLevel: 5 },
  { name: 'Cologne Cathedral Esports Dome', cityId: 'cologne', seatingLevel: 10, stageLevel: 7, vipLevel: 6 },
  { name: 'Stockholm Globe Cyber Bowl', cityId: 'stockholm', seatingLevel: 7, stageLevel: 4, vipLevel: 4 },
  { name: 'Paris Grand Palais Esports', cityId: 'paris', seatingLevel: 8, stageLevel: 5, vipLevel: 5 },
  { name: 'London Wembley Cyber Stadium', cityId: 'london', seatingLevel: 9, stageLevel: 5, vipLevel: 6 },
  { name: 'Seoul Olympic Mega-Dome', cityId: 'seoul', seatingLevel: 11, stageLevel: 7, vipLevel: 7 },
  { name: 'Shanghai Pudong Esports Colosseum', cityId: 'shanghai', seatingLevel: 11, stageLevel: 7, vipLevel: 6 },
  { name: 'Tokyo Shibuya Super Arena', cityId: 'tokyo', seatingLevel: 9, stageLevel: 6, vipLevel: 6 },
  { name: 'Sydney Harbour LAN Bowl', cityId: 'sydney', seatingLevel: 6, stageLevel: 3, vipLevel: 3 },
  { name: 'Dubai Oasis Mega-Stadium', cityId: 'dubai', seatingLevel: 10, stageLevel: 6, vipLevel: 7 },
  { name: 'Lisboa Tejo Esports Arena', cityId: 'lisbon', seatingLevel: 5, stageLevel: 3, vipLevel: 3 },
];

export function createInitialArenaListings(): WorldArenaListing[] {
  return INITIAL_ARENA_TEMPLATES.map((tpl, idx) => {
    const cityExists = CITIES_BY_ID[tpl.cityId] ? tpl.cityId : GLOBAL_CITIES[idx % GLOBAL_CITIES.length].id;
    const capacity = getArenaSeatCapacity(tpl.seatingLevel);
    const buyPrice = Math.round(capacity * 34 + tpl.stageLevel * 180_000 + tpl.vipLevel * 160_000);
    const rentPerSeason = Math.round(buyPrice * 0.065);
    return {
      id: `arena_list_${idx + 1}`,
      name: tpl.name,
      cityId: cityExists,
      seatingLevel: tpl.seatingLevel,
      capacity,
      stageLevel: tpl.stageLevel,
      vipLevel: tpl.vipLevel,
      rentPerSeason,
      buyPrice,
      ownerTeamId: null,
      renterTeamIds: [],
    };
  });
}

export function getArenaModuleUpgradeCost(key: ArenaModuleKey, currentLevel: number): number {
  const spec = ARENA_MODULES_CATALOG.find((m) => m.key === key);
  if (!spec) return 150_000;
  return Math.round(spec.baseCost * Math.pow(spec.costMultiplier, Math.max(0, currentLevel)));
}

export function getArenaBuildFromScratchCost(initialSeatingLevel: number): number {
  const lvl = clamp(Math.floor(initialSeatingLevel), 1, 5);
  return Math.round(280_000 * Math.pow(1.75, lvl - 1));
}

export function computeArenaWeeklyUpkeep(arena: ClubArenaState): number {
  const capFactor = Math.round(arena.capacity * 0.55);
  const modFactor =
    (arena.stageLevel + arena.vipLevel + arena.merchMallLevel + arena.acousticsLevel) * 2_400;
  return Math.round((capFactor + modFactor) * (arena.mode === 'rented' ? 0.45 : 1.0));
}

export function createOwnedArenaFromScratch(params: {
  id: string;
  name: string;
  cityId: string;
  seatingLevel?: number;
  now: number;
}): ClubArenaState {
  const seatingLevel = clamp(Math.floor(params.seatingLevel ?? 1), 1, 15);
  const arena: ClubArenaState = {
    id: params.id,
    listingId: null,
    name: params.name.trim().slice(0, 48) || 'Arena Oficial',
    cityId: params.cityId,
    mode: 'owned',
    seatingLevel,
    stageLevel: 1,
    vipLevel: 1,
    merchMallLevel: 1,
    acousticsLevel: 1,
    capacity: getArenaSeatCapacity(seatingLevel),
    rentPerSeason: 0,
    weeklyUpkeep: 0,
    namingSponsorName: null,
    namingSponsorCompanyId: null,
    namingPayoutPerSeason: 0,
    openForRental: true,
    hostedEventsCount: 0,
    totalTicketRevenue: 0,
    totalRentalIncome: 0,
    builtAt: params.now,
  };
  arena.weeklyUpkeep = computeArenaWeeklyUpkeep(arena);
  return arena;
}

export function createArenaFromListing(
  listing: WorldArenaListing,
  mode: 'rented' | 'owned',
  id: string,
  now: number
): ClubArenaState {
  const arena: ClubArenaState = {
    id,
    listingId: listing.id,
    name: listing.name,
    cityId: listing.cityId,
    mode,
    seatingLevel: listing.seatingLevel,
    stageLevel: listing.stageLevel,
    vipLevel: listing.vipLevel,
    merchMallLevel: Math.max(1, Math.floor(listing.vipLevel * 0.7)),
    acousticsLevel: Math.max(1, Math.floor(listing.stageLevel * 0.8)),
    capacity: getArenaSeatCapacity(listing.seatingLevel),
    rentPerSeason: mode === 'rented' ? listing.rentPerSeason : 0,
    weeklyUpkeep: 0,
    namingSponsorName: null,
    namingSponsorCompanyId: null,
    namingPayoutPerSeason: 0,
    openForRental: mode === 'owned',
    hostedEventsCount: 0,
    totalTicketRevenue: 0,
    totalRentalIncome: 0,
    builtAt: now,
  };
  arena.weeklyUpkeep = computeArenaWeeklyUpkeep(arena);
  return arena;
}

export function getArenaHomeMatchBonus(team: Team, match: Match): number {
  const arena = team.arena;
  if (!arena) return 0;
  // Acoustics & stage provide tangible home-crowd LAN energy (0.5% .. 4.8%)
  const acousticsBonus = arena.acousticsLevel * 0.32;
  const stageBonus = match.isLanStage || match.tournamentTier === 'Major' || match.tournamentTier === 'Masters'
    ? arena.stageLevel * 0.16
    : arena.stageLevel * 0.08;
  const scaleBonus = arena.capacity >= 100_000 ? 0.65 : arena.capacity >= 50_000 ? 0.35 : 0.15;
  const ownedMult = arena.mode === 'owned' ? 1.0 : 0.68;
  return Number(((acousticsBonus + stageBonus + scaleBonus) * ownedMult).toFixed(2));
}

export function settleArenaMatchdayRevenue(
  team: Team,
  match: Match,
  won: boolean,
  cityState: CityEconomyState | undefined
): { ticketRevenue: number; attendance: number; newFans: number } {
  const arena = team.arena;
  if (!arena) return { ticketRevenue: 0, attendance: 0, newFans: 0 };

  const tierMult =
    match.tournamentTier === 'Major'
      ? 2.8
      : match.tournamentTier === 'RMR'
      ? 2.0
      : match.tournamentTier === 'Masters'
      ? 1.9
      : match.tournamentTier === 'Regional'
      ? 1.65
      : match.isRivalry
      ? 1.45
      : 1.0;

  const fanbase = team.fanbase ?? 12_000;
  const hype = cityState?.hypeIndex ?? 70;
  const crisisPenalty =
    cityState?.economicStatus === 'crise'
      ? 0.72
      : cityState?.economicStatus === 'recessao'
      ? 0.86
      : cityState?.economicStatus === 'boom'
      ? 1.15
      : 1.0;

  // Occupancy scales with fanbase, tier, hype, and winning momentum
  const desiredAudience = Math.round(
    (fanbase * 0.42 + arena.capacity * 0.22) * tierMult * (0.7 + hype / 160) * crisisPenalty
  );
  const attendance = clamp(desiredAudience, Math.round(arena.capacity * 0.14), arena.capacity);
  const avgTicketPrice =
    (12 + arena.vipLevel * 3.2 + arena.stageLevel * 1.4) *
    (match.tournamentTier === 'Major' ? 1.6 : match.tournamentTier === 'Masters' ? 1.3 : 1.0);

  // Scale down raw stadium gross to balanced game economy per match
  const rawGross = attendance * avgTicketPrice * 0.085;
  const ownedShare = arena.mode === 'owned' ? 1.0 : 0.6;
  const merchMallBoost = 1 + arena.merchMallLevel * 0.07;
  const winBoost = won ? 1.18 : 0.92;
  const ticketRevenue = Math.max(
    1_500,
    Math.round(rawGross * ownedShare * merchMallBoost * winBoost)
  );

  arena.totalTicketRevenue = (arena.totalTicketRevenue ?? 0) + ticketRevenue;
  arena.hostedEventsCount = (arena.hostedEventsCount ?? 0) + 1;

  const newFans = Math.round((attendance / 120) * (won ? 1.4 : 0.55));
  return { ticketRevenue, attendance, newFans };
}

// ===================== 2. CRISES ECONÔMICAS EM CIDADES (MUNDO VIVO) =====================

const CRISIS_REASONS = [
  'Inflação energética e alta nos custos de data centers locais',
  'Recessão no setor de tecnologia e retração de patrocínios regionais',
  'Crise cambial encarecendo infraestrutura LAN e viagens da sede',
  'Queda no poder de compra local afetando bilheteria e eventos presenciais',
  'Aumento súbito de impostos municipais sobre arenas e hubs de esports',
];

export function ensureCityCrisisDefaults(city: CityEconomyState): CityEconomyState {
  if (!city.economicStatus) {
    city.economicStatus =
      city.economyIndex >= 86 ? 'boom' : city.economyIndex <= 48 ? 'recessao' : 'estavel';
  }
  if (typeof city.crisisSeverity !== 'number') city.crisisSeverity = 0;
  if (city.crisisReason === undefined) city.crisisReason = null;
  if (city.crisisStartedAt === undefined) city.crisisStartedAt = null;
  if (typeof city.reliefInvestedTotal !== 'number') city.reliefInvestedTotal = 0;
  if (!Array.isArray(city.supporters)) city.supporters = [];
  city.upkeepCostMultiplier = computeCityUpkeepMultiplier(city);
  return city;
}

export function computeCityUpkeepMultiplier(city: CityEconomyState): number {
  const sev = city.crisisSeverity ?? 0;
  if (city.economicStatus === 'crise') {
    return Number((1.16 + (sev / 100) * 0.16).toFixed(2)); // 1.16x .. 1.32x
  }
  if (city.economicStatus === 'recessao') {
    return Number((1.08 + (sev / 100) * 0.1).toFixed(2)); // 1.08x .. 1.18x
  }
  if (city.economicStatus === 'boom') {
    return 0.94;
  }
  return 1.0;
}

export function getTeamCityCrisisUpkeepMultiplier(
  team: Team,
  citiesMap: Record<string, CityEconomyState>
): { multiplier: number; affectedCityNames: string[] } {
  const cityIds = new Set<string>();
  if (team.hqCityId) cityIds.add(team.hqCityId);
  for (const off of team.offices ?? []) {
    if (off.cityId) cityIds.add(off.cityId);
  }
  if (team.arena?.cityId) cityIds.add(team.arena.cityId);

  let worstMult = 1.0;
  const affectedCityNames: string[] = [];
  for (const cid of cityIds) {
    const st = citiesMap[cid];
    if (!st) continue;
    const m = computeCityUpkeepMultiplier(st);
    if (m > 1.01) {
      affectedCityNames.push(CITIES_BY_ID[cid]?.name ?? cid);
    }
    if (m > worstMult) worstMult = m;
  }
  return { multiplier: worstMult, affectedCityNames };
}

export function triggerCityCrisis(
  city: CityEconomyState,
  severity: number,
  reason: string | undefined,
  now: number
): CityEconomyState {
  ensureCityCrisisDefaults(city);
  const sev = clamp(Math.round(severity), 25, 100);
  city.crisisSeverity = sev;
  city.economicStatus = sev >= 60 ? 'crise' : 'recessao';
  city.crisisReason =
    reason?.trim() || CRISIS_REASONS[Math.floor(Math.random() * CRISIS_REASONS.length)];
  city.crisisStartedAt = now;
  city.economyIndex = clamp(Math.round(city.economyIndex - sev * 0.28), 28, 95);
  city.hypeIndex = clamp(Math.round(city.hypeIndex - sev * 0.14), 25, 95);
  city.upkeepCostMultiplier = computeCityUpkeepMultiplier(city);
  city.lastUpdatedAt = now;
  return city;
}

export function resolveCityCrisis(
  city: CityEconomyState,
  now: number,
  targetStatus: 'estavel' | 'boom' = 'estavel'
): CityEconomyState {
  ensureCityCrisisDefaults(city);
  city.crisisSeverity = 0;
  city.crisisReason = null;
  city.crisisStartedAt = null;
  city.economicStatus = targetStatus;
  city.economyIndex = clamp(
    targetStatus === 'boom' ? Math.max(88, city.economyIndex + 18) : Math.max(66, city.economyIndex + 12),
    55,
    100
  );
  city.hypeIndex = clamp(city.hypeIndex + 10, 45, 100);
  city.upkeepCostMultiplier = computeCityUpkeepMultiplier(city);
  city.lastUpdatedAt = now;
  return city;
}

export function applyCityReliefInvestment(
  city: CityEconomyState,
  entity: { id: string; name: string; type: 'team' | 'company' },
  amount: number,
  now: number
): {
  recovered: boolean;
  severityReduced: number;
  hypeGained: number;
  fanbaseBonus: number;
} {
  ensureCityCrisisDefaults(city);
  const severityReduced = clamp(Math.round(amount / 18_000), 4, 42);
  city.crisisSeverity = Math.max(0, (city.crisisSeverity ?? 0) - severityReduced);
  city.reliefInvestedTotal = (city.reliefInvestedTotal ?? 0) + amount;
  city.economyIndex = clamp(city.economyIndex + Math.round(severityReduced * 0.45), 30, 100);
  const hypeGained = clamp(Math.round(severityReduced * 0.35), 2, 14);
  city.hypeIndex = clamp(city.hypeIndex + hypeGained, 30, 100);

  city.supporters = city.supporters ?? [];
  const existing = city.supporters.find((s) => s.entityId === entity.id);
  if (existing) {
    existing.totalInvested += amount;
  } else {
    city.supporters.push({
      entityId: entity.id,
      entityName: entity.name,
      entityType: entity.type,
      totalInvested: amount,
    });
  }
  city.supporters.sort((a, b) => b.totalInvested - a.totalInvested);
  if (city.supporters.length > 12) city.supporters = city.supporters.slice(0, 12);

  let recovered = false;
  if ((city.crisisSeverity ?? 0) <= 5 && (city.economicStatus === 'crise' || city.economicStatus === 'recessao')) {
    resolveCityCrisis(city, now, 'boom');
    recovered = true;
  } else if ((city.crisisSeverity ?? 0) < 60 && city.economicStatus === 'crise') {
    city.economicStatus = 'recessao';
  }

  city.upkeepCostMultiplier = computeCityUpkeepMultiplier(city);
  city.lastUpdatedAt = now;

  const fanbaseBonus = Math.round((amount / 1_000) * (recovered ? 32 : 16));
  return { recovered, severityReduced, hypeGained, fanbaseBonus };
}

// ===================== 3. EMPRESAS / HOLDINGS AUTÔNOMAS =====================

const INITIAL_COMPANIES_SEED: {
  name: string;
  tag: string;
  sector: string;
  hqCityId: string;
  officeCityIds: string[];
  presidentName: string;
  presidentStyle: CompanyPresidentStyle;
  cash: number;
  level: number;
}[] = [
  {
    name: 'Valkyrie Semiconductor Corp',
    tag: 'VLKC',
    sector: 'Hardware & GPUs',
    hqCityId: 'seoul',
    officeCityIds: ['tokyo', 'shanghai', 'los_angeles', 'cologne'],
    presidentName: 'Min-Jae Kwon',
    presidentStyle: 'Agressivo',
    cash: 14_500_000,
    level: 4,
  },
  {
    name: 'Aura Energy Beverages',
    tag: 'AURA',
    sector: 'Energéticos & Lifestyle',
    hqCityId: 'sao_paulo',
    officeCityIds: ['rio_de_janeiro', 'buenos_aires', 'new_york', 'lisbon'],
    presidentName: 'Henrique Valadares',
    presidentStyle: 'Caçador de Hype',
    cash: 11_800_000,
    level: 3,
  },
  {
    name: 'Nordic Titan Arenas Group',
    tag: 'NTAG',
    sector: 'Estádios & Entretenimento',
    hqCityId: 'copenhagen',
    officeCityIds: ['stockholm', 'cologne', 'london', 'katowice'],
    presidentName: 'Anders Lindqvist',
    presidentStyle: 'Magnata de Arenas',
    cash: 18_200_000,
    level: 5,
  },
  {
    name: 'HyperCloud Networks',
    tag: 'HCLD',
    sector: 'Cloud & Servidores 128-Tick',
    hqCityId: 'new_york',
    officeCityIds: ['dallas', 'los_angeles', 'london', 'frankfurt'],
    presidentName: 'Claire Sterling',
    presidentStyle: 'Conservador',
    cash: 16_000_000,
    level: 4,
  },
  {
    name: 'Kitsune Esports Ventures',
    tag: 'KTSN',
    sector: 'Fundo de Base & Talentos',
    hqCityId: 'tokyo',
    officeCityIds: ['seoul', 'sydney', 'shanghai'],
    presidentName: 'Kenji Takahashi',
    presidentStyle: 'Formador de Base',
    cash: 9_600_000,
    level: 3,
  },
  {
    name: 'Oasis Sovereign Holdings',
    tag: 'OASH',
    sector: 'Investimentos Globais',
    hqCityId: 'dubai',
    officeCityIds: ['paris', 'london', 'sao_paulo', 'seoul'],
    presidentName: 'Tariq Al-Mansoor',
    presidentStyle: 'Magnata de Arenas',
    cash: 22_000_000,
    level: 6,
  },
];

export function createInitialCompanies(now: number): Record<string, CompanyEntity> {
  const map: Record<string, CompanyEntity> = {};
  INITIAL_COMPANIES_SEED.forEach((seed, idx) => {
    const validHq = CITIES_BY_ID[seed.hqCityId] ? seed.hqCityId : GLOBAL_CITIES[0].id;
    const validOffices = seed.officeCityIds
      .filter((cid) => Boolean(CITIES_BY_ID[cid]) && cid !== validHq)
      .slice(0, 4);
    const id = `comp_${idx + 1}`;
    map[id] = {
      id,
      name: seed.name,
      tag: seed.tag,
      sector: seed.sector,
      hqCityId: validHq,
      officeCityIds: validOffices,
      presidentName: seed.presidentName,
      presidentStyle: seed.presidentStyle,
      cash: seed.cash,
      level: seed.level,
      totalInvested: 0,
      totalReturns: 0,
      sponsoredTeamIds: [],
      arenaNamingTeamIds: [],
      reliefContributions: 0,
      investmentsLog: [],
      createdAt: now,
    };
  });
  return map;
}

export function getCompanyLevelUpgradeCost(currentLevel: number): number {
  return Math.round(650_000 * Math.pow(1.48, Math.max(0, currentLevel - 1)));
}

export function runAutonomousCompanyTick(params: {
  companies: Record<string, CompanyEntity>;
  teams: Record<string, Team>;
  cities: Record<string, CityEconomyState>;
  now: number;
  pushNews: (headline: string, body: string, teamIds: string[]) => void;
}): number {
  const { companies, teams, cities, now, pushNews } = params;
  const allCompanies = Object.values(companies);
  if (allCompanies.length === 0) return 0;

  let actionsCount = 0;
  const allTeams = Object.values(teams);

  // Pick up to 2 companies per autonomous tick to make president-led decisions
  const shuffled = [...allCompanies].sort(() => Math.random() - 0.5).slice(0, 2);

  for (const comp of shuffled) {
    // Passive corporate dividend income from offices + level
    const passiveRevenue = Math.round(
      (120_000 + comp.level * 48_000) * (1 + comp.officeCityIds.length * 0.22)
    );
    comp.cash += passiveRevenue;
    comp.totalReturns += passiveRevenue;

    const companyCities = new Set<string>([comp.hqCityId, ...comp.officeCityIds]);

    // 1. Self-upgrade company level if wealthy
    const upgradeCost = getCompanyLevelUpgradeCost(comp.level);
    if (comp.level < 15 && comp.cash >= upgradeCost * 2.4 && Math.random() < 0.35) {
      comp.cash -= upgradeCost;
      comp.level += 1;
      comp.totalInvested += upgradeCost;
      comp.investmentsLog.unshift({
        id: `inv_${now}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'capital_upgrade',
        targetLabel: `${comp.name} (Nv.${comp.level})`,
        amount: upgradeCost,
        note: `Presidente ${comp.presidentName} expandiu a estrutura global da empresa para Nível ${comp.level}.`,
        timestamp: now,
      });
      comp.investmentsLog = comp.investmentsLog.slice(0, 20);
      actionsCount++;
      continue;
    }

    // 2. Help a city in crisis/recession (especially HQ/office cities or Formador de Base)
    const crisisCities = Object.values(cities).filter(
      (c) =>
        (c.economicStatus === 'crise' || c.economicStatus === 'recessao') &&
        (companyCities.has(c.cityId) || comp.presidentStyle === 'Formador de Base')
    );
    if (crisisCities.length > 0 && comp.cash >= 600_000 && Math.random() < 0.45) {
      const targetCity = crisisCities[Math.floor(Math.random() * crisisCities.length)];
      const invest = Math.min(Math.round(comp.cash * 0.14), 450_000);
      comp.cash -= invest;
      comp.totalInvested += invest;
      comp.reliefContributions += invest;
      const res = applyCityReliefInvestment(
        targetCity,
        { id: comp.id, name: comp.name, type: 'company' },
        invest,
        now
      );
      const cityName = CITIES_BY_ID[targetCity.cityId]?.name ?? targetCity.cityId;
      comp.investmentsLog.unshift({
        id: `inv_${now}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'city_relief',
        targetLabel: cityName,
        amount: invest,
        note: res.recovered
          ? `Fomento corporativo tirou ${cityName} da crise econômica!`
          : `Injeção de fomento reduziu a crise em ${cityName} (-${res.severityReduced} pts).`,
        timestamp: now,
      });
      comp.investmentsLog = comp.investmentsLog.slice(0, 20);
      if (res.recovered) {
        pushNews(
          `RECUPERAÇÃO ECONÔMICA: ${comp.name} ajuda ${cityName} a sair da crise!`,
          `O presidente ${comp.presidentName} destinou $${invest.toLocaleString('pt-BR')} em fomento local, impulsionando o hype e os clubes sediados em ${cityName}.`,
          []
        );
      }
      actionsCount++;
      continue;
    }

    // 3. Arena Naming Rights deal (especially Magnata de Arenas or wealthy companies)
    if (
      comp.cash >= 900_000 &&
      (comp.presidentStyle === 'Magnata de Arenas' || Math.random() < 0.32)
    ) {
      const arenaCandidates = allTeams.filter(
        (t) =>
          t.arena &&
          t.arena.mode === 'owned' &&
          !t.arena.namingSponsorCompanyId &&
          (companyCities.has(t.arena.cityId) || t.vrsRank <= 30)
      );
      if (arenaCandidates.length > 0) {
        const chosen = arenaCandidates.sort((a, b) => (b.arena?.capacity ?? 0) - (a.arena?.capacity ?? 0))[0];
        const dealValue = Math.min(
          Math.round(comp.cash * 0.18),
          Math.max(250_000, Math.round((chosen.arena?.capacity ?? 10_000) * 14))
        );
        comp.cash -= dealValue;
        comp.totalInvested += dealValue;
        if (!comp.arenaNamingTeamIds.includes(chosen.id)) {
          comp.arenaNamingTeamIds.push(chosen.id);
        }
        chosen.cash += dealValue;
        if (chosen.arena) {
          chosen.arena.namingSponsorName = `${comp.name} Arena`;
          chosen.arena.namingSponsorCompanyId = comp.id;
          chosen.arena.namingPayoutPerSeason = Math.round(dealValue * 0.35);
        }
        comp.investmentsLog.unshift({
          id: `inv_${now}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'arena_naming',
          targetLabel: `[${chosen.tag}] ${chosen.arena?.name ?? chosen.name}`,
          amount: dealValue,
          note: `Acordo de Naming Rights da arena (${(chosen.arena?.capacity ?? 0).toLocaleString('pt-BR')} lugares).`,
          timestamp: now,
        });
        comp.investmentsLog = comp.investmentsLog.slice(0, 20);
        pushNews(
          `NAMING RIGHTS: ${comp.name} fecha com estádio da ${chosen.name} por $${dealValue.toLocaleString('pt-BR')}!`,
          `Sob comando do presidente ${comp.presidentName}, a empresa assumiu o nome comercial da arena de ${(chosen.arena?.capacity ?? 0).toLocaleString('pt-BR')} lugares.`,
          [chosen.id]
        );
        actionsCount++;
        continue;
      }
    }

    // 4. Direct Club Investment / Sponsorship based on President Style
    if (comp.cash >= 650_000) {
      let candidates = allTeams.filter((t) => {
        if (comp.presidentStyle === 'Agressivo') return t.vrsRank <= 20;
        if (comp.presidentStyle === 'Caçador de Hype') return (t.fanbase ?? 0) >= 25_000;
        if (comp.presidentStyle === 'Formador de Base') return t.division >= 3;
        if (comp.presidentStyle === 'Conservador') return t.division <= 2;
        return companyCities.has(t.hqCityId ?? '') || t.vrsRank <= 35;
      });
      if (candidates.length === 0) candidates = allTeams;
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      if (target) {
        const investPct =
          comp.presidentStyle === 'Agressivo'
            ? 0.16
            : comp.presidentStyle === 'Conservador'
            ? 0.08
            : 0.12;
        const amount = clamp(Math.round(comp.cash * investPct), 120_000, 1_800_000);
        comp.cash -= amount;
        comp.totalInvested += amount;
        if (!comp.sponsoredTeamIds.includes(target.id)) {
          comp.sponsoredTeamIds.push(target.id);
        }
        target.cash += amount;
        comp.investmentsLog.unshift({
          id: `inv_${now}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'sponsor_club',
          targetLabel: `[${target.tag}] ${target.name}`,
          amount,
          note: `Aporte direto aprovado por ${comp.presidentName} (${comp.presidentStyle}).`,
          timestamp: now,
        });
        comp.investmentsLog = comp.investmentsLog.slice(0, 20);
        pushNews(
          `APORTE CORPORATIVO: ${comp.name} investe $${amount.toLocaleString('pt-BR')} na ${target.name}!`,
          `O presidente ${comp.presidentName} (${comp.presidentStyle}) escolheu [${target.tag}] como parceira estratégica da temporada.`,
          [target.id]
        );
        actionsCount++;
      }
    }
  }

  return actionsCount;
}

// ===================== 4. GERADOR DE NOME ALEATÓRIO PARA CRIADOR DE JOGADORES =====================

const RANDOM_NICKS = [
  'k1ngz', 'vortex', 'kaze', 'draco', 'nyx', 'zyr0', 's1lver', 'kael', 'brutus', 'f1re',
  'maverick', 'l0tus', 'raze', 'zeroX', 'v1per', 'soren', 'krono', 't1tan', 'ghosty', 'fl4sh',
  'fenix', 'sable', 'nexo', 'b1tzz', 'valkyr', 'ryzen', 'h4wk', 'c0bra', 'dante', 'pulse',
  'z1on', 'arcan', 'yuriX', 'bolt', 'm0narch', 'r1ft', 'blade', 'sh4dow', 'kobra', 'v1ntage',
];

const FIRST_NAMES_BY_REGION: Record<string, string[]> = {
  BR: ['Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Bruno', 'Caio', 'Felipe', 'Thiago', 'Vinícius', 'Pedro'],
  EU: ['Mikkel', 'Lukas', 'Nikola', 'Aleksandr', 'Jakub', 'Mathieu', 'Soren', 'Emil', 'Martin', 'Viktor'],
  NA: ['Ethan', 'Jonathan', 'Tyler', 'Dylan', 'Owen', 'Mason', 'Connor', 'Noah', 'Caleb', 'Ryan'],
  APAC: ['Min-ho', 'Kenji', 'Wei', 'Jin', 'Haruto', 'Liam', 'Hao', 'Tae-yang', 'Ren', 'Sora'],
};

const LAST_NAMES_BY_REGION: Record<string, string[]> = {
  BR: ['Silva', 'Ferreira', 'Costa', 'Mendes', 'Almeida', 'Oliveira', 'Rocha', 'Ribeiro', 'Teixeira', 'Lima'],
  EU: ['Jensen', 'Kowalski', 'Novak', 'Lindholm', 'Petrov', 'Moreau', 'Weber', 'Hansen', 'Kovac', 'Berg'],
  NA: ['Miller', 'Brooks', 'Carter', 'Parker', 'Hayes', 'Turner', 'Bennett', 'Cooper', 'Reed', 'Foster'],
  APAC: ['Park', 'Sato', 'Chen', 'Kim', 'Tanaka', 'Wu', 'Choi', 'Takahashi', 'Zhang', 'Nguyen'],
};

export function generateRandomPlayerIdentity(nationality = 'BR'): {
  nickname: string;
  realName: string;
  nationality: string;
} {
  const nat = nationality.toUpperCase();
  const group =
    nat === 'BR' || nat === 'AR' || nat === 'CL' || nat === 'UY' || nat === 'PE' || nat === 'CO' || nat === 'MX'
      ? 'BR'
      : nat === 'US' || nat === 'CA'
      ? 'NA'
      : nat === 'KR' || nat === 'JP' || nat === 'CN' || nat === 'AU' || nat === 'MN'
      ? 'APAC'
      : 'EU';
  const baseNick = RANDOM_NICKS[Math.floor(Math.random() * RANDOM_NICKS.length)];
  const suffix = Math.random() < 0.35 ? String(Math.floor(Math.random() * 90) + 10) : '';
  const firsts = FIRST_NAMES_BY_REGION[group];
  const lasts = LAST_NAMES_BY_REGION[group];
  const first = firsts[Math.floor(Math.random() * firsts.length)];
  const last = lasts[Math.floor(Math.random() * lasts.length)];
  return {
    nickname: `${baseNick}${suffix}`,
    realName: `${first} ${last}`,
    nationality: nat,
  };
}
