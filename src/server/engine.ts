import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  VRS_MACRO_REGIONS,
  VrsMacroRegion,
  getVrsMacroRegion,
  normalizeCountryCode,
} from '../lib/regions.ts';
import {
  CITIES_BY_ID,
  GLOBAL_CITIES,
  getCityById,
  pickDefaultCityForCountry,
} from '../lib/cities.ts';
import {
  ACADEMY_SCOUT_BASE_COSTS,
  AdminActionLog,
  ArgentineStageState,
  ArgentineZoneRow,
  BracketSlot,
  BuyType,
  CLUB_STORE_CATALOG,
  CityEconomyState,
  ClubEquityInvestor,
  ClubLoan,
  DAILY_CHECKIN_REWARDS,
  DailyMissionItem,
  DailyMissionMetric,
  DirectMessage,
  ExpansionFundingSource,
  MAX_ROSTER_SIZE,
  NamingRightsDeal,
  PresidentProfile,
  STAFF_LEVEL_COSTS,
  SponsorSlot,
  TRAINING_BASE_COSTS,
  CSMap,
  CTFocus,
  ClubStoreItemId,
  DivisionCycleState,
  GEAR_CRATE_CATALOG,
  GearCrateSpec,
  GearInventoryItem,
  HQ_BUILDINGS_CATALOG,
  HQBuildingKey,
  HallOfFameEntry,
  JerseyPattern,
  KillfeedEvent,
  LiveVetoState,
  LiveVetoTurn,
  MajorDirectorState,
  MajorStickerCapsule,
  ManagerDilemma,
  Match,
  MatchMapState,
  NewsItem,
  NotificationCategory,
  OFFICIAL_MAPS,
  PERIPHERAL_CATALOG,
  PeripheralSpec,
  Player,
  PlayerAttributes,
  PlayerAuction,
  PlayerGear,
  PlayerMatchStat,
  PlayerRole,
  PreMatchStance,
  RoundEvent,
  SwissStanding,
  TRFocus,
  TacticalStyle,
  Team,
  TeamDailyActivityState,
  TeamHQ,
  TeamJersey,
  TeamNotification,
  TeamOffice,
  TeamSponsor,
  TeamStaff,
  TeamTournamentRecord,
  Tournament,
  TournamentFinancialReport,
  TournamentFinancialRescue,
  TournamentTier,
  TrainingFocus,
  VetoStep,
  BombsiteDuo,
  GlobalCircuitEvent,
  GrandSlamState,
  OfflineAutopilotSettings,
  SeasonAwardsEntry,
  TeamAmbassador,
  TeamAntiStrat,
  TournamentPostStudy,
  PlayerInquiryReport,
  TransferOffer,
  CoachProfile,
  CoachSpecialty,
  DailyWeaponMeta,
  FAN_STORE_CATALOG,
  FanStorePriceTier,
  FanStoreProductKey,
  HeadToHeadRecord,
  ManagerCareerProfile,
  ManagerJobOffer,
  ManagerStyleBonus,
  ARENA_MODULES_CATALOG,
  ArenaModuleKey,
  ClubArenaState,
  CompanyEntity,
  CompanyPresidentStyle,
  DAILY_WEAPON_META_CATALOG,
  GlobalCircuitEventId,
  PlayerPerkId,
  PlayerPersonality,
  WorldArenaListing,
  getArenaSeatCapacity,
} from '../types/game.ts';
import { realtimeHub } from './realtime.ts';
import {
  buildDailyWeaponMetaForDate,
  buildSalesRankingRows,
  canonicalH2HKey,
  createDefaultFanStore,
  createManagerCareerForTeam,
  generateCoachProfile,
  getBrtDateKeyAndNextMidnight,
  getCoachMatchBonus,
  getDailyWeaponMetaBonus,
  getFanStoreProductUpgradeCost,
  getManagerMatchBonus,
  grantManagerCareerXp,
  maybeGenerateJobOfferForHuman,
  settleFanStoreForMatch,
  updateHeadToHeadWithMatch,
} from './careerAndEconomy.ts';
import {
  AMBASSADOR_CATALOG,
  GLOBAL_EVENT_CATALOG,
  PERSONALITY_META,
  computeSeasonAwards,
  createPlayerAgent,
  evaluatePlayerInquiry,
  getAntiStratCost,
  getAntiStratEdgePct,
  getLoanTerms,
  getTeamActiveDuosBonusPct,
  pickNextGlobalEvent,
  updateTeamDuosAfterMatch,
} from './mechanics.ts';
import {
  applyCityReliefInvestment,
  computeArenaWeeklyUpkeep,
  createArenaFromListing,
  createInitialArenaListings,
  createInitialCompanies,
  createOwnedArenaFromScratch,
  ensureCityCrisisDefaults,
  generateRandomPlayerIdentity,
  getArenaBuildFromScratchCost,
  getArenaHomeMatchBonus,
  getArenaModuleUpgradeCost,
  getCompanyLevelUpgradeCost,
  getTeamCityCrisisUpkeepMultiplier,
  resolveCityCrisis,
  runAutonomousCompanyTick,
  settleArenaMatchdayRevenue,
  triggerCityCrisis,
} from './worldSystemsV10.ts';
import {
  INVESTOR_GROUPS,
  MAX_INTERNATIONAL_OFFICES,
  PAYROLL_LUXURY_THRESHOLD,
  assignPlayerPersonalityAndPerks,
  buildDynamicSponsorOffersForTeam,
  buildNamingRightsOffersForTeam,
  calculatePlayerMarketValue,
  calculatePlayerSalary,
  computeBuyoutClause,
  computeCityCompetitionFactor,
  computeTeamActiveSponsorEffects,
  computeTeamFinancialSnapshot,
  createDefaultFanbase,
  createDefaultJersey,
  createInitialCityStates,
  createPresidentProfile,
  generateManagerDilemma,
  getCityHqWeeklyUpkeep,
  getOfficeOpeningCost,
  getOfficeWeeklyUpkeep,
  getRelocationCost,
  pickCoachName,
} from './expansion.ts';
import {
  FIRST_NAMES,
  INJURY_TYPES,
  LAST_NAMES,
  NATIONALITIES,
  NICK_PREFIXES,
  ROLES,
  SPONSOR_CATALOG,
  TEAM_TEMPLATES,
} from './names.ts';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'world-state.json');

export const ROUND_DURATION_MS = 30000; // 30s real-time per CS round
export const SEASON_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days exact weekly season
const BRT_OFFSET_MS = -3 * 60 * 60 * 1000;

const WEAPONS_CT = ['M4A1-S', 'M4A4', 'AWP', 'USP-S', 'FAMAS', 'MP9', 'Desert Eagle', 'HE Grenade'];
const WEAPONS_TR = ['AK-47', 'AWP', 'Glock-18', 'Galil AR', 'MAC-10', 'Desert Eagle', 'Molotov'];

interface PersistentWorld {
  version: number;
  lastTickAt: number;
  lastMarketTickAt: number;
  lastScheduleCheckAt: number;
  lastDailyCupDateKey: Record<string, string>; // e.g. '22:Masters' -> '2026-12-12'
  circuitCycleNumber?: number;
  nextCircuitCycleAt?: number | null;
  divisionCycles?: Record<
    number,
    {
      cycleNumber: number;
      nextCycleAt: number | null;
      lastGroupAIds?: string[];
    }
  >;
  seasonNumber: number;
  seasonStartedAt: number;
  seasonEndsAt: number;
  majorDirector: MajorDirectorState;
  cities?: Record<string, CityEconomyState>;
  solidarityFundPool?: number;
  teams: Record<string, Team>;
  players: Record<string, Player>;
  tournaments: Record<string, Tournament>;
  matches: Record<string, Match>;
  auctions?: PlayerAuction[];
  news: NewsItem[];
  hallOfFame: HallOfFameEntry[];
  adminLogs?: AdminActionLog[];
  notificationsByTeam?: Record<string, TeamNotification[]>;
  directMessages?: DirectMessage[];
  dailyActivityByTeam?: Record<string, TeamDailyActivityState>;
  activeGlobalEvent?: GlobalCircuitEvent | null;
  grandSlam?: GrandSlamState;
  seasonAwardsHistory?: SeasonAwardsEntry[];
  transferOffers?: TransferOffer[];
  managers?: Record<string, ManagerCareerProfile>;
  managerJobOffers?: ManagerJobOffer[];
  coaches?: Record<string, CoachProfile>;
  headToHead?: Record<string, HeadToHeadRecord>;
  activeWeaponMeta?: DailyWeaponMeta | null;
  companies?: Record<string, CompanyEntity>;
  arenaListings?: WorldArenaListing[];
  manualRosterLock?: boolean | null;
  roundDurationMs?: number;
}

const DIVISION_CIRCUIT_CONFIG: Record<
  number,
  {
    tier: 'Open' | 'Contender' | 'Brawl' | 'Showdown' | 'Premier';
    prizePool: number;
    cities: string[];
    description: string;
  }
> = {
  5: {
    tier: 'Open',
    prizePool: 220000,
    cities: ['São Paulo', 'Buenos Aires', 'Santiago', 'Bogotá', 'Lima', 'Montevidéu', 'Curitiba', 'Rosário', 'Assunção', 'Quito'],
    description: 'Etapa da Divisão 5 (16 clubes · Zona A & Zona B): 7 rodadas + Clássicos Interzonais com pontuação OT (3/2/1/0) + Playoffs Chave Ouro & Chave Prata.',
  },
  4: {
    tier: 'Contender',
    prizePool: 360000,
    cities: ['Lisboa', 'Madri', 'Paris', 'Milão', 'Porto', 'Amsterdã', 'Bruxelas', 'Valência', 'Lyon', 'Turim'],
    description: 'Etapa da Divisão 4 (16 clubes · Zona A & Zona B): 8 rodadas com pontuação OT (3/2/1/0) + Playoffs Chave Ouro (Top 4) & Sobrevivência.',
  },
  3: {
    tier: 'Brawl',
    prizePool: 540000,
    cities: ['Varsóvia', 'Praga', 'Bucareste', 'Budapeste', 'Cracóvia', 'Sofia', 'Zagreb', 'Tallin', 'Riga', 'Vilnius'],
    description: 'Etapa da Divisão 3 (16 clubes · Zona A & Zona B): 8 rodadas + Mata-Mata Ouro & Prata valendo pontos na Divisão e Ranking VRS.',
  },
  2: {
    tier: 'Showdown',
    prizePool: 820000,
    cities: ['Belgrado', 'Berlim', 'Viena', 'Hamburgo', 'Zurique', 'Munique', 'Copenhague', 'Oslo', 'Helsinque', 'Atenas'],
    description: 'Etapa da Divisão 2 (16 clubes · Zona A & Zona B): pontos corridos com OT (3/2/1/0) + Playoffs Chave Ouro (Final MD3) rumo à elite e ao RMR.',
  },
  1: {
    tier: 'Premier',
    prizePool: 1250000,
    cities: ['Estocolmo', 'Dallas', 'Sydney', 'Colônia', 'Londres', 'Seul', 'Tóquio', 'Toronto', 'Melbourne', 'Frankfurt'],
    description: 'Etapa da Divisão 1 (Tier-1 · Zona A & Zona B): 8 rodadas + Clássicos Interzonais com OT (3/2/1/0) + Playoffs Chave Ouro & Prata.',
  },
};

function getBrtDayAtHour(baseMs: number, addDays: number, hourBrt: number): number {
  const shifted = new Date(baseMs + BRT_OFFSET_MS);
  const utcAtHour = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + addDays,
    hourBrt,
    0,
    0,
    0
  );
  return utcAtHour - BRT_OFFSET_MS;
}

function alignToSeasonRollover01Brt(targetMs: number): number {
  const sameDay01 = getBrtDayAtHour(targetMs, 0, 1);
  if (sameDay01 >= targetMs) return sameDay01;
  // If a previous season rolled over slightly past 01:00 BRT (waiting for an OT final), keep next cycle anchored at 01:00 BRT on Day 7
  if (targetMs - sameDay01 <= 4 * 60 * 60 * 1000) return sameDay01;
  return getBrtDayAtHour(targetMs, 1, 1);
}

function computeAlignedSeasonEndsAt(seasonStartedAt: number): number {
  return alignToSeasonRollover01Brt(seasonStartedAt + SEASON_DURATION_MS);
}

function computeSeasonMajorDates(seasonStartedAt: number, seasonEndsAt: number, now: number) {
  // Daily 21:00 BRT Masters -> 22:15 BRT Simultaneous Regional Cups (Americas, Europe, APAC) on all non-RMR / non-Major days
  // Day 5 of the 7-day season at 20:00 BRT -> RMR Play-In
  // Day 6 of the 7-day season at 20:00 BRT -> Major Championship
  let rmrAt = getBrtDayAtHour(seasonStartedAt, 5, 20);
  let majorAt = getBrtDayAtHour(seasonStartedAt, 6, 20);
  if (majorAt >= seasonEndsAt - 4 * 60 * 60 * 1000) {
    majorAt = getBrtDayAtHour(seasonEndsAt, -1, 20);
    rmrAt = getBrtDayAtHour(seasonEndsAt, -2, 20);
  }
  if (rmrAt < now + 15 * 60 * 1000 && seasonEndsAt - now > 30 * 60 * 60 * 1000) {
    rmrAt = getBrtDayAtHour(now, 1, 20);
    majorAt = getBrtDayAtHour(now, 2, 20);
  }
  const regionalCupsAt = getNextRegionalCupsTimestamp(now, rmrAt, majorAt);
  return { regionalCupsScheduledAt: regionalCupsAt, rmrScheduledAt: rmrAt, majorScheduledAt: majorAt };
}

const RELEGATION_TIER_CONFIG: Record<
  number,
  {
    prizePool: number;
    promoCashBonus: number;
    promoVrsBonus: number;
    minTargetOvr: number;
  }
> = {
  1: { prizePool: 420000, promoCashBonus: 260000, promoVrsBonus: 25, minTargetOvr: 74 },
  2: { prizePool: 290000, promoCashBonus: 190000, promoVrsBonus: 20, minTargetOvr: 70 },
  3: { prizePool: 200000, promoCashBonus: 130000, promoVrsBonus: 15, minTargetOvr: 67 },
  4: { prizePool: 140000, promoCashBonus: 90000, promoVrsBonus: 10, minTargetOvr: 64 },
};

function getBrtDayAtHourMin(baseMs: number, addDays: number, hourBrt: number, minBrt: number): number {
  const shifted = new Date(baseMs + BRT_OFFSET_MS);
  const utcAtTime = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + addDays,
    hourBrt,
    minBrt,
    0,
    0
  );
  return utcAtTime - BRT_OFFSET_MS;
}

function getNextRelegationTimestamp(now: number): number {
  const today1930 = getBrtDayAtHourMin(now, 0, 19, 30);
  return now < today1930 ? today1930 : getBrtDayAtHourMin(now, 1, 19, 30);
}

function isRmrOrMajorDayKey(
  dateKey: string,
  rmrScheduledAt?: number | null,
  majorScheduledAt?: number | null
): boolean {
  const rmrKey = typeof rmrScheduledAt === 'number' ? getBrtParts(rmrScheduledAt).dateKey : null;
  const majorKey = typeof majorScheduledAt === 'number' ? getBrtParts(majorScheduledAt).dateKey : null;
  return Boolean((rmrKey && dateKey === rmrKey) || (majorKey && dateKey === majorKey));
}

function getNextMastersTimestamp(
  now: number,
  rmrScheduledAt?: number | null,
  majorScheduledAt?: number | null
): number {
  for (let addDays = 0; addDays <= 4; addDays++) {
    const slot = getBrtDayAtHour(now, addDays, 21);
    if (slot <= now) continue;
    const key = getBrtParts(slot).dateKey;
    if (isRmrOrMajorDayKey(key, rmrScheduledAt, majorScheduledAt)) continue;
    return slot;
  }
  return getBrtDayAtHour(now, 1, 21);
}

function getNextRegionalCupsTimestamp(
  now: number,
  rmrScheduledAt?: number | null,
  majorScheduledAt?: number | null
): number {
  for (let addDays = 0; addDays <= 4; addDays++) {
    const slot = getBrtDayAtHourMin(now, addDays, 22, 15);
    if (slot <= now) continue;
    const key = getBrtParts(slot).dateKey;
    if (isRmrOrMajorDayKey(key, rmrScheduledAt, majorScheduledAt)) continue;
    return slot;
  }
  return getBrtDayAtHourMin(now, 1, 22, 15);
}

function getInterRoundDelayMs(tier: TournamentTier, isPlayoffs: boolean): number {
  if (tier === 'Major') return isPlayoffs ? 8 * 60 * 1000 : 5 * 60 * 1000;
  if (tier === 'RMR') return 5 * 60 * 1000;
  if (tier === 'Regional') return isPlayoffs ? 5 * 60 * 1000 : 4 * 60 * 1000;
  if (tier === 'Relegation') return 4 * 60 * 1000;
  if (tier === 'Masters') return isPlayoffs ? 6 * 60 * 1000 : 4 * 60 * 1000;
  return isPlayoffs ? 4 * 60 * 1000 : 2 * 60 * 1000;
}

function shuffleFisherYates<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const PRE_MATCH_STANCES: PreMatchStance[] = [
  'Padrão',
  'Anti-Eco Agressivo',
  'Stack no Bombsite',
  'Lurker Tático',
  'Controle de Meio',
  'Ritmo Lento & Late Execute',
];

const CT_FOCUSES: CTFocus[] = [
  'Equilibrado',
  'Retake Rápido',
  'Crossfire Fechado',
  'Agressão Avançada',
];

const TR_FOCUSES: TRFocus[] = [
  'Default & Pickoff',
  'Split Bomb',
  'Rush Coordenado',
  'Fake & Rotação',
];

const TACTICAL_STYLES: TacticalStyle[] = [
  'Equilibrado',
  'Execute Rápido',
  'Default Controlado',
  'Retake Coordenado',
  'Double AWP',
];

const TRAINING_FOCUSES: TrainingFocus[] = [
  'Mira & Reflexo',
  'Utilitários & Execuções',
  'Noção & Demo Review',
  'Recuperação & Descanso',
];

function createDefaultGear(baseOvr: number): PlayerGear {
  const highTier = baseOvr >= 82;
  const midTier = baseOvr >= 74;
  return {
    mouseId: highTier && Math.random() < 0.45 ? 'mouse_t2' : midTier && Math.random() < 0.25 ? 'mouse_t2' : 'mouse_t1',
    keyboardId: highTier && Math.random() < 0.4 ? 'kb_t2' : 'kb_t1',
    headsetId: highTier && Math.random() < 0.35 ? 'hs_t2' : 'hs_t1',
    monitorId: highTier && Math.random() < 0.4 ? 'mon_t2' : 'mon_t1',
  };
}

function createDefaultHQ(div: number, isHuman: boolean): TeamHQ {
  if (isHuman) {
    return { bootcamp: 0, warRoom: 0, bioLab: 0, academyHub: 0, mediaHouse: 0 };
  }
  if (div === 1) return { bootcamp: 2, warRoom: 2, bioLab: 1, academyHub: 1, mediaHouse: 2 };
  if (div === 2) return { bootcamp: 1, warRoom: 1, bioLab: 1, academyHub: 0, mediaHouse: 1 };
  if (div === 3) return { bootcamp: 1, warRoom: 0, bioLab: 0, academyHub: 0, mediaHouse: 1 };
  return { bootcamp: 0, warRoom: 0, bioLab: 0, academyHub: 0, mediaHouse: 0 };
}

function createDefaultStaff(div: number, isHuman: boolean): TeamStaff {
  if (isHuman) return { coachLevel: 0, analystLevel: 0, psychologistLevel: 0 };
  if (div === 1) return { coachLevel: 2, analystLevel: 1, psychologistLevel: 1 };
  if (div === 2) return { coachLevel: 1, analystLevel: 1, psychologistLevel: 0 };
  return { coachLevel: 0, analystLevel: 0, psychologistLevel: 0 };
}

function getGearBonuses(gear?: PlayerGear): PlayerAttributes {
  const sum: PlayerAttributes = { aim: 0, reflex: 0, gameSense: 0, utility: 0, clutch: 0 };
  if (!gear) return sum;
  const ids = [gear.mouseId, gear.keyboardId, gear.headsetId, gear.monitorId];
  for (const id of ids) {
    const spec = PERIPHERAL_CATALOG.find((p) => p.id === id);
    if (!spec) continue;
    sum.aim += spec.bonuses.aim ?? 0;
    sum.reflex += spec.bonuses.reflex ?? 0;
    sum.gameSense += spec.bonuses.gameSense ?? 0;
    sum.utility += spec.bonuses.utility ?? 0;
    sum.clutch += spec.bonuses.clutch ?? 0;
  }
  return sum;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getBrtParts(nowMs: number) {
  const shifted = new Date(nowMs + BRT_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
    label: `${pad(day)}/${pad(month)} ${pad(hour)}:${pad(minute)}:${pad(second)} BRT`,
  };
}

function computeOverall(attrs: PlayerAttributes): number {
  return Math.round(
    attrs.aim * 0.28 +
      attrs.reflex * 0.24 +
      attrs.gameSense * 0.2 +
      attrs.utility * 0.14 +
      attrs.clutch * 0.14
  );
}

function refreshPlayerValuation(pl: Player) {
  pl.overall = computeOverall(pl.attributes);
  pl.marketValue = calculatePlayerMarketValue({
    overall: pl.overall,
    age: pl.age,
    potential: pl.potential,
    perks: pl.perks,
    isWonderkid: pl.isWonderkid,
  });
  pl.salary = calculatePlayerSalary(pl.marketValue, pl.overall, pl.isAcademy);
  if (!pl.customBuyoutLocked || !pl.buyoutClause || pl.buyoutClause <= 0) {
    pl.buyoutClause = computeBuyoutClause(pl);
  }
  if (!pl.listedForTransfer) {
    pl.askingPrice = Math.round((pl.marketValue * 1.15) / 1000) * 1000;
  } else if (pl.askingPrice < Math.round(pl.marketValue * 0.7)) {
    pl.askingPrice = Math.round((pl.marketValue * 1.05) / 1000) * 1000;
  }
}

function createPlayer(params: {
  baseOvr: number;
  role: PlayerRole;
  teamId: string | null;
  isStarter: boolean;
  isAcademy?: boolean;
  isWonderkid?: boolean;
  potentialOverride?: number;
  age?: number;
  nickSuffix?: string;
}): Player {
  const spread = params.isWonderkid ? 5 : 7;
  const roleBoost = (r: PlayerRole, stat: keyof PlayerAttributes): number => {
    if (r === 'AWPer' && (stat === 'reflex' || stat === 'aim')) return 5;
    if (r === 'IGL' && (stat === 'gameSense' || stat === 'utility')) return 6;
    if (r === 'Entry' && (stat === 'aim' || stat === 'reflex')) return 4;
    if (r === 'Lurker' && (stat === 'clutch' || stat === 'gameSense')) return 5;
    return 2;
  };
  const attrs: PlayerAttributes = {
    aim: clamp(params.baseOvr + randInt(-spread, spread) + roleBoost(params.role, 'aim'), 45, 99),
    reflex: clamp(params.baseOvr + randInt(-spread, spread) + roleBoost(params.role, 'reflex'), 45, 99),
    gameSense: clamp(params.baseOvr + randInt(-spread, spread) + roleBoost(params.role, 'gameSense'), 45, 99),
    utility: clamp(params.baseOvr + randInt(-spread, spread) + roleBoost(params.role, 'utility'), 45, 99),
    clutch: clamp(params.baseOvr + randInt(-spread, spread) + roleBoost(params.role, 'clutch'), 45, 99),
  };
  const overall = computeOverall(attrs);
  const age = params.age ?? (params.isWonderkid ? randInt(16, 17) : randInt(17, 29));
  const potential =
    params.potentialOverride ??
    (params.isWonderkid ? 5 : age <= 19 ? randInt(3, 5) : overall >= 84 ? 5 : overall >= 76 ? 4 : 3);

  const baseNick = pick(NICK_PREFIXES);
  const suffix = params.nickSuffix ?? (Math.random() < 0.45 ? String(randInt(1, 99)) : '');
  const { personality, perks } = assignPlayerPersonalityAndPerks({
    role: params.role,
    overall,
    age,
    potential,
  });
  if (params.isWonderkid && !perks.includes('prodigy')) {
    perks.unshift('prodigy');
    if (perks.length > 2) perks.length = 2;
  }

  const isWonderkid = Boolean(params.isWonderkid);
  const marketValue = calculatePlayerMarketValue({
    overall,
    age,
    potential,
    perks,
    isWonderkid,
  });
  const salary = calculatePlayerSalary(marketValue, overall, Boolean(params.isAcademy));
  const contractSeasonsLeft = params.teamId ? randInt(2, 4) : 2;
  const buyoutClause = computeBuyoutClause({
    overall,
    marketValue,
    potential,
    perks,
    contractSeasonsLeft,
    isWonderkid,
  });

  const playerId = uid('pl');
  return {
    id: playerId,
    nickname: `${baseNick}${suffix}`,
    realName: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
    nationality: pick(NATIONALITIES),
    age,
    role: params.role,
    attributes: attrs,
    overall,
    potential,
    salary,
    marketValue,
    morale: randInt(72, 95),
    fatigue: randInt(5, 22),
    injury: null,
    teamId: params.teamId,
    isStarter: params.isStarter,
    listedForTransfer: false,
    askingPrice: Math.round((marketValue * 1.15) / 1000) * 1000,
    isAcademy: Boolean(params.isAcademy),
    isWonderkid,
    gear: createDefaultGear(params.baseOvr),
    personality,
    perks,
    contractSeasonsLeft,
    buyoutClause,
    agent: createPlayerAgent(playerId, age, overall),
    careerStats: {
      mapsPlayed: randInt(6, 48),
      kills: randInt(90, 820),
      deaths: randInt(80, 760),
      assists: randInt(25, 210),
      totalDamage: randInt(7500, 68000),
      totalRounds: randInt(120, 980),
      ratingSum: Number((randInt(88, 128) / 100 * 10).toFixed(2)),
      clutchesWon: randInt(2, 24),
    },
    recentRatings: Array.from({ length: 6 }, () => Number((0.85 + Math.random() * 0.48).toFixed(2))),
  };
}

function createMapMastery(base: number): Record<CSMap, number> {
  const rec = {} as Record<CSMap, number>;
  for (const m of OFFICIAL_MAPS) {
    rec[m] = clamp(base + randInt(-10, 12), 50, 98);
  }
  return rec;
}

export class CSWorldEngine {
  private world: PersistentWorld;
  private tickTimer: NodeJS.Timeout | null = null;
  private dirty = false;
  private lastSaveAt = 0;
  private isSaving = false;
  private pendingSave = false;
  private saveDebounceTimer: NodeJS.Timeout | null = null;
  private lastPruneAt = 0;
  private publicSnapshotCache: { ts: number; data: Record<string, unknown> } | null = null;
  private stateFile: string;
  private skipDiskWrite: boolean;
  private messageRateWindow = new Map<string, number[]>();
  private lastAcademyGemPromotedAt = new Map<string, number>();

  constructor(options?: { stateFile?: string; skipDiskWrite?: boolean }) {
    this.stateFile = options?.stateFile ?? STATE_FILE;
    this.skipDiskWrite = Boolean(options?.skipDiskWrite);
    this.world = this.loadOrInitialize();
    const now = Date.now();
    this.catchUpElapsed(now);
    const pruned = this.pruneWorldState(now, true);
    if (pruned && !this.skipDiskWrite) {
      this.saveSync(this.world);
    }
  }

  public startLoop() {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      try {
        this.tick(Date.now());
      } catch (err) {
        console.error('World tick error:', err);
      }
    }, 2000);
  }

  public flushAndStop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    this.saveSync(this.world);
  }

  private loadOrInitialize(): PersistentWorld {
    try {
      if (!this.skipDiskWrite && fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf-8');
        const parsed = JSON.parse(raw) as PersistentWorld;
        if (parsed && parsed.teams && Object.keys(parsed.teams).length >= 80) {
          if ((parsed.version ?? 1) < 2) {
            parsed.version = 2;
            this.world = parsed;
            this.upgradeWorldToV2(Date.now());
          }
          if ((parsed.version ?? 2) < 3) {
            parsed.version = 3;
            this.world = parsed;
            this.upgradeWorldToV3(Date.now());
          }
          if ((parsed.version ?? 3) < 4) {
            parsed.version = 4;
            this.world = parsed;
            this.upgradeWorldToV4(Date.now());
          }
          if ((parsed.version ?? 4) < 5) {
            parsed.version = 5;
            this.world = parsed;
            this.upgradeWorldToV5(Date.now());
          }
          if ((parsed.version ?? 5) < 6) {
            parsed.version = 6;
            this.world = parsed;
            this.upgradeWorldToV6(Date.now());
          }
          if ((parsed.version ?? 6) < 7) {
            parsed.version = 7;
            this.world = parsed;
            this.upgradeWorldToV7(Date.now());
          }
          if ((parsed.version ?? 7) < 8) {
            parsed.version = 8;
            this.world = parsed;
            this.upgradeWorldToV8(Date.now());
          }
          this.world = parsed;
          const v10Upgraded = (parsed.version ?? 8) < 10;
          if (v10Upgraded) {
            this.world.version = 10;
          }
          this.ensureDivisionCyclesInitialized();
          this.ensureV9SystemsInitialized(Date.now());
          this.ensureV10SystemsInitialized(Date.now());
          if (v10Upgraded) {
            this.saveSync(this.world);
          }
          return this.world;
        }
      }
    } catch (err) {
      console.error('Failed to load saved world state, creating fresh world:', err);
    }
    const fresh = this.bootstrapWorld(Date.now());
    this.world = fresh;
    this.world.version = 10;
    this.ensureV9SystemsInitialized(Date.now());
    this.ensureV10SystemsInitialized(Date.now());
    this.saveSync(this.world);
    return this.world;
  }

  private upgradeWorldToV4(now: number) {
    for (const t of Object.values(this.world.teams)) {
      if (!Array.isArray(t.tournamentHistory)) t.tournamentHistory = [];
      if (!Array.isArray(t.gearInventory)) t.gearInventory = [];
    }
    // Replay already finished tournaments into team histories
    const finishedTours = Object.values(this.world.tournaments)
      .filter((tr) => tr.status === 'finished')
      .sort((a, b) => (a.finishedAt ?? a.scheduledAt) - (b.finishedAt ?? b.scheduledAt));
    for (const tour of finishedTours) {
      this.recordTournamentPlacements(tour, tour.finishedAt ?? now, false);
    }
    // Backfill Season 0 histories for AI teams so historical titles & placements are visible immediately
    this.seedPriorSeasonHistories(this.world.teams, now);
  }

  private upgradeWorldToV5(now: number) {
    const { rmrScheduledAt, majorScheduledAt } = computeSeasonMajorDates(
      this.world.seasonStartedAt,
      this.world.seasonEndsAt,
      now
    );

    if (this.world.majorDirector.status === 'evaluating') {
      this.world.majorDirector.rmrScheduledAt = rmrScheduledAt;
      this.world.majorDirector.scheduledAt = majorScheduledAt;
      this.world.majorDirector.rationale = `RMR Play-In agendado para ${getBrtParts(rmrScheduledAt).label} e Major Championship para ${getBrtParts(majorScheduledAt).label}.`;
    } else {
      this.world.majorDirector.rmrScheduledAt =
        this.world.majorDirector.rmrScheduledAt ?? rmrScheduledAt;
      if (!this.world.majorDirector.scheduledAt || this.world.majorDirector.status === 'rmr_live') {
        this.world.majorDirector.scheduledAt = majorScheduledAt;
      }
    }

    // Retire legacy non-cycle upcoming Open/Brawl/Showdown cups cleanly so synchronized 5-division Cycle #1 starts cleanly
    for (const tour of Object.values(this.world.tournaments)) {
      if (
        (tour.tier === 'Open' || tour.tier === 'Brawl' || tour.tier === 'Showdown') &&
        !tour.cycleNumber &&
        tour.status === 'upcoming'
      ) {
        tour.status = 'finished';
        tour.finishedAt = now;
      }
    }

    this.world.circuitCycleNumber = Math.max(1, this.world.circuitCycleNumber ?? 1);
    this.world.nextCircuitCycleAt = null;

    const hasCycleTour = Object.values(this.world.tournaments).some(
      (t) => t.cycleNumber === this.world.circuitCycleNumber && t.status !== 'finished'
    );
    if (!hasCycleTour) {
      this.spawnDivisionCircuitCycle(now, true);
    }
  }

  private upgradeWorldToV6(now: number) {
    // Retire any legacy V4 Open/Brawl/Showdown cups without divisionFilter/cycleNumber so only clean synchronized cycles run
    const retiredTourIds = new Set<string>();
    for (const tour of Object.values(this.world.tournaments)) {
      if (
        (tour.tier === 'Open' || tour.tier === 'Brawl' || tour.tier === 'Showdown') &&
        !tour.cycleNumber &&
        !tour.divisionFilter &&
        tour.status !== 'finished'
      ) {
        tour.status = 'finished';
        tour.finishedAt = now;
        retiredTourIds.add(tour.id);
      }
    }
    if (retiredTourIds.size > 0) {
      for (const m of Object.values(this.world.matches)) {
        if (retiredTourIds.has(m.tournamentId) && m.status !== 'finished') {
          delete this.world.matches[m.id];
        }
      }
    }
  }

  private upgradeWorldToV7(now: number) {
    // 1. Apply new exponential OVR valuation & Wonderkid curve to all existing players
    for (const pl of Object.values(this.world.players)) {
      if (pl.age <= 19 && pl.potential === 5 && pl.overall >= 78 && pl.isWonderkid === undefined) {
        pl.isWonderkid = true;
      }
      refreshPlayerValuation(pl);
    }

    // 2. Give AI clubs at least 8 athletes (5 starters + 3 bench) for 10-man rotation depth
    for (const team of Object.values(this.world.teams)) {
      if (typeof team.divisionRegWins !== 'number') team.divisionRegWins = team.divisionWins;
      if (typeof team.divisionOtWins !== 'number') team.divisionOtWins = 0;
      if (typeof team.divisionOtLosses !== 'number') team.divisionOtLosses = 0;
      if (team.isHuman) continue;
      const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
      const targetDepth = team.division <= 2 ? 9 : 8;
      const baseOvr = team.division === 1 ? 82 : team.division === 2 ? 77 : team.division === 3 ? 72 : team.division === 4 ? 67 : 63;
      while (roster.length < targetDepth) {
        const extra = createPlayer({
          baseOvr: baseOvr - randInt(2, 5),
          role: pick(ROLES),
          teamId: team.id,
          isStarter: false,
        });
        this.world.players[extra.id] = extra;
        roster.push(extra);
      }
    }

    // 3. Align active season rollover to 01:00 BRT (after 21:00 Masters & 22:15 Regional Cups finish)
    if (this.world.seasonEndsAt > now) {
      const endBrt = getBrtParts(this.world.seasonEndsAt);
      if (endBrt.hour !== 1 || endBrt.minute !== 0) {
        const aligned = alignToSeasonRollover01Brt(this.world.seasonEndsAt);
        if (aligned > now) {
          this.world.seasonEndsAt = aligned;
        }
      }
    }

    // 3b. Re-align Regional Cups schedule to 22:15 BRT (right after 21:00 Masters)
    if (this.world.majorDirector && this.world.majorDirector.regionalCupsSpawnedSeason !== this.world.seasonNumber) {
      const dates = computeSeasonMajorDates(this.world.seasonStartedAt, this.world.seasonEndsAt, now);
      this.world.majorDirector.regionalCupsScheduledAt = dates.regionalCupsScheduledAt;
    }

    // 4. Transition active non-Argentine division cycle & legacy daily RoundRobin leagues cleanly to the new Argentine Zone A/B format
    const retiredIds = new Set<string>();
    for (const tour of Object.values(this.world.tournaments)) {
      const isLegacyDivisionRoundRobin = tour.tier === 'Divisão' && tour.format === 'RoundRobin' && tour.status !== 'finished';
      const isLegacyDivisionCycle = Boolean(
        tour.divisionFilter &&
          tour.cycleNumber &&
          tour.format !== 'Argentino' &&
          tour.status !== 'finished'
      );
      if (isLegacyDivisionRoundRobin || isLegacyDivisionCycle) {
        tour.status = 'finished';
        tour.finishedAt = now;
        retiredIds.add(tour.id);
      }
    }
    if (retiredIds.size > 0) {
      for (const m of Object.values(this.world.matches)) {
        if (retiredIds.has(m.tournamentId) && m.status !== 'finished') {
          delete this.world.matches[m.id];
        }
      }
    }

    this.ensureDivisionCyclesInitialized();
    for (let div = 1; div <= 5; div++) {
      const hasArg = Object.values(this.world.tournaments).some(
        (t) => t.divisionFilter === div && t.format === 'Argentino' && t.status !== 'finished'
      );
      if (!hasArg) {
        this.world.divisionCycles![div].cycleNumber += 1;
        this.world.divisionCycles![div].nextCycleAt = null;
        this.spawnSingleDivisionCycle(div, now, true, true);
      }
    }
  }

  private upgradeWorldToV8(now: number) {
    // 1. Cleanly close all stale/active tournaments & cancel unfinished matches from the previous season
    for (const tour of Object.values(this.world.tournaments)) {
      if (tour.status !== 'finished') {
        tour.status = 'finished';
        tour.finishedAt = now;
      }
    }
    for (const m of Object.values(this.world.matches)) {
      if (m.status !== 'finished') {
        delete this.world.matches[m.id];
      }
    }

    // 2. Start the new season NOW with all seasonal Division & VRS points reset to 0
    const nextSeason = Math.max(2, (this.world.seasonNumber ?? 1) + 1);
    this.world.seasonNumber = nextSeason;
    this.world.seasonStartedAt = now;
    this.world.seasonEndsAt = computeAlignedSeasonEndsAt(now);
    const nextDates = computeSeasonMajorDates(this.world.seasonStartedAt, this.world.seasonEndsAt, now);

    this.world.majorDirector = {
      status: 'evaluating',
      regionalCupsScheduledAt: nextDates.regionalCupsScheduledAt,
      regionalCupsSpawnedSeason: null,
      rmrScheduledAt: nextDates.rmrScheduledAt,
      scheduledAt: nextDates.majorScheduledAt,
      tournamentId: null,
      rmrTournamentId: null,
      stabilityScore: 72,
      seasonProgressPct: 0,
      rationale: `Temporada ${nextSeason}: Masters diário às 21:00 BRT e Copas Regionais diárias às 22:15 BRT (sem Relegation diário). RMR em ${getBrtParts(nextDates.rmrScheduledAt).label} e Major em ${getBrtParts(nextDates.majorScheduledAt).label}.`,
      invitedTeamIds: [],
    };

    if (this.world.grandSlam) {
      this.world.grandSlam.regionalKingSeasonCounts = {};
    }

    for (const t of Object.values(this.world.teams)) {
      t.divisionPoints = 0;
      t.divisionPlayed = 0;
      t.divisionWins = 0;
      t.divisionLosses = 0;
      t.divisionRegWins = 0;
      t.divisionOtWins = 0;
      t.divisionOtLosses = 0;
      t.divisionRoundsWon = 0;
      t.divisionRoundsLost = 0;
      t.weeklyMatchesPlayed = 0;
      t.weeklyWins = 0;
      t.vrsPoints = 0;
      t.vrsDelta = 0;
      t.vrsHistory = [0];
      t.lastTournamentReview = null;
    }
    this.recomputeVrsRanks();

    // 3. Clear old daily cup keys & launch fresh Division 1-5 cycles immediately
    this.world.lastDailyCupDateKey = {};
    this.ensureDivisionCyclesInitialized();
    for (let div = 1; div <= 5; div++) {
      this.world.divisionCycles![div].cycleNumber += 1;
      this.world.divisionCycles![div].nextCycleAt = null;
      this.spawnSingleDivisionCycle(div, now, true, true);
    }

    // 4. Close stale sub-90 auctions from the previous season and open a fresh 5-role 90+ OVR opening superstar auction pack
    for (const oldAuc of this.world.auctions ?? []) {
      if (oldAuc.status === 'active' && oldAuc.player.overall < 90) {
        if (oldAuc.highestBidderTeamId && this.world.teams[oldAuc.highestBidderTeamId]) {
          this.world.teams[oldAuc.highestBidderTeamId].cash += oldAuc.currentBid;
        }
        oldAuc.status = 'closed';
      }
    }
    this.spawnPostTournamentSuperstarAuctions(
      {
        id: `season_${nextSeason}_open`,
        name: `Abertura Temporada ${nextSeason}`,
        tier: 'Masters',
        format: 'Knockout',
        matchFormat: 'MD3',
        status: 'finished',
        maxTeams: 16,
        prizePool: 0,
        scheduledAt: now,
        startedAt: now,
        finishedAt: now,
        participantIds: [],
        swissTable: [],
        swissRound: 0,
        brackets: [],
        winnerId: null,
        description: `Leilão de abertura da Temporada ${nextSeason} com 5 estrelas 90+ OVR.`,
      },
      now
    );

    this.pushNews(
      'TEMPORADA',
      `TEMPORADA ${nextSeason} INICIADA! Pontos das Divisões e Ranking VRS zerados`,
      `Novo calendário ativo: Masters todo dia às 21:00 BRT e Copas Regionais todo dia às 22:15 BRT (sem Relegation diário), mantendo RMR e Major nas datas oficiais. Leilão de abertura com 5 craques 90+ OVR (1 de cada posição) já aberto!`,
      [],
      now
    );
  }

  private ensureDivisionCyclesInitialized() {
    const now = Date.now();
    if (!this.world.notificationsByTeam) this.world.notificationsByTeam = {};
    if (!Array.isArray(this.world.directMessages)) this.world.directMessages = [];
    if (!this.world.dailyActivityByTeam) this.world.dailyActivityByTeam = {};
    if (!this.world.cities || Object.keys(this.world.cities).length === 0) {
      this.world.cities = createInitialCityStates(now);
    } else {
      const defaults = createInitialCityStates(now);
      for (const [cid, cState] of Object.entries(defaults)) {
        if (!this.world.cities[cid]) {
          this.world.cities[cid] = cState;
        }
      }
    }
    if (typeof this.world.solidarityFundPool !== 'number') {
      this.world.solidarityFundPool = 0;
    }
    if (!this.world.activeGlobalEvent) {
      this.world.activeGlobalEvent = pickNextGlobalEvent(null, now, 'boot');
    }
    if (!this.world.grandSlam) {
      this.world.grandSlam = {
        editionNumber: 1,
        recentWinners: [],
        championsHistory: [],
        regionalKingSeasonCounts: {},
        regionalKingWinners: [],
      };
    }
    if (!Array.isArray(this.world.seasonAwardsHistory) || this.world.seasonAwardsHistory.length === 0) {
      const teamMap = new Map(Object.entries(this.world.teams));
      const playerMap = new Map(Object.entries(this.world.players));
      const seedSeason = Math.max(0, this.world.seasonNumber - 1);
      this.world.seasonAwardsHistory = [computeSeasonAwards(seedSeason, teamMap, playerMap, now)];
    }

    // Ensure healthy Loan Market seed from Div 1-2 AI bench players
    const existingLoans = Object.values(this.world.players).filter((p) => p.loanAvailable && p.teamId);
    if (existingLoans.length < 6) {
      const aiTopTeams = Object.values(this.world.teams).filter((t) => !t.isHuman && t.division <= 2);
      let seeded = existingLoans.length;
      for (const aiClub of aiTopTeams) {
        if (seeded >= 12) break;
        const benchCandidates = Object.values(this.world.players)
          .filter((p) => p.teamId === aiClub.id && !p.isStarter && !p.loanAvailable && !p.loanedFromTeamId && !p.isStandIn)
          .sort((a, b) => b.overall - a.overall);
        if (benchCandidates.length >= 2) {
          benchCandidates[0].loanAvailable = true;
          seeded += 1;
        }
      }
    }

    // Backward-compatible hydration for fanbase, jersey, coach, sticker capsules, dilemmas, cities, multi-sponsors, president & parity
    for (const team of Object.values(this.world.teams)) {
      if (!team.offlineAutopilot) {
        team.offlineAutopilot = {
          autoLineupAndTactics: true,
          autoTransfers: true,
          autoUpgradesAndSponsors: true,
        };
      }
      if (!Array.isArray(team.duos)) team.duos = [];
      if (!Array.isArray(team.ambassadors)) team.ambassadors = [];
      if (typeof team.fanbase !== 'number') {
        team.fanbase = createDefaultFanbase(team.division, team.titlesWon);
      }
      if (!team.jersey) {
        team.jersey = createDefaultJersey(
          team.primaryColor,
          team.secondaryColor,
          team.activeSponsor?.name
        );
      }
      if (typeof team.merchRevenueTotal !== 'number') team.merchRevenueTotal = 0;
      if (typeof team.lastMerchPayout !== 'number') team.lastMerchPayout = 0;
      if (!Array.isArray(team.stickerCapsules)) team.stickerCapsules = [];
      if (!team.coachName) team.coachName = pickCoachName();
      if (typeof team.coachChangesCount !== 'number') team.coachChangesCount = 0;
      if (!Array.isArray(team.recentForm)) team.recentForm = [];
      if (typeof team.poorTournamentsStreak !== 'number') team.poorTournamentsStreak = 0;
      if (!team.hq) team.hq = createDefaultHQ(team.division, team.isHuman);
      if (!team.staff) team.staff = createDefaultStaff(team.division, team.isHuman);
      if (!team.hqCityId || !CITIES_BY_ID[team.hqCityId]) {
        const seedNum = team.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        team.hqCityId = pickDefaultCityForCountry(team.region, seedNum).id;
      }
      if (!Array.isArray(team.offices)) team.offices = [];
      if (!team.president) {
        team.president = createPresidentProfile(team.division, team.isHuman, team.managerName);
      }
      if (!Array.isArray(team.equityInvestors)) team.equityInvestors = [];
      if (!Array.isArray(team.loans)) team.loans = [];
      if (typeof team.namingRights === 'undefined') team.namingRights = null;
      if (typeof team.watchPartyRevenueTotal !== 'number') team.watchPartyRevenueTotal = 0;
      if (typeof team.luxuryTaxPaidTotal !== 'number') team.luxuryTaxPaidTotal = 0;
      if (typeof team.solidarityReceivedTotal !== 'number') team.solidarityReceivedTotal = 0;
      if (!team.sponsors || typeof team.sponsors !== 'object') {
        team.sponsors = {};
      }
      if (team.activeSponsor && !team.sponsors.main) {
        team.sponsors.main = {
          ...team.activeSponsor,
          slot: team.activeSponsor.slot ?? 'main',
        };
      }
      if (!team.activeSponsor && team.sponsors.main) {
        team.activeSponsor = team.sponsors.main;
      }
      if (team.isHuman && !team.activeDilemma && !team.lastDilemmaAt) {
        team.activeDilemma = generateManagerDilemma(team, now);
        team.lastDilemmaAt = now;
      }
    }

    // Auto-seed starter sponsors for AI clubs that have none yet so the global sponsor ecosystem is alive
    for (const team of Object.values(this.world.teams)) {
      if (team.isHuman) continue;
      const activeCount = Object.values(team.sponsors ?? {}).filter(Boolean).length;
      if (activeCount === 0) {
        const cityState = this.getCityStateOrDefault(team.hqCityId);
        const clubsInCity = this.countClubsInCity(cityState.cityId);
        const offers = buildDynamicSponsorOffersForTeam(team, cityState, clubsInCity);
        const localOffer = offers.find((o) => o.slot === 'local');
        const mainOffers = offers.filter((o) => o.slot === 'main');
        const periphOffers = offers.filter((o) => o.slot === 'peripherals');
        if (localOffer) {
          team.sponsors!.local = {
            ...localOffer,
            currentValue: team.weeklyMatchesPlayed,
            completed: false,
            signedAt: now,
          };
        }
        if (mainOffers.length > 0 && Math.random() < 0.72) {
          const chosenMain = pick(mainOffers);
          team.sponsors!.main = {
            ...chosenMain,
            currentValue:
              chosenMain.objectiveType === 'wins'
                ? team.weeklyWins
                : chosenMain.objectiveType === 'top_vrs'
                ? team.vrsRank
                : team.weeklyMatchesPlayed,
            completed: false,
            signedAt: now,
          };
          team.activeSponsor = team.sponsors!.main;
          if (team.jersey) team.jersey.sponsorText = chosenMain.name.slice(0, 14).toUpperCase();
        }
        if (periphOffers.length > 0 && team.division <= 3 && Math.random() < 0.55) {
          const chosenPer = pick(periphOffers);
          team.sponsors!.peripherals = {
            ...chosenPer,
            currentValue: team.weeklyMatchesPlayed,
            completed: false,
            signedAt: now,
          };
        }
      }
    }

    for (const pl of Object.values(this.world.players)) {
      if (!pl.personality || !Array.isArray(pl.perks) || pl.perks.length === 0) {
        const assigned = assignPlayerPersonalityAndPerks({
          role: pl.role,
          overall: pl.overall,
          age: pl.age,
          potential: pl.potential,
        });
        if (!pl.personality) pl.personality = assigned.personality;
        if (!Array.isArray(pl.perks) || pl.perks.length === 0) pl.perks = assigned.perks;
      }
      if (typeof pl.contractSeasonsLeft !== 'number') {
        pl.contractSeasonsLeft = randInt(2, 4);
      }
      if (typeof pl.buyoutClause !== 'number' || pl.buyoutClause <= 0) {
        pl.buyoutClause = computeBuyoutClause(pl);
      }
      if (typeof pl.benchMatchesStreak !== 'number') {
        pl.benchMatchesStreak = 0;
      }
      if (!pl.agent) {
        pl.agent = createPlayerAgent(pl.id, pl.age, pl.overall);
      }
    }
    if (!this.world.transferOffers) {
      this.world.transferOffers = [];
    }

    // Repair any persisted team lineups that have duplicate starter roles while a missing role sits on the bench
    let repairedLineups = 0;
    const coreRolesInit: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];
    for (const tm of Object.values(this.world.teams)) {
      const roster = Object.values(this.world.players).filter((p) => p.teamId === tm.id);
      if (roster.length <= 5) continue;
      const starters = roster.filter((p) => p.isStarter);
      const bench = roster.filter((p) => !p.isStarter);
      const starterRoleCounts: Record<string, number> = {};
      for (const s of starters) starterRoleCounts[s.role] = (starterRoleCounts[s.role] ?? 0) + 1;
      const hasDup = Object.values(starterRoleCounts).some((c) => c > 1);
      const benchHasMissing = coreRolesInit.some(
        (r) => !starterRoleCounts[r] && bench.some((b) => b.role === r)
      );
      if (starters.length !== 5 || (hasDup && benchHasMissing)) {
        const res = this.autoRotateTeamSquad(tm.id, now, true, { isBigStage: true });
        if (res.swappedCount > 0) repairedLineups++;
      }
    }
    if (repairedLineups > 0) {
      this.dirty = true;
    }

    // Refresh any persisted division stage descriptions that still carry legacy wording
    for (const tour of Object.values(this.world.tournaments)) {
      if (tour.format === 'Argentino' && tour.divisionFilter && DIVISION_CIRCUIT_CONFIG[tour.divisionFilter]) {
        const cleanDesc = DIVISION_CIRCUIT_CONFIG[tour.divisionFilter].description;
        if (tour.description !== cleanDesc) {
          tour.description = cleanDesc;
        }
      }
    }

    if (this.world.majorDirector) {
      const dates = computeSeasonMajorDates(
        this.world.seasonStartedAt,
        this.world.seasonEndsAt,
        now
      );
      if (!this.world.majorDirector.rmrScheduledAt) {
        this.world.majorDirector.rmrScheduledAt = dates.rmrScheduledAt;
      }
      if (!this.world.majorDirector.scheduledAt) {
        this.world.majorDirector.scheduledAt = dates.majorScheduledAt;
      }
      this.world.majorDirector.regionalCupsScheduledAt = getNextRegionalCupsTimestamp(
        now,
        this.world.majorDirector.rmrScheduledAt,
        this.world.majorDirector.scheduledAt
      );
      this.world.majorDirector.rationale = `Vagas do Major via Ranking Regional VRS (6 Américas · 4 Europa · 2 Ásia/Oceania + 4 do RMR). Todo dia (exceto RMR/Major): Masters às 21:00 BRT seguido das Copas Regionais às 22:15 BRT. RMR em ${getBrtParts(this.world.majorDirector.rmrScheduledAt).label} e Major em ${getBrtParts(this.world.majorDirector.scheduledAt).label}.`;
    }
    if (!this.world.divisionCycles) {
      this.world.divisionCycles = {};
    }
    const fallbackCycle = Math.max(1, this.world.circuitCycleNumber ?? 1);
    const allTours = Object.values(this.world.tournaments);

    for (let div = 1; div <= 5; div++) {
      const existing = this.world.divisionCycles[div];
      if (existing && typeof existing.cycleNumber === 'number' && existing.cycleNumber >= 1) {
        if (existing.nextCycleAt === undefined) existing.nextCycleAt = null;
        continue;
      }

      const divCycleTours = allTours.filter(
        (t) => t.divisionFilter === div && typeof t.cycleNumber === 'number'
      );
      const maxCycle =
        divCycleTours.length > 0
          ? Math.max(...divCycleTours.map((t) => t.cycleNumber ?? 1))
          : fallbackCycle;
      const latestTours = divCycleTours
        .filter((t) => t.cycleNumber === maxCycle)
        .sort((a, b) => a.id.localeCompare(b.id));
      const hasActiveLatest = latestTours.some((t) => t.status !== 'finished');
      const lastGroupAIds = latestTours[0]?.participantIds
        ? [...latestTours[0].participantIds]
        : [];

      this.world.divisionCycles[div] = {
        cycleNumber: maxCycle,
        nextCycleAt: !hasActiveLatest ? (this.world.nextCircuitCycleAt ?? null) : null,
        lastGroupAIds,
      };
    }
  }

  private splitDivisionTeamsFreshly(
    divTeams: Team[],
    lastGroupAIds?: string[]
  ): [Team[], Team[]] {
    if (!lastGroupAIds || lastGroupAIds.length < 4) {
      const shuffled = shuffleFisherYates(divTeams);
      return [shuffled.slice(0, 8), shuffled.slice(8, 16)];
    }

    const prevASet = new Set(lastGroupAIds);
    let bestShuffled = shuffleFisherYates(divTeams);
    let bestDistance = 99;

    for (let attempt = 0; attempt < 24; attempt++) {
      const candidate = shuffleFisherYates(divTeams);
      const groupA = candidate.slice(0, 8);
      let overlap = 0;
      for (const team of groupA) {
        if (prevASet.has(team.id)) overlap += 1;
      }
      // Target 3 to 5 teams overlapping with previous Group A so 3 to 5 fresh opponents
      // cross over between the two 8-team tournaments of the same division every cycle.
      if (overlap >= 3 && overlap <= 5) {
        return [groupA, candidate.slice(8, 16)];
      }
      const distance = Math.abs(overlap - 4);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestShuffled = candidate;
      }
    }

    return [bestShuffled.slice(0, 8), bestShuffled.slice(8, 16)];
  }

  private isMajorOrMastersBusy(now: number): boolean {
    return Object.values(this.world.tournaments).some(
      (t) =>
        (t.tier === 'Masters' || t.tier === 'Major') &&
        (t.status === 'live' || (t.status === 'upcoming' && t.scheduledAt - now <= 45 * 60 * 1000))
    );
  }

  private syncLegacyCircuitSummary() {
    this.ensureDivisionCyclesInitialized();
    const divStates = [1, 2, 3, 4, 5].map((div) => this.world.divisionCycles![div]);
    this.world.circuitCycleNumber = Math.max(...divStates.map((s) => s.cycleNumber));
    const pendingTimes = divStates
      .map((s) => s.nextCycleAt)
      .filter((v): v is number => typeof v === 'number');
    this.world.nextCircuitCycleAt = pendingTimes.length > 0 ? Math.min(...pendingTimes) : null;
  }

  private getPublicDivisionCycles(): Record<number, DivisionCycleState> {
    this.ensureDivisionCyclesInitialized();
    const out: Record<number, DivisionCycleState> = {};
    for (let div = 1; div <= 5; div++) {
      const s = this.world.divisionCycles![div];
      out[div] = {
        cycleNumber: s.cycleNumber,
        nextCycleAt: s.nextCycleAt ?? null,
      };
    }
    return out;
  }

  private seedPriorSeasonHistories(teams: Record<string, Team>, now: number) {
    const baseTime = now - 86400000 * 7;
    for (let div = 1; div <= 5; div++) {
      const divTeams = Object.values(teams)
        .filter((t) => t.division === div)
        .sort((a, b) => b.vrsPoints - a.vrsPoints);
      divTeams.forEach((t, idx) => {
        if (!Array.isArray(t.tournamentHistory)) t.tournamentHistory = [];
        if (t.isHuman) return;
        const season0DivId = `hist_s0_div${div}`;
        if (!t.tournamentHistory.some((r) => r.tournamentId === season0DivId)) {
          const place = idx + 1;
          const isChamp = place === 1;
          t.tournamentHistory.push({
            tournamentId: season0DivId,
            tournamentName: `Liga Global — Divisão ${div} (Temp. 0)`,
            tier: 'Divisão',
            seasonNumber: 0,
            placement: place,
            placementLabel: isChamp ? `1º (Campeão Div. ${div})` : `${place}º lugar`,
            totalTeams: divTeams.length,
            isTitle: isChamp,
            prizeWon: place === 1 ? 35000 : place === 2 ? 18000 : place === 3 ? 10000 : 0,
            finishedAt: baseTime,
          });
        }

        // Align historical cup titles with initial titlesWon for AI teams
        const existingTitles = t.tournamentHistory.filter((r) => r.isTitle).length;
        const missingTitles = Math.max(0, t.titlesWon - existingTitles);
        const cupNames: { name: string; tier: 'Major' | 'Masters' | 'Showdown' | 'Brawl' | 'Open'; total: number; prize: number }[] =
          t.division === 1
            ? [
                { name: 'ApexCS Masters Cup (Temp. 0)', tier: 'Masters', total: 16, prize: 90000 },
                { name: 'Global Showdown Invitational (Temp. 0)', tier: 'Showdown', total: 16, prize: 42000 },
                { name: 'ApexCS Major Championship (Temp. 0)', tier: 'Major', total: 16, prize: 220000 },
                { name: 'Elite Masters Series (Temp. 0)', tier: 'Masters', total: 16, prize: 85000 },
              ]
            : t.division <= 3
            ? [
                { name: 'Showdown Challenger Series (Temp. 0)', tier: 'Showdown', total: 16, prize: 32000 },
                { name: 'Brawl Double-Elim Cup (Temp. 0)', tier: 'Brawl', total: 8, prize: 18000 },
              ]
            : [
                { name: 'Open Circuit Cup (Temp. 0)', tier: 'Open', total: 8, prize: 9500 },
                { name: 'Brawl Qualifying Cup (Temp. 0)', tier: 'Brawl', total: 8, prize: 14000 },
              ];

        for (let k = 0; k < missingTitles; k++) {
          const tpl = cupNames[k % cupNames.length];
          t.tournamentHistory.push({
            tournamentId: `hist_s0_title_${t.id}_${k}`,
            tournamentName: tpl.name,
            tier: tpl.tier,
            seasonNumber: 0,
            placement: 1,
            placementLabel: '1º (Campeão)',
            totalTeams: tpl.total,
            isTitle: true,
            prizeWon: tpl.prize,
            finishedAt: baseTime - (k + 1) * 86400000,
          });
        }

        // Add one cup participation placement if team has only 1 entry
        if (t.tournamentHistory.length < 2) {
          const cupTier: 'Masters' | 'Showdown' | 'Brawl' | 'Open' =
            t.division === 1 ? 'Masters' : t.division === 2 ? 'Showdown' : t.division <= 4 ? 'Brawl' : 'Open';
          const totalTeams = cupTier === 'Masters' || cupTier === 'Showdown' ? 16 : 8;
          const placeOptions =
            totalTeams === 16
              ? [
                  { p: 2, label: '2º (Vice-Campeão)' },
                  { p: 3, label: '3º–4º' },
                  { p: 5, label: '5º–8º' },
                  { p: 9, label: '9º–12º' },
                ]
              : [
                  { p: 2, label: '2º (Vice-Campeão)' },
                  { p: 3, label: '3º' },
                  { p: 5, label: '5º–6º' },
                  { p: 7, label: '7º–8º' },
                ];
          const chosen = placeOptions[idx % placeOptions.length];
          t.tournamentHistory.push({
            tournamentId: `hist_s0_cup_${t.id}`,
            tournamentName:
              cupTier === 'Masters'
                ? 'ApexCS Masters Cup (Temp. 0)'
                : cupTier === 'Showdown'
                ? 'Global Showdown (Temp. 0)'
                : cupTier === 'Brawl'
                ? 'Brawl Double-Elim Cup (Temp. 0)'
                : 'Open Circuit Cup (Temp. 0)',
            tier: cupTier,
            seasonNumber: 0,
            placement: chosen.p,
            placementLabel: chosen.label,
            totalTeams,
            isTitle: false,
            prizeWon: chosen.p === 2 ? 18000 : chosen.p === 3 ? 8500 : 0,
            finishedAt: baseTime - 86400000 * 2,
          });
        }

        t.tournamentHistory.sort((a, b) => b.finishedAt - a.finishedAt);
        t.titlesWon = Math.max(t.titlesWon, t.tournamentHistory.filter((r) => r.isTitle).length);
      });
    }
  }

  private upgradeWorldToV2(now: number) {
    const hasDoubleElimBrawl = Object.values(this.world.tournaments).some(
      (t) => t.tier === 'Brawl' && t.format === 'DoubleElim' && t.status !== 'finished'
    );
    if (!hasDoubleElimBrawl) {
      this.spawnOpenOrBrawlCup('Brawl', now - 2 * 60 * 1000, true);
    }
    const has16SwissShowdown = Object.values(this.world.tournaments).some(
      (t) => t.tier === 'Showdown' && (t.winsToQualify ?? 2) >= 3 && t.status !== 'finished'
    );
    if (!has16SwissShowdown) {
      this.spawnShowdownOrMasters('Showdown', now - 90 * 1000, true);
    }
    const has16Masters = Object.values(this.world.tournaments).some(
      (t) => t.tier === 'Masters' && (t.winsToQualify ?? 2) >= 3 && t.status !== 'finished'
    );
    if (!has16Masters) {
      this.spawnShowdownOrMasters('Masters', now + 18 * 60 * 1000, false);
    }
  }

  private upgradeWorldToV3(now: number) {
    for (const t of Object.values(this.world.teams)) {
      this.ensureTeamCompetitiveFields(t);
    }
    for (const p of Object.values(this.world.players)) {
      if (!p.gear) {
        p.gear = createDefaultGear(p.overall);
      }
    }
    if (!this.world.auctions) {
      this.world.auctions = [];
    }
    this.ensureLiveAuctions(now);
  }

  private ensureTeamCompetitiveFields(t: Team) {
    if (!t.hq) t.hq = createDefaultHQ(t.division, t.isHuman);
    if (!t.staff) t.staff = createDefaultStaff(t.division, t.isHuman);
    if (!t.rivalries) t.rivalries = {};
    if (!t.tactics.preMatchStance) t.tactics.preMatchStance = pick(PRE_MATCH_STANCES);
    if (!t.tactics.ctFocus) t.tactics.ctFocus = pick(CT_FOCUSES);
    if (!t.tactics.trFocus) t.tactics.trFocus = pick(TR_FOCUSES);
    if (!t.tactics.vetoPickPriority) t.tactics.vetoPickPriority = t.tactics.mapFocus;
    if (!t.tactics.vetoBanPriority) {
      const sortedWeak = [...OFFICIAL_MAPS].sort(
        (m1, m2) => (t.mapMastery[m1] ?? 65) - (t.mapMastery[m2] ?? 65)
      );
      t.tactics.vetoBanPriority = sortedWeak[0];
    }
  }

  private saveSync(state: PersistentWorld = this.world) {
    this.publicSnapshotCache = null;
    if (this.skipDiskWrite) {
      this.dirty = false;
      return;
    }
    try {
      const dir = path.dirname(this.stateFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmp = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, this.stateFile);
      this.lastSaveAt = Date.now();
      this.dirty = false;
    } catch (err) {
      console.error('Error saving world state synchronously:', err);
    }
  }

  private saveNow(_state: PersistentWorld = this.world) {
    this.publicSnapshotCache = null;
    if (this.skipDiskWrite) {
      this.dirty = false;
      return;
    }
    this.dirty = true;
    if (this.saveDebounceTimer) return;
    const elapsed = Date.now() - this.lastSaveAt;
    const delayMs = elapsed >= 5000 ? 350 : 2500;
    this.saveDebounceTimer = setTimeout(() => {
      this.saveDebounceTimer = null;
      void this.flushSaveAsync();
    }, delayMs);
    this.saveDebounceTimer.unref();
  }

  private async flushSaveAsync() {
    if (this.skipDiskWrite) {
      this.dirty = false;
      return;
    }
    if (this.isSaving) {
      this.pendingSave = true;
      return;
    }
    this.isSaving = true;
    this.pendingSave = false;
    try {
      const dir = path.dirname(this.stateFile);
      await fs.promises.mkdir(dir, { recursive: true });
      const tmp = `${this.stateFile}.tmp`;
      const payload = JSON.stringify(this.world);
      await fs.promises.writeFile(tmp, payload);
      await fs.promises.rename(tmp, this.stateFile);
      this.lastSaveAt = Date.now();
      this.dirty = false;
    } catch (err) {
      console.error('Error saving world state asynchronously:', err);
    } finally {
      this.isSaving = false;
      if (this.pendingSave) {
        this.pendingSave = false;
        this.saveNow();
      }
    }
  }

  private pruneWorldState(now: number, force = false): boolean {
    if (!force && now - this.lastPruneAt < 5 * 60 * 1000) return false;
    this.lastPruneAt = now;
    let changed = false;

    // 1. Prune very old finished tournaments (keep all active + 12 newest finished + latest finished of each noble tier)
    const allTours = Object.values(this.world.tournaments);
    const finishedTours = allTours
      .filter((t) => t.status === 'finished')
      .sort((a, b) => (b.finishedAt ?? b.scheduledAt) - (a.finishedAt ?? a.scheduledAt));

    const keepTourIds = new Set<string>();
    for (const t of allTours) {
      if (t.status !== 'finished') keepTourIds.add(t.id);
    }
    const seenNobleTiers = new Set<string>();
    for (const t of finishedTours) {
      if (
        (t.tier === 'Major' ||
          t.tier === 'RMR' ||
          t.tier === 'Masters' ||
          t.tier === 'Regional' ||
          t.tier === 'Relegation') &&
        !seenNobleTiers.has(t.tier)
      ) {
        seenNobleTiers.add(t.tier);
        keepTourIds.add(t.id);
      }
    }
    for (const t of finishedTours.slice(0, 12)) {
      keepTourIds.add(t.id);
    }
    for (const t of finishedTours) {
      if (!keepTourIds.has(t.id)) {
        delete this.world.tournaments[t.id];
        changed = true;
      }
    }

    // 2. Collect match IDs referenced by any retained tournament so brackets never break
    const protectedMatchIds = new Set<string>();
    for (const t of Object.values(this.world.tournaments)) {
      for (const br of t.brackets) {
        for (const mid of br.matchIds) protectedMatchIds.add(mid);
      }
      if (t.bracketSlots) {
        for (const sl of t.bracketSlots) {
          if (sl.matchId) protectedMatchIds.add(sl.matchId);
        }
      }
    }

    // 3. Trim roundLogs on older finished matches (keep full roundLogs on 30 newest finished matches) & delete very old finished matches (> 180)
    const finishedMatches = Object.values(this.world.matches)
      .filter((m) => m.status === 'finished')
      .sort((a, b) => (b.finishedAt ?? b.scheduledAt) - (a.finishedAt ?? a.scheduledAt));

    finishedMatches.forEach((m, idx) => {
      if (idx >= 30 && m.roundLogs && m.roundLogs.length > 0) {
        m.roundLogs = [];
        changed = true;
      }
      if (idx >= 180 && !protectedMatchIds.has(m.id)) {
        delete this.world.matches[m.id];
        changed = true;
      }
    });

    // 4. Prune expired/old transfer offers (keep all active + 60 newest closed)
    if (Array.isArray(this.world.transferOffers) && this.world.transferOffers.length > 0) {
      const activeOffers: TransferOffer[] = [];
      const closedOffers: TransferOffer[] = [];
      for (const off of this.world.transferOffers) {
        if ((off.status === 'pending' || off.status === 'countered') && off.expiresAt <= now) {
          off.status = 'expired';
          changed = true;
        }
        if (off.status === 'pending' || off.status === 'countered') {
          activeOffers.push(off);
        } else {
          closedOffers.push(off);
        }
      }
      if (closedOffers.length > 60) {
        closedOffers.sort((a, b) => b.createdAt - a.createdAt);
        this.world.transferOffers = [...activeOffers, ...closedOffers.slice(0, 60)];
        changed = true;
      }
    }

    // 5. Prune closed auctions (keep all active + 12 newest closed)
    if (Array.isArray(this.world.auctions) && this.world.auctions.length > 20) {
      const activeAuc = this.world.auctions.filter((a) => a.status === 'active');
      const closedAuc = this.world.auctions
        .filter((a) => a.status !== 'active')
        .sort((a, b) => b.endsAt - a.endsAt)
        .slice(0, 12);
      if (activeAuc.length + closedAuc.length < this.world.auctions.length) {
        this.world.auctions = [...activeAuc, ...closedAuc];
        changed = true;
      }
    }

    // 6. Cap news, adminLogs, directMessages, and team sub-arrays (duos, notifications, tournamentHistory)
    if (this.world.news.length > 50) {
      this.world.news = this.world.news.slice(0, 50);
      changed = true;
    }
    if (this.world.adminLogs && this.world.adminLogs.length > 80) {
      this.world.adminLogs = this.world.adminLogs.slice(0, 80);
      changed = true;
    }
    if (this.world.directMessages && this.world.directMessages.length > 250) {
      this.world.directMessages = this.world.directMessages
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 250);
      changed = true;
    }

    const rosterIdsByTeam = new Map<string, Set<string>>();
    for (const pl of Object.values(this.world.players)) {
      if (!pl.teamId) continue;
      let set = rosterIdsByTeam.get(pl.teamId);
      if (!set) {
        set = new Set<string>();
        rosterIdsByTeam.set(pl.teamId, set);
      }
      set.add(pl.id);
    }

    if (this.world.notificationsByTeam) {
      for (const tid of Object.keys(this.world.notificationsByTeam)) {
        const list = this.world.notificationsByTeam[tid];
        if (Array.isArray(list) && list.length > 35) {
          this.world.notificationsByTeam[tid] = list.slice(0, 35);
          changed = true;
        }
      }
    }

    for (const team of Object.values(this.world.teams)) {
      if (team.tournamentHistory && team.tournamentHistory.length > 40) {
        team.tournamentHistory = team.tournamentHistory.slice(0, 40);
        changed = true;
      }
      if (team.duos && team.duos.length > 20) {
        const currentIds = rosterIdsByTeam.get(team.id) ?? new Set<string>();
        const activeDuos = team.duos.filter(
          (d) => currentIds.has(d.playerAId) && currentIds.has(d.playerBId)
        );
        const historicDuos = team.duos
          .filter((d) => !(currentIds.has(d.playerAId) && currentIds.has(d.playerBId)))
          .sort((a, b) => b.matchesTogether - a.matchesTogether)
          .slice(0, 10);
        const merged = [...activeDuos, ...historicDuos].slice(0, 30);
        if (merged.length < team.duos.length) {
          team.duos = merged;
          changed = true;
        }
      }
    }

    if (changed) {
      this.dirty = true;
      this.publicSnapshotCache = null;
    }
    return changed;
  }

  private bootstrapWorld(now: number): PersistentWorld {
    const teams: Record<string, Team> = {};
    const players: Record<string, Player> = {};
    const tournaments: Record<string, Tournament> = {};
    const matches: Record<string, Match> = {};
    const news: NewsItem[] = [];

    const divBases = [
      { div: 1, vrs: 1850, ovr: 86, cash: 550000 },
      { div: 2, vrs: 1470, ovr: 79, cash: 320000 },
      { div: 3, vrs: 1230, ovr: 74, cash: 220000 },
      { div: 4, vrs: 1030, ovr: 69, cash: 165000 },
      { div: 5, vrs: 830, ovr: 64, cash: 125000 },
    ];

    TEAM_TEMPLATES.slice(0, 80).forEach((tpl, idx) => {
      const divIndex = Math.floor(idx / 16);
      const posInDiv = idx % 16;
      const cfg = divBases[divIndex];
      const teamId = `team_${tpl.tag.toLowerCase()}`;
      const vrs = cfg.vrs + (15 - posInDiv) * 14 + randInt(-8, 12);

      const team: Team = {
        id: teamId,
        name: tpl.name,
        tag: tpl.tag.slice(0, 5),
        region: tpl.region,
        primaryColor: tpl.primary,
        secondaryColor: tpl.secondary,
        emblemStyle: idx % 12,
        isHuman: false,
        ownerUid: null,
        managerName: `Coach ${pick(LAST_NAMES)}`,
        division: cfg.div,
        divisionPoints: 0,
        divisionPlayed: 0,
        divisionWins: 0,
        divisionLosses: 0,
        divisionRoundsWon: 0,
        divisionRoundsLost: 0,
        vrsPoints: vrs,
        vrsRank: idx + 1,
        vrsDelta: randInt(-12, 18),
        vrsHistory: Array.from({ length: 7 }, (_, i) => vrs - (6 - i) * randInt(-8, 10)),
        cash: cfg.cash + randInt(0, 80000),
        chemistry: randInt(72, 92),
        mapMastery: createMapMastery(cfg.ovr - 4),
        tactics: {
          style: pick(['Equilibrado', 'Execute Rápido', 'Default Controlado', 'Retake Coordenado', 'Double AWP']),
          aggression: randInt(38, 76),
          mapFocus: pick(OFFICIAL_MAPS),
          trainingFocus: pick(['Mira & Reflexo', 'Utilitários & Execuções', 'Noção & Demo Review']),
          lastTrainedAt: now,
          preMatchStance: pick(PRE_MATCH_STANCES),
          ctFocus: pick(CT_FOCUSES),
          trFocus: pick(TR_FOCUSES),
          vetoPickPriority: pick(OFFICIAL_MAPS),
          vetoBanPriority: pick(OFFICIAL_MAPS),
        },
        academyPipeline: [],
        activeSponsor: null,
        weeklyMatchesPlayed: 0,
        weeklyWins: 0,
        titlesWon: cfg.div === 1 ? randInt(1, 5) : randInt(0, 2),
        tournamentHistory: [],
        gearInventory: [],
        createdAt: now - 86400000 * 14,
        hq: createDefaultHQ(cfg.div, false),
        staff: createDefaultStaff(cfg.div, false),
        rivalries: {},
      };
      this.ensureTeamCompetitiveFields(team);
      teams[teamId] = team;

      // 5 starters (one of each role) + 3 bench (8 athletes for rotation)
      ROLES.forEach((role) => {
        const pl = createPlayer({
          baseOvr: cfg.ovr + randInt(-2, 3),
          role,
          teamId,
          isStarter: true,
        });
        players[pl.id] = pl;
      });
      const benchCount = cfg.div <= 2 ? 4 : 3;
      for (let b = 0; b < benchCount; b++) {
        const pl = createPlayer({
          baseOvr: cfg.ovr - randInt(2, 5),
          role: pick(ROLES),
          teamId,
          isStarter: false,
        });
        players[pl.id] = pl;
      }
    });

    // Seed 36 Free Agents & Market Players (including 2 coveted Wonderkid gems!)
    for (let i = 0; i < 36; i++) {
      const isGem = i < 2;
      const ovr = isGem ? randInt(79, 83) : randInt(58, 88);
      const pl = createPlayer({
        baseOvr: ovr,
        role: pick(ROLES),
        teamId: null,
        isStarter: false,
        isWonderkid: isGem,
        age: isGem ? randInt(16, 18) : undefined,
      });
      players[pl.id] = pl;
    }

    const seasonStartedAt = now - 20 * 60 * 60 * 1000; // 20h into season 1 so season feels alive immediately
    const seasonEndsAt = computeAlignedSeasonEndsAt(seasonStartedAt);
    const { regionalCupsScheduledAt, rmrScheduledAt, majorScheduledAt } = computeSeasonMajorDates(
      seasonStartedAt,
      seasonEndsAt,
      now
    );

    this.seedPriorSeasonHistories(teams, now);

    const world: PersistentWorld = {
      version: 8,
      lastTickAt: now,
      lastMarketTickAt: now,
      lastScheduleCheckAt: now,
      lastDailyCupDateKey: {},
      circuitCycleNumber: 1,
      nextCircuitCycleAt: null,
      divisionCycles: {
        1: { cycleNumber: 1, nextCycleAt: null, lastGroupAIds: [] },
        2: { cycleNumber: 1, nextCycleAt: null, lastGroupAIds: [] },
        3: { cycleNumber: 1, nextCycleAt: null, lastGroupAIds: [] },
        4: { cycleNumber: 1, nextCycleAt: null, lastGroupAIds: [] },
        5: { cycleNumber: 1, nextCycleAt: null, lastGroupAIds: [] },
      },
      seasonNumber: 1,
      seasonStartedAt,
      seasonEndsAt,
      majorDirector: {
        status: 'evaluating',
        regionalCupsScheduledAt,
        regionalCupsSpawnedSeason: null,
        rmrScheduledAt,
        scheduledAt: majorScheduledAt,
        tournamentId: null,
        rmrTournamentId: null,
        stabilityScore: 76,
        seasonProgressPct: 12,
        rationale: `Vagas do Major via Ranking Regional VRS (6 Américas · 4 Europa · 2 Ásia/Oceania + 4 do RMR). Todo dia (exceto RMR/Major): Masters às 21:00 BRT seguido das Copas Regionais às 22:15 BRT. RMR em ${getBrtParts(rmrScheduledAt).label} e Major em ${getBrtParts(majorScheduledAt).label}.`,
        invitedTeamIds: [],
      },
      cities: createInitialCityStates(now),
      solidarityFundPool: 0,
      teams,
      players,
      tournaments,
      matches,
      auctions: [],
      news,
      hallOfFame: [
        {
          seasonNumber: 0,
          endedAt: seasonStartedAt,
          div1ChampionId: 'team_fura',
          div1ChampionName: 'Fúria Austral',
          div1ChampionTag: 'FURA',
          majorChampionId: 'team_nrdk',
          majorChampionName: 'Nordik Five',
          majorChampionTag: 'NRDK',
          mvpNickname: 'kscerato99',
          mvpTeamTag: 'FURA',
          mvpRating: 1.31,
          promotions: [
            { teamName: 'Ouro Preto CS', fromDiv: 2, toDiv: 1 },
            { teamName: 'Titan Protocol', fromDiv: 2, toDiv: 1 },
          ],
          relegations: [
            { teamName: 'Paulista Squad', fromDiv: 1, toDiv: 2 },
            { teamName: 'Boreal Rush', fromDiv: 1, toDiv: 2 },
          ],
        },
      ],
    };

    this.world = world;
    this.recomputeVrsRanks();

    // Launch Division Stages across all 5 divisions (Zona A + Zona B + Parallel Gold/Silver Playoffs)
    this.spawnDivisionCircuitCycle(now, true);
    this.ensureLiveAuctions(now);

    // Seed live matches in progress so user immediately sees ticking MR12 matches
    this.seedInitialLiveMatches(now);

    // Initial News Headlines
    this.pushNews(
      'TEMPORADA',
      'Temporada 1 aberta: Etapas de Divisão (Zona A & B) com pontuação OT nas 5 Divisões!',
      'Os 80 clubes disputam 8 rodadas (7 intra-zona + Clássicos Interzonais, 3/2/1/0 pts) e Playoffs Chave Ouro & Prata o dia todo, além de Relegation às 19:30 BRT, Masters às 21:00 BRT e Copas Regionais às 22:15 BRT.',
      []
    );
    this.pushNews(
      'MAJOR',
      `Calendário oficial definido: Masters 21h → Regionais 22h15 (diário) · RMR ${getBrtParts(rmrScheduledAt).label} · Major ${getBrtParts(majorScheduledAt).label}`,
      'Elencos comportam até 10 atletas para rotatividade entre Etapas de Divisão, Masters e Copas Regionais diárias (pausadas nos dias de RMR e Major)!',
      Object.values(this.world.teams)
        .filter((t) => t.vrsRank <= 4)
        .map((t) => t.id)
    );

    return this.world;
  }

  private pushNews(
    category: NewsItem['category'],
    headline: string,
    body: string,
    relatedTeamIds: string[],
    timestamp = Date.now()
  ) {
    this.world.news.unshift({
      id: uid('news'),
      category,
      headline,
      body,
      timestamp,
      relatedTeamIds,
    });
    if (this.world.news.length > 50) {
      this.world.news = this.world.news.slice(0, 50);
    }
  }

  private recomputeVrsRanks() {
    const sorted = Object.values(this.world.teams).sort(
      (a, b) =>
        b.vrsPoints - a.vrsPoints ||
        a.division - b.division ||
        b.divisionPoints - a.divisionPoints ||
        a.name.localeCompare(b.name)
    );
    sorted.forEach((team, idx) => {
      team.vrsRank = idx + 1;
    });
  }

  private createDivisionLeague(div: number, now: number) {
    const divTeams = Object.values(this.world.teams)
      .filter((t) => t.division === div)
      .sort((a, b) => b.vrsPoints - a.vrsPoints);
    if (divTeams.length < 2) return;

    const tourId = uid(`div${div}`);
    const ids = divTeams.map((t) => t.id);
    const rounds = this.generateRoundRobin(ids);
    const prizeMap = [0, 350000, 180000, 95000, 50000, 25000];

    const tournament: Tournament = {
      id: tourId,
      name: `Liga Divisão ${div} — Temporada ${this.world.seasonNumber}`,
      tier: 'Divisão',
      format: 'RoundRobin',
      matchFormat: 'MD1',
      status: 'live',
      divisionFilter: div,
      maxTeams: 16,
      prizePool: prizeMap[div] ?? 25000,
      scheduledAt: this.world.seasonStartedAt,
      startedAt: this.world.seasonStartedAt,
      finishedAt: null,
      participantIds: ids,
      swissTable: [],
      swissRound: 0,
      brackets: [],
      winnerId: null,
      description: `Campeonato de pontos corridos com 16 equipes. Vitória = 3 pts. Top 2 sobem, 2 piores caem ao fim da temporada de 7 dias.`,
    };

    const totalLeagueSpan = Math.max(60 * 60 * 1000, this.world.seasonEndsAt - now - 4 * 60 * 60 * 1000);
    const stepMs = totalLeagueSpan / Math.max(1, rounds.length);

    rounds.forEach((pairings, rIdx) => {
      const roundMatchIds: string[] = [];
      // Round 0 is slightly in past/completed, Round 1 starts soon, etc.
      const scheduledAt =
        rIdx === 0
          ? now - 25 * 60 * 1000
          : rIdx === 1
          ? now + 4 * 60 * 1000
          : now + Math.round(rIdx * stepMs);

      pairings.forEach(([aId, bId]) => {
        const match = this.buildMatchObject({
          tournamentId: tourId,
          tournamentName: tournament.name,
          tournamentTier: 'Divisão',
          stageLabel: `Rodada ${rIdx + 1}/15`,
          format: 'MD1',
          teamAId: aId,
          teamBId: bId,
          scheduledAt,
        });
        // Simulate Round 0 immediately so standings table starts populated!
        if (rIdx === 0) {
          this.fastResolveMatchOnInit(match);
        }
        this.world.matches[match.id] = match;
        roundMatchIds.push(match.id);
      });

      tournament.brackets.push({
        name: `Rodada ${rIdx + 1}`,
        matchIds: roundMatchIds,
      });
    });

    this.world.tournaments[tourId] = tournament;
  }

  private generateRoundRobin(teamIds: string[]): [string, string][][] {
    const list = [...teamIds];
    if (list.length % 2 !== 0) list.push('BYE');
    const n = list.length;
    const rounds: [string, string][][] = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs: [string, string][] = [];
      for (let i = 0; i < n / 2; i++) {
        const t1 = list[i];
        const t2 = list[n - 1 - i];
        if (t1 !== 'BYE' && t2 !== 'BYE') {
          pairs.push(r % 2 === 0 ? [t1, t2] : [t2, t1]);
        }
      }
      rounds.push(pairs);
      // Rotate keeping index 0 fixed
      const last = list.pop()!;
      list.splice(1, 0, last);
    }
    return rounds;
  }

  private getTeamStarters(teamId: string): Player[] {
    const all = Object.values(this.world.players).filter((p) => p.teamId === teamId);
    const starters = all.filter((p) => p.isStarter);
    if (starters.length >= 5) return starters.slice(0, 5);
    const bench = all.filter((p) => !p.isStarter);
    return [...starters, ...bench].slice(0, 5);
  }

  private runAutoVeto(teamA: Team, teamB: Team, format: 'MD1' | 'MD3'): {
    vetoLog: VetoStep[];
    maps: MatchMapState[];
  } {
    const pool = [...OFFICIAL_MAPS];
    const sortedA = [...pool].sort((m1, m2) => (teamA.mapMastery[m2] ?? 65) - (teamA.mapMastery[m1] ?? 65));
    const sortedB = [...pool].sort((m1, m2) => (teamB.mapMastery[m2] ?? 65) - (teamB.mapMastery[m1] ?? 65));

    const remaining = new Set<CSMap>(pool);
    const vetoLog: VetoStep[] = [];
    const pickedMaps: { mapName: CSMap; pickedBy: string | 'Decider' }[] = [];

    const chooseBanFor = (actor: Team, opp: Team, prefOrder: CSMap[]): CSMap => {
      const analystLvl = (actor.staff?.analystLevel ?? 0) + Math.floor((actor.hq?.warRoom ?? 0) / 2);
      if (actor.tactics.vetoBanPriority && remaining.has(actor.tactics.vetoBanPriority)) {
        return actor.tactics.vetoBanPriority;
      }
      // Smart analyst counter-ban: ban opponent's #1 map if analyst present
      if (analystLvl >= 1) {
        const oppBest = [...OFFICIAL_MAPS].sort(
          (m1, m2) => (opp.mapMastery[m2] ?? 65) - (opp.mapMastery[m1] ?? 65)
        );
        for (const m of oppBest) {
          if (remaining.has(m) && (opp.mapMastery[m] ?? 65) - (actor.mapMastery[m] ?? 65) >= 6) {
            return m;
          }
        }
      }
      for (let i = prefOrder.length - 1; i >= 0; i--) {
        if (remaining.has(prefOrder[i])) return prefOrder[i];
      }
      return Array.from(remaining)[0];
    };

    const choosePickFor = (actor: Team, prefOrder: CSMap[]): CSMap => {
      if (actor.tactics.vetoPickPriority && remaining.has(actor.tactics.vetoPickPriority)) {
        return actor.tactics.vetoPickPriority;
      }
      if (actor.tactics.mapFocus && remaining.has(actor.tactics.mapFocus)) {
        return actor.tactics.mapFocus;
      }
      for (let i = 0; i < prefOrder.length; i++) {
        if (remaining.has(prefOrder[i])) return prefOrder[i];
      }
      return Array.from(remaining)[0];
    };

    if (format === 'MD1') {
      for (let s = 1; s <= 6; s++) {
        const actor = s % 2 === 1 ? teamA : teamB;
        const opp = s % 2 === 1 ? teamB : teamA;
        const map = chooseBanFor(actor, opp, s % 2 === 1 ? sortedA : sortedB);
        remaining.delete(map);
        vetoLog.push({ step: s, teamId: actor.id, teamTag: actor.tag, action: 'ban', map });
      }
      const decider = Array.from(remaining)[0];
      vetoLog.push({ step: 7, teamId: 'SERVER', teamTag: 'DEC', action: 'decider', map: decider });
      pickedMaps.push({ mapName: decider, pickedBy: 'Decider' });
    } else {
      // MD3: Ban A, Ban B, Pick A, Pick B, Ban A, Ban B, Decider
      const b1 = chooseBanFor(teamA, teamB, sortedA);
      remaining.delete(b1);
      vetoLog.push({ step: 1, teamId: teamA.id, teamTag: teamA.tag, action: 'ban', map: b1 });

      const b2 = chooseBanFor(teamB, teamA, sortedB);
      remaining.delete(b2);
      vetoLog.push({ step: 2, teamId: teamB.id, teamTag: teamB.tag, action: 'ban', map: b2 });

      const p1 = choosePickFor(teamA, sortedA);
      remaining.delete(p1);
      vetoLog.push({ step: 3, teamId: teamA.id, teamTag: teamA.tag, action: 'pick', map: p1 });
      pickedMaps.push({ mapName: p1, pickedBy: teamA.id });

      const p2 = choosePickFor(teamB, sortedB);
      remaining.delete(p2);
      vetoLog.push({ step: 4, teamId: teamB.id, teamTag: teamB.tag, action: 'pick', map: p2 });
      pickedMaps.push({ mapName: p2, pickedBy: teamB.id });

      const b3 = chooseBanFor(teamA, teamB, sortedA);
      remaining.delete(b3);
      vetoLog.push({ step: 5, teamId: teamA.id, teamTag: teamA.tag, action: 'ban', map: b3 });

      const b4 = chooseBanFor(teamB, teamA, sortedB);
      remaining.delete(b4);
      vetoLog.push({ step: 6, teamId: teamB.id, teamTag: teamB.tag, action: 'ban', map: b4 });

      const decider = Array.from(remaining)[0];
      vetoLog.push({ step: 7, teamId: 'SERVER', teamTag: 'DEC', action: 'decider', map: decider });
      pickedMaps.push({ mapName: decider, pickedBy: 'Decider' });
    }

    const maps: MatchMapState[] = pickedMaps.map((pm, idx) => ({
      mapName: pm.mapName,
      pickedByTeamId: pm.pickedBy,
      scoreA: 0,
      scoreB: 0,
      currentRound: 0,
      sideA: idx % 2 === 0 ? 'CT' : 'TR',
      economyA: 800,
      economyB: 800,
      lossStreakA: 0,
      lossStreakB: 0,
      overtimeCount: 0,
      status: 'pending',
      winnerId: null,
    }));

    return { vetoLog, maps };
  }

  private buildMatchObject(params: {
    tournamentId: string;
    tournamentName: string;
    tournamentTier: TournamentTier;
    stageLabel: string;
    format: 'MD1' | 'MD3';
    teamAId: string;
    teamBId: string;
    scheduledAt: number;
    forcedMap?: CSMap;
  }): Match {
    const teamA = this.world.teams[params.teamAId];
    const teamB = this.world.teams[params.teamBId];
    const auto = this.runAutoVeto(teamA, teamB, params.format);
    const vetoLog = params.forcedMap
      ? [{ step: 1, teamId: 'SERVER', teamTag: 'SCRIM', action: 'decider' as const, map: params.forcedMap }]
      : auto.vetoLog;
    const maps: MatchMapState[] = params.forcedMap
      ? [
          {
            mapName: params.forcedMap,
            pickedByTeamId: 'Decider',
            scoreA: 0,
            scoreB: 0,
            currentRound: 0,
            sideA: 'CT',
            economyA: 800,
            economyB: 800,
            lossStreakA: 0,
            lossStreakB: 0,
            overtimeCount: 0,
            status: 'pending',
            winnerId: null,
          },
        ]
      : auto.maps;

    const playerStats: Record<string, PlayerMatchStat> = {};
    [...this.getTeamStarters(params.teamAId), ...this.getTeamStarters(params.teamBId)].forEach((pl) => {
      playerStats[pl.id] = {
        playerId: pl.id,
        nickname: pl.nickname,
        teamId: pl.teamId!,
        role: pl.role,
        kills: 0,
        deaths: 0,
        assists: 0,
        damage: 0,
        adr: 0,
        hsCount: 0,
        firstKills: 0,
        clutchesWon: 0,
        rating: 1.0,
      };
    });

    const rivalryScore = Math.max(
      teamA.rivalries?.[teamB.id] ?? 0,
      teamB.rivalries?.[teamA.id] ?? 0
    );
    const isLanStage =
      (params.tournamentTier === 'Major' ||
        params.tournamentTier === 'Masters' ||
        params.tournamentTier === 'Showdown' ||
        params.tournamentTier === 'RMR') &&
      (params.stageLabel.includes('Winner') ||
        params.stageLabel.includes('Lower') ||
        params.stageLabel.includes('Final') ||
        params.stageLabel.includes('Quartas') ||
        params.stageLabel.includes('Semifinal'));

    return {
      id: uid('m'),
      tournamentId: params.tournamentId,
      tournamentName: params.tournamentName,
      tournamentTier: params.tournamentTier,
      stageLabel: params.stageLabel,
      format: params.format,
      teamAId: params.teamAId,
      teamBId: params.teamBId,
      status: 'scheduled',
      scheduledAt: params.scheduledAt,
      startedAt: null,
      finishedAt: null,
      lastRoundAt: null,
      vetoLog,
      maps,
      currentMapIndex: 0,
      mapsWonA: 0,
      mapsWonB: 0,
      winnerId: null,
      vrsDeltaA: 0,
      vrsDeltaB: 0,
      isRivalry: rivalryScore >= 40,
      isLanStage,
      stanceA: teamA.tactics.preMatchStance ?? 'Padrão',
      stanceB: teamB.tactics.preMatchStance ?? 'Padrão',
      roundLogs: [],
      playerStats,
    };
  }

  private fastResolveMatchOnInit(match: Match) {
    match.status = 'live';
    match.startedAt = match.scheduledAt;
    match.lastRoundAt = match.scheduledAt;
    match.maps[0].status = 'live';
    let safety = 0;
    while (match.status === 'live' && safety < 180) {
      this.simulateSingleRound(match, match.scheduledAt + safety * ROUND_DURATION_MS);
      safety++;
    }
  }

  private classifyBuy(economy: number, roundInHalf: number, isOt: boolean): BuyType {
    if (!isOt && roundInHalf === 1) return 'Pistol';
    if (economy >= 4100) return 'Armado Completo';
    if (economy >= 2850) return 'Meia-Compra';
    if (economy >= 1850) return 'Forçado';
    return 'Eco';
  }

  private buyMultiplier(buy: BuyType): number {
    switch (buy) {
      case 'Armado Completo':
        return 1.15;
      case 'Meia-Compra':
        return 0.96;
      case 'Forçado':
        return 0.87;
      case 'Eco':
        return 0.66;
      case 'Pistol':
        return 1.0;
    }
  }

  private simulateSingleRound(match: Match, roundTimestamp: number) {
    if (match.status !== 'live') return;
    const mapState = match.maps[match.currentMapIndex];
    if (!mapState) return;
    if (mapState.status === 'pending') mapState.status = 'live';

    const teamA = this.world.teams[match.teamAId];
    const teamB = this.world.teams[match.teamBId];
    if (!teamA || !teamB) return;

    const nextRoundNum = mapState.currentRound + 1;
    const isOt = mapState.scoreA >= 12 && mapState.scoreB >= 12;

    // Handle halftimes & OT transitions
    if (nextRoundNum === 13) {
      mapState.sideA = mapState.sideA === 'CT' ? 'TR' : 'CT';
      mapState.economyA = 800;
      mapState.economyB = 800;
      mapState.lossStreakA = 0;
      mapState.lossStreakB = 0;
    } else if (isOt && (nextRoundNum - 25) % 3 === 0) {
      if ((nextRoundNum - 25) % 6 === 0) {
        mapState.overtimeCount += 1;
      }
      mapState.sideA = mapState.sideA === 'CT' ? 'TR' : 'CT';
      mapState.economyA = 10000;
      mapState.economyB = 10000;
      mapState.lossStreakA = 0;
      mapState.lossStreakB = 0;
    } else if (nextRoundNum === 25 && mapState.scoreA === 12 && mapState.scoreB === 12) {
      mapState.overtimeCount = 1;
      mapState.economyA = 10000;
      mapState.economyB = 10000;
      mapState.lossStreakA = 0;
      mapState.lossStreakB = 0;
    }

    const roundInHalf =
      nextRoundNum <= 12
        ? nextRoundNum
        : nextRoundNum <= 24
        ? nextRoundNum - 12
        : ((nextRoundNum - 25) % 3) + 1;

    const buyA = this.classifyBuy(mapState.economyA, roundInHalf, isOt);
    const buyB = this.classifyBuy(mapState.economyB, roundInHalf, isOt);

    const startersA = this.getTeamStarters(teamA.id);
    const startersB = this.getTeamStarters(teamB.id);

    // Initialize timeout fields if missing (backward compatibility)
    if (typeof mapState.timeoutsLeftA !== 'number') mapState.timeoutsLeftA = 3;
    if (typeof mapState.timeoutsLeftB !== 'number') mapState.timeoutsLeftB = 3;
    if (typeof mapState.timeoutBoostRoundsA !== 'number') mapState.timeoutBoostRoundsA = 0;
    if (typeof mapState.timeoutBoostRoundsB !== 'number') mapState.timeoutBoostRoundsB = 0;
    if (typeof mapState.consecutiveLossesA !== 'number') mapState.consecutiveLossesA = 0;
    if (typeof mapState.consecutiveLossesB !== 'number') mapState.consecutiveLossesB = 0;

    // Automatic AI / Offline-Human Tactical Timeout when trailing 3+ consecutive rounds
    const tryAutoTimeout = (sideKey: 'A' | 'B', club: Team, starters: Player[]) => {
      const isAiControlled = !club.isHuman || (this.isHumanTeamOffline(club, roundTimestamp) && this.getEffectiveAutopilotSettings(club).autoLineupAndTactics);
      if (!isAiControlled) return;
      const losses = sideKey === 'A' ? (mapState.consecutiveLossesA ?? 0) : (mapState.consecutiveLossesB ?? 0);
      const left = sideKey === 'A' ? (mapState.timeoutsLeftA ?? 0) : (mapState.timeoutsLeftB ?? 0);
      const activeBoost = sideKey === 'A' ? (mapState.timeoutBoostRoundsA ?? 0) : (mapState.timeoutBoostRoundsB ?? 0);
      if (losses >= 3 && left > 0 && activeBoost === 0) {
        if (sideKey === 'A') {
          mapState.timeoutsLeftA = left - 1;
          mapState.timeoutBoostRoundsA = 3;
          mapState.consecutiveLossesA = 0;
        } else {
          mapState.timeoutsLeftB = left - 1;
          mapState.timeoutBoostRoundsB = 3;
          mapState.consecutiveLossesB = 0;
        }
        starters.forEach((p) => {
          p.morale = clamp(p.morale + 5, 20, 100);
        });
        const newStance = pick(PRE_MATCH_STANCES);
        if (sideKey === 'A') match.stanceA = newStance;
        else match.stanceB = newStance;
        mapState.lastTimeoutNote = `[${club.tag}] pediu Timeout Tático (R${nextRoundNum}) · Postura → ${newStance}`;
      }
    };
    tryAutoTimeout('A', teamA, startersA);
    tryAutoTimeout('B', teamB, startersB);

    const activeGlobalEventId = this.world.activeGlobalEvent?.id ?? null;

    const calcPower = (
      team: Team,
      opp: Team,
      starters: Player[],
      buy: BuyType,
      oppBuy: BuyType,
      side: 'CT' | 'TR',
      sideKey: 'A' | 'B'
    ): number => {
      const isBigStage =
        Boolean(match.isLanStage) ||
        match.tournamentTier === 'Major' ||
        match.tournamentTier === 'Masters' ||
        match.tournamentTier === 'RMR' ||
        match.tournamentTier === 'Regional' ||
        match.tournamentTier === 'Relegation' ||
        /playoff|final|ouro/i.test(match.stageLabel ?? '');
      const isClutchRound = isOt || mapState.scoreA >= 10 || mapState.scoreB >= 10;

      const avgOvr =
        starters.reduce((acc, p) => {
          const perks = p.perks ?? [];
          const hasIceVeins = perks.includes('ice_veins');
          const injPenalty = p.injury && p.injury.recoveryAt > roundTimestamp ? 10 : 0;
          const fatiguePenalty = p.fatigue > 70 ? 5 : 0;
          const rawMoraleBonus = (p.morale - 70) * 0.08;
          const moraleBonus = hasIceVeins && rawMoraleBonus < 0 ? 0 : rawMoraleBonus;
          // Player Peripherals Bonus
          const gb = getGearBonuses(p.gear);
          const gearOvr =
            gb.aim * 0.28 +
            gb.reflex * 0.24 +
            gb.gameSense * 0.2 +
            gb.utility * 0.14 +
            gb.clutch * 0.14;
          // LAN Stage Pressure (veterans shine, young low-clutch rookies feel nerves unless Psychologist or Ice Veins helps)
          const effClutch = p.attributes.clutch + gb.clutch + (perks.includes('clutch_minister') ? 6 : 0);
          const psychLvl = team.staff?.psychologistLevel ?? 0;
          const rawStageDelta = match.isLanStage
            ? effClutch >= 80 || p.age >= 24
              ? 1.8
              : effClutch < 70 && p.age <= 20
              ? Math.min(0, -1.6 + psychLvl * 0.5)
              : 0
            : 0;
          const stageDelta = hasIceVeins && rawStageDelta < 0 ? 0 : rawStageDelta;

          // Unique Player Perks Combat Impact
          let perkDelta = 0;
          if (perks.includes('lan_monster') && isBigStage) perkDelta += 3.5;
          if (perks.includes('clutch_minister') && isClutchRound) perkDelta += 2.2;
          if (perks.includes('pistol_king') && buy === 'Pistol') perkDelta += 4.5;
          if (perks.includes('eco_cobra') && (buy === 'Eco' || buy === 'Forçado')) perkDelta += 4.2;
          if (perks.includes('entry_fragger') && side === 'TR') perkDelta += 2.6;
          if (perks.includes('tilt_prone')) {
            if (p.morale >= 85) perkDelta += 3.0;
            else if (p.morale < 55) perkDelta -= 2.5;
          }

          // Psychological Personality Modifiers (Divisions vs Big Stage + Temperamental swings)
          let personalityDelta = 0;
          if (p.personality && PERSONALITY_META[p.personality]) {
            const pMeta = PERSONALITY_META[p.personality];
            personalityDelta += isBigStage ? pMeta.bigStageBonus : pMeta.divisionBonus;
            if (isClutchRound) personalityDelta += pMeta.clutchBonus * 0.35;
            if (p.personality === 'Instável') {
              personalityDelta += p.morale >= 75 ? 2.6 : p.morale < 55 ? -2.0 : 0;
            }
          }

          // Global CS Balance Patch Modifiers
          let patchPlayerDelta = 0;
          if (activeGlobalEventId === 'patch_awp_buff' && p.role === 'AWPer') {
            patchPlayerDelta += 3.2;
          } else if (activeGlobalEventId === 'patch_rifle_entry_meta' && (p.role === 'Entry' || p.role === 'Rifler')) {
            patchPlayerDelta += 2.6;
          }

          return acc + (p.overall + gearOvr - injPenalty - fatiguePenalty + moraleBonus + stageDelta + perkDelta + personalityDelta + patchPlayerDelta);
        }, 0) / Math.max(1, starters.length);

      // Role balance penalties & IGL Mentor perk
      const hasIgl = starters.some((p) => p.role === 'IGL');
      const hasAwper = starters.some((p) => p.role === 'AWPer');
      const hasIglMentor = starters.some((p) => (p.perks ?? []).includes('igl_mentor'));
      const rolePenalty =
        (!hasIgl ? -3.4 : 0) +
        (!hasAwper && buy === 'Armado Completo' ? -2.2 : 0) +
        (hasIglMentor ? 1.6 : 0);

      // HQ & Staff Bonuses
      const warRoomLvl = team.hq?.warRoom ?? 0;
      const coachLvl = team.staff?.coachLevel ?? 0;
      const analystLvl = team.staff?.analystLevel ?? 0;
      const hqStaffBonus = warRoomLvl * 0.9 + coachLvl * 0.85 + analystLvl * 0.65;

      // Pre-Match Strategy & Live Mid-Game Stance Switch
      const stance =
        (sideKey === 'A' ? match.stanceA : match.stanceB) ??
        team.tactics.preMatchStance ??
        'Padrão';
      const ctF = team.tactics.ctFocus ?? 'Equilibrado';
      const trF = team.tactics.trFocus ?? 'Default & Pickoff';
      const oppCtF = opp.tactics.ctFocus ?? 'Equilibrado';
      const oppTrF = opp.tactics.trFocus ?? 'Default & Pickoff';

      let stratBonus = 0;
      if (stance === 'Anti-Eco Agressivo') {
        stratBonus += oppBuy === 'Eco' || oppBuy === 'Forçado' ? 3.2 : -0.9;
      } else if (stance === 'Stack no Bombsite') {
        stratBonus += side === 'CT' && oppTrF === 'Rush Coordenado' ? 2.9 : oppTrF === 'Fake & Rotação' ? -2.0 : 0.4;
      } else if (stance === 'Lurker Tático') {
        stratBonus += side === 'TR' && (oppCtF === 'Retake Rápido' || oppCtF === 'Agressão Avançada') ? 2.4 : 0.4;
      } else if (stance === 'Controle de Meio') {
        stratBonus +=
          mapState.mapName === 'Mirage' ||
          mapState.mapName === 'Ancient' ||
          mapState.mapName === 'Anubis' ||
          mapState.mapName === 'Dust2'
            ? 2.1
            : 0.3;
      } else if (stance === 'Ritmo Lento & Late Execute') {
        stratBonus += side === 'TR' && oppCtF === 'Agressão Avançada' ? 2.2 : oppCtF === 'Crossfire Fechado' ? -1.1 : 0.5;
      }

      if (side === 'CT' && ctF === 'Retake Rápido' && oppTrF === 'Split Bomb') stratBonus += 1.4;
      if (side === 'CT' && ctF === 'Crossfire Fechado' && oppTrF === 'Rush Coordenado') stratBonus += 1.5;
      if (side === 'TR' && trF === 'Fake & Rotação' && oppCtF === 'Crossfire Fechado') stratBonus += 1.4;

      // Global CS Balance Patch team-level edge
      if (activeGlobalEventId === 'patch_awp_buff' && side === 'CT') stratBonus += 1.2;
      if (activeGlobalEventId === 'patch_rifle_entry_meta' && side === 'TR') stratBonus += 1.4;
      if (activeGlobalEventId === 'patch_force_buy_meta' && (buy === 'Eco' || buy === 'Forçado')) stratBonus += 3.8;

      // Live Tactical Timeout Boost (+3.8 for 3 rounds)
      const timeoutActive =
        sideKey === 'A'
          ? (mapState.timeoutBoostRoundsA ?? 0) > 0
          : (mapState.timeoutBoostRoundsB ?? 0) > 0;
      const timeoutBonus = timeoutActive ? 3.8 : 0;

      // Opponent Anti-Strat Prep Bonus (active on first 6 rounds of each half)
      const antiStratActive =
        sideKey === 'A' ? Boolean(match.antiStratActiveA) : Boolean(match.antiStratActiveB);
      const antiStratBonus =
        antiStratActive && roundInHalf <= 6
          ? Math.min(4.8, (team.activeAntiStrat?.edgePct ?? 4.0) * 0.72)
          : 0;

      // Post-Tournament Study & Tactical Adaptation Bonus (stronger for clubs rebounding from a poor previous tournament!)
      const review = team.lastTournamentReview;
      const postStudyBonus =
        review && review.tournamentId !== match.tournamentId
          ? review.tacticalEdgePct + (review.mapToImprove === mapState.mapName ? 1.0 : 0)
          : 0;

      // Manager Career Level/Reputation/Style + Hired Coach Rating/Specialty + Daily Weapon Meta + Home Arena Crowd!
      const managerBonus = getManagerMatchBonus(team, match);
      const hiredCoach = team.coachId ? this.world.coaches?.[team.coachId] : null;
      const coachBonus = getCoachMatchBonus(hiredCoach, side, nextRoundNum);
      const weaponMetaBonus = getDailyWeaponMetaBonus(this.world.activeWeaponMeta, team, starters);
      const arenaHomeBonus = getArenaHomeMatchBonus(team, match);

      // Bombsite Duos Chemistry Bonus
      const duoBonus = getTeamActiveDuosBonusPct(team, new Set(starters.map((p) => p.id)));

      const mapBonus = ((team.mapMastery[mapState.mapName] ?? 70) - 70) * 0.18;
      const chemBonus = (team.chemistry - 75) * 0.12;
      const focusBonus = team.tactics.mapFocus === mapState.mapName ? 2.3 : 0;
      const sideEdge =
        side === 'CT' && (mapState.mapName === 'Nuke' || mapState.mapName === 'Inferno') ? 1.5 : 0;

      return (
        (avgOvr +
          mapBonus +
          chemBonus +
          focusBonus +
          sideEdge +
          rolePenalty +
          hqStaffBonus +
          stratBonus +
          timeoutBonus +
          antiStratBonus +
          postStudyBonus +
          managerBonus +
          coachBonus +
          weaponMetaBonus +
          arenaHomeBonus +
          duoBonus) *
        this.buyMultiplier(buy)
      );
    };

    const sideB: 'CT' | 'TR' = mapState.sideA === 'CT' ? 'TR' : 'CT';
    const powerA = calcPower(teamA, teamB, startersA, buyA, buyB, mapState.sideA, 'A');
    const powerB = calcPower(teamB, teamA, startersB, buyB, buyA, sideB, 'B');

    const probA = clamp(0.5 + (powerA - powerB) * 0.015, 0.16, 0.84);
    const aWins = Math.random() < probA;
    const winnerTeam = aWins ? teamA : teamB;
    const winnerSide = aWins ? mapState.sideA : sideB;

    if (aWins) {
      mapState.scoreA += 1;
      mapState.consecutiveLossesA = 0;
      mapState.consecutiveLossesB = (mapState.consecutiveLossesB ?? 0) + 1;
    } else {
      mapState.scoreB += 1;
      mapState.consecutiveLossesB = 0;
      mapState.consecutiveLossesA = (mapState.consecutiveLossesA ?? 0) + 1;
    }
    if ((mapState.timeoutBoostRoundsA ?? 0) > 0) mapState.timeoutBoostRoundsA! -= 1;
    if ((mapState.timeoutBoostRoundsB ?? 0) > 0) mapState.timeoutBoostRoundsB! -= 1;
    mapState.currentRound = nextRoundNum;

    // Spend & award economy
    const spendForBuy = (eco: number, buy: BuyType): number => {
      if (buy === 'Pistol') return Math.max(0, eco - 700);
      if (buy === 'Eco') return Math.max(0, eco - 300);
      if (buy === 'Forçado') return Math.max(0, eco - 2100);
      if (buy === 'Meia-Compra') return Math.max(0, eco - 3100);
      return Math.max(0, eco - 4250);
    };

    const remA = spendForBuy(mapState.economyA, buyA);
    const remB = spendForBuy(mapState.economyB, buyB);
    const bombPlanted = winnerSide === 'TR' ? Math.random() < 0.72 : Math.random() < 0.38;

    const winReasons: RoundEvent['winReason'][] =
      winnerSide === 'TR'
        ? bombPlanted
          ? ['Bomba Detonada', 'Eliminação']
          : ['Eliminação']
        : bombPlanted
        ? ['Desarmamento', 'Eliminação']
        : ['Eliminação', 'Tempo Esgotado'];
    const winReason = pick(winReasons);

    const lossBonusFor = (streak: number) => Math.min(3400, 1400 + streak * 500);

    if (aWins) {
      mapState.lossStreakA = 0;
      mapState.lossStreakB = Math.min(4, mapState.lossStreakB + 1);
      mapState.economyA = Math.min(16000, remA + 3250 + (winReason === 'Bomba Detonada' ? 250 : 0));
      mapState.economyB = Math.min(
        16000,
        remB + lossBonusFor(mapState.lossStreakB) + (sideB === 'TR' && bombPlanted ? 800 : 0)
      );
    } else {
      mapState.lossStreakB = 0;
      mapState.lossStreakA = Math.min(4, mapState.lossStreakA + 1);
      mapState.economyB = Math.min(16000, remB + 3250 + (winReason === 'Bomba Detonada' ? 250 : 0));
      mapState.economyA = Math.min(
        16000,
        remA + lossBonusFor(mapState.lossStreakA) + (mapState.sideA === 'TR' && bombPlanted ? 800 : 0)
      );
    }

    // Generate Killfeed & update PlayerMatchStats
    const winPlayers = aWins ? startersA : startersB;
    const losePlayers = aWins ? startersB : startersA;
    const loseSide: 'CT' | 'TR' = winnerSide === 'CT' ? 'TR' : 'CT';
    const loserDeathsCount = winReason === 'Tempo Esgotado' ? randInt(2, 4) : 5;
    const winnerDeathsCount = Math.random() < 0.2 ? 4 : randInt(1, 3);

    const killfeed: KillfeedEvent[] = [];
    const aliveWin = [...winPlayers];
    const aliveLose = [...losePlayers];

    const pickWeapon = (side: 'CT' | 'TR', buy: BuyType) => {
      if (buy === 'Pistol') return side === 'CT' ? 'USP-S' : 'Glock-18';
      if (buy === 'Eco') return Math.random() < 0.5 ? 'Desert Eagle' : side === 'CT' ? 'P250' : 'Tec-9';
      return pick(side === 'CT' ? WEAPONS_CT : WEAPONS_TR);
    };

    const totalKillsToLog = Math.min(8, loserDeathsCount + winnerDeathsCount);
    let mvpCandidate = winPlayers[0];
    let firstKillDone = false;

    for (let k = 0; k < totalKillsToLog; k++) {
      const winnerScoresKill = aliveLose.length > 0 && (aliveWin.length <= 1 || Math.random() < 0.65);
      if (winnerScoresKill && aliveLose.length > 0) {
        const killer = pick(aliveWin);
        const victimIdx = randInt(0, aliveLose.length - 1);
        const victim = aliveLose.splice(victimIdx, 1)[0];
        const hs = Math.random() < 0.48;
        const weapon = pickWeapon(winnerSide, aWins ? buyA : buyB);
        killfeed.push({
          killerName: killer.nickname,
          killerSide: winnerSide,
          victimName: victim.nickname,
          victimSide: loseSide,
          weapon,
          headshot: hs,
        });
        const ks = match.playerStats[killer.id];
        const vs = match.playerStats[victim.id];
        if (ks) {
          ks.kills += 1;
          ks.damage += randInt(82, 118);
          if (hs) ks.hsCount += 1;
          if (!firstKillDone) {
            ks.firstKills += 1;
            firstKillDone = true;
          }
          mvpCandidate = killer;
        }
        if (vs) {
          vs.deaths += 1;
        }
      } else if (aliveWin.length > 1) {
        const killer = aliveLose.length > 0 ? pick(aliveLose) : pick(losePlayers);
        const victimIdx = randInt(0, aliveWin.length - 1);
        const victim = aliveWin.splice(victimIdx, 1)[0];
        const hs = Math.random() < 0.44;
        const weapon = pickWeapon(loseSide, aWins ? buyB : buyA);
        killfeed.push({
          killerName: killer.nickname,
          killerSide: loseSide,
          victimName: victim.nickname,
          victimSide: winnerSide,
          weapon,
          headshot: hs,
        });
        const ks = match.playerStats[killer.id];
        const vs = match.playerStats[victim.id];
        if (ks) {
          ks.kills += 1;
          ks.damage += randInt(78, 112);
          if (hs) ks.hsCount += 1;
          if (!firstKillDone) {
            ks.firstKills += 1;
            firstKillDone = true;
          }
        }
        if (vs) vs.deaths += 1;
      }
    }

    // Random assists & clutch credit
    winPlayers.forEach((p) => {
      const st = match.playerStats[p.id];
      if (!st) return;
      if (Math.random() < 0.25) st.assists += 1;
      if (Math.random() < 0.35) st.damage += randInt(18, 48);
    });
    if (winnerDeathsCount === 4 && mvpCandidate && match.playerStats[mvpCandidate.id]) {
      match.playerStats[mvpCandidate.id].clutchesWon += 1;
    }

    // Recompute ADR & Rating 2.0 for all participants
    const totalRoundsPlayed = match.maps.reduce((acc, m) => acc + m.currentRound, 0);
    Object.values(match.playerStats).forEach((st) => {
      st.adr = totalRoundsPlayed > 0 ? Math.round(st.damage / totalRoundsPlayed) : 0;
      const kpr = totalRoundsPlayed > 0 ? st.kills / totalRoundsPlayed : 0.7;
      const dpr = totalRoundsPlayed > 0 ? st.deaths / totalRoundsPlayed : 0.7;
      const impact = 2.13 * kpr + 0.42 * (st.firstKills / Math.max(1, totalRoundsPlayed)) - 0.41;
      st.rating = Number(
        clamp(0.73 * (1 - dpr) + 0.3591 * kpr + 0.005 * st.adr + 0.15 * impact + 0.28, 0.42, 2.35).toFixed(2)
      );
    });

    const summary =
      winnerDeathsCount === 4
        ? `${mvpCandidate.nickname} garante clutch 1v${randInt(1, 2)} para ${winnerTeam.tag} (${winReason})!`
        : `${winnerTeam.tag} vence o R${nextRoundNum} (${winnerSide}) via ${winReason} — destaque para ${mvpCandidate.nickname}.`;

    match.roundLogs.unshift({
      roundNumber: nextRoundNum,
      mapIndex: match.currentMapIndex,
      mapName: mapState.mapName,
      winnerSide,
      winnerTeamId: winnerTeam.id,
      winReason,
      scoreA: mapState.scoreA,
      scoreB: mapState.scoreB,
      economyA: mapState.economyA,
      economyB: mapState.economyB,
      buyTypeA: buyA,
      buyTypeB: buyB,
      mvpName: mvpCandidate.nickname,
      summary,
      killfeed,
      timestamp: roundTimestamp,
    });
    if (match.roundLogs.length > 60) {
      match.roundLogs = match.roundLogs.slice(0, 60);
    }

    match.lastRoundAt = roundTimestamp;

    // Check Map Win Condition (MR12 + MR3 Overtime)
    const target = !isOt ? 13 : 12 + mapState.overtimeCount * 3 + 1;
    const mapWonByA = mapState.scoreA >= target && mapState.scoreA - mapState.scoreB >= 2;
    const mapWonByB = mapState.scoreB >= target && mapState.scoreB - mapState.scoreA >= 2;
    // Also clean 13-X win in regulation (target 13 with opponent <= 11)
    const regWinA = !isOt && mapState.scoreA === 13 && mapState.scoreB <= 11;
    const regWinB = !isOt && mapState.scoreB === 13 && mapState.scoreA <= 11;

    if (mapWonByA || regWinA || mapWonByB || regWinB) {
      const aMapWin = mapWonByA || regWinA;
      mapState.status = 'finished';
      mapState.winnerId = aMapWin ? teamA.id : teamB.id;
      if (aMapWin) match.mapsWonA += 1;
      else match.mapsWonB += 1;

      const neededMaps = match.format === 'MD3' ? 2 : 1;
      if (match.mapsWonA >= neededMaps || match.mapsWonB >= neededMaps) {
        this.finalizeMatch(match, roundTimestamp);
      } else {
        match.currentMapIndex += 1;
        if (match.maps[match.currentMapIndex]) {
          match.maps[match.currentMapIndex].status = 'live';
        }
      }
    }
  }

  private finalizeMatch(match: Match, now: number) {
    match.status = 'finished';
    match.finishedAt = now;
    const aWon = match.mapsWonA > match.mapsWonB;
    match.winnerId = aWon ? match.teamAId : match.teamBId;

    const teamA = this.world.teams[match.teamAId];
    const teamB = this.world.teams[match.teamBId];
    if (!teamA || !teamB) return;

    const winner = aWon ? teamA : teamB;
    const loser = aWon ? teamB : teamA;

    // Scrim Friendly Match: 0 VRS / 0 Division points, grants Map Mastery + Team Chemistry!
    if (match.tournamentTier === 'Scrim') {
      const playedMap = match.maps[0]?.mapName ?? 'Mirage';
      teamA.mapMastery[playedMap] = clamp((teamA.mapMastery[playedMap] ?? 65) + 2, 50, 99);
      teamB.mapMastery[playedMap] = clamp((teamB.mapMastery[playedMap] ?? 65) + 2, 50, 99);
      teamA.chemistry = clamp(teamA.chemistry + 2, 0, 100);
      teamB.chemistry = clamp(teamB.chemistry + 2, 0, 100);
      match.vrsDeltaA = 0;
      match.vrsDeltaB = 0;
      this.dirty = true;
      return;
    }

    // Division League Points (+3 per win)
    if (match.tournamentTier === 'Divisão') {
      const totalRoundsA = match.maps.reduce((s, m) => s + m.scoreA, 0);
      const totalRoundsB = match.maps.reduce((s, m) => s + m.scoreB, 0);
      teamA.divisionPlayed += 1;
      teamB.divisionPlayed += 1;
      teamA.divisionRoundsWon += totalRoundsA;
      teamA.divisionRoundsLost += totalRoundsB;
      teamB.divisionRoundsWon += totalRoundsB;
      teamB.divisionRoundsLost += totalRoundsA;

      if (aWon) {
        teamA.divisionWins += 1;
        teamA.divisionPoints += 3;
        teamB.divisionLosses += 1;
      } else {
        teamB.divisionWins += 1;
        teamB.divisionPoints += 3;
        teamA.divisionLosses += 1;
      }
    }

    // Dynamic VRS / HLTV Ranking Calculation (with Rivalry +35% bonus)
    const tierWeight: Record<TournamentTier, number> = {
      Open: 0.75,
      Contender: 0.85,
      Brawl: 0.95,
      Divisão: 1.0,
      Showdown: 1.3,
      Relegation: 1.45,
      Premier: 1.55,
      Regional: 1.45,
      Masters: 1.85,
      RMR: 1.6,
      Major: 2.6,
      Scrim: 0,
    };
    const expectedWinWinner = 1 / (1 + Math.pow(10, (loser.vrsPoints - winner.vrsPoints) / 400));
    const baseK = 28 * (tierWeight[match.tournamentTier] ?? 1.0);
    const rivalryMult = match.isRivalry ? 1.35 : 1.0;
    const deltaWin = Math.max(4, Math.round(baseK * (1 - expectedWinWinner) * rivalryMult));
    const deltaLoss = -Math.max(3, Math.round(deltaWin * 0.85));

    winner.vrsPoints += deltaWin;
    winner.vrsDelta = deltaWin;
    winner.vrsHistory = [...winner.vrsHistory.slice(-11), winner.vrsPoints];
    const prevLoserVrs = loser.vrsPoints;
    loser.vrsPoints = Math.max(0, loser.vrsPoints + deltaLoss);
    loser.vrsDelta = loser.vrsPoints - prevLoserVrs;
    loser.vrsHistory = [...loser.vrsHistory.slice(-11), loser.vrsPoints];

    if (aWon) {
      match.vrsDeltaA = deltaWin;
      match.vrsDeltaB = deltaLoss;
    } else {
      match.vrsDeltaA = deltaLoss;
      match.vrsDeltaB = deltaWin;
    }

    // Update Rivalry Intensity after close/OT/playoff clashes
    const totalRoundDiff = Math.abs(
      match.maps.reduce((s, m) => s + (m.scoreA - m.scoreB), 0)
    );
    const wasTight = totalRoundDiff <= 4 || match.maps.some((m) => m.overtimeCount > 0);
    if (wasTight || match.tournamentTier === 'Major' || match.tournamentTier === 'Divisão') {
      const bump = wasTight ? 16 : 8;
      teamA.rivalries = teamA.rivalries ?? {};
      teamB.rivalries = teamB.rivalries ?? {};
      const nextRivalry = clamp((teamA.rivalries[teamB.id] ?? 0) + bump, 0, 100);
      teamA.rivalries[teamB.id] = nextRivalry;
      teamB.rivalries[teamA.id] = nextRivalry;
      if (nextRivalry >= 40 && nextRivalry - bump < 40) {
        this.pushNews(
          'RANKING',
          `Nova Rivalidade Declarada: ${teamA.name} vs ${teamB.name}!`,
          `Após duelo acirrado, os dois clubes agora disputam clássicos com bônus de VRS (+35%) e moral elevada no servidor.`,
          [teamA.id, teamB.id],
          now
        );
      }
    }

    // Prize cash + HQ Media House passive match income + War Room Map Mastery
    const matchCash =
      match.tournamentTier === 'Major'
        ? 45000
        : match.tournamentTier === 'Masters'
        ? 22000
        : match.tournamentTier === 'Premier'
        ? 14000
        : match.tournamentTier === 'RMR'
        ? 12000
        : match.tournamentTier === 'Showdown'
        ? 10000
        : match.tournamentTier === 'Brawl'
        ? 7000
        : match.tournamentTier === 'Contender'
        ? 5500
        : 4500;
    const mediaBonusW = (winner.hq?.mediaHouse ?? 0) * 3500;
    const mediaBonusL = (loser.hq?.mediaHouse ?? 0) * 3500;

    const citiesMap = this.world.cities ?? {};
    const allTeamsList = Object.values(this.world.teams);
    const winnerPlayers = Object.values(this.world.players).filter((p) => p.teamId === winner.id);
    const loserPlayers = Object.values(this.world.players).filter((p) => p.teamId === loser.id);
    const finW = computeTeamFinancialSnapshot(winner, winnerPlayers, citiesMap, allTeamsList);
    const finL = computeTeamFinancialSnapshot(loser, loserPlayers, citiesMap, allTeamsList);

    // Underdog / Cinderella upset multiplier (helps smaller clubs surge in fanbase & city hype!)
    const isUpset = loser.vrsPoints - winner.vrsPoints > 150 || winner.division > loser.division;
    const upsetFanMult = isUpset ? 1.8 : 1.0;

    // Fanbase growth & recurring Merchandising (Jersey) revenue scaled by HQ City, International Offices & Agency Sponsor
    const winnerStarters = this.getTeamStarters(winner.id);
    const loserStarters = this.getTeamStarters(loser.id);
    const wFanFavMult = winnerStarters.some((p) => (p.perks ?? []).includes('fan_favorite')) ? 1.2 : 1.0;
    const lFanFavMult = loserStarters.some((p) => (p.perks ?? []).includes('fan_favorite')) ? 1.2 : 1.0;
    const baseFanGain =
      match.tournamentTier === 'Major'
        ? 4200
        : match.tournamentTier === 'Masters'
        ? 1500
        : match.tournamentTier === 'Regional' || match.tournamentTier === 'RMR'
        ? 1100
        : match.tournamentTier === 'Premier'
        ? 620
        : match.tournamentTier === 'Showdown'
        ? 440
        : match.tournamentTier === 'Brawl'
        ? 300
        : 210;
    const rivalryFanMult = match.isRivalry ? 1.45 : 1.0;
    const wFanGain = Math.round(
      baseFanGain * wFanFavMult * rivalryFanMult * upsetFanMult * (1 + (winner.hq?.mediaHouse ?? 0) * 0.12)
    );
    winner.fanbase = Math.min(2_500_000, (winner.fanbase ?? createDefaultFanbase(winner.division, winner.titlesWon)) + wFanGain);
    loser.fanbase = Math.max(
      500,
      (loser.fanbase ?? createDefaultFanbase(loser.division, loser.titlesWon)) +
        (match.tournamentTier === 'Major' || match.tournamentTier === 'Masters' ? Math.round(baseFanGain * 0.25) : -Math.round(baseFanGain * (isUpset ? 0.22 : 0.12)))
    );

    const merchTierMult =
      match.tournamentTier === 'Major'
        ? 3.2
        : match.tournamentTier === 'Masters'
        ? 1.9
        : match.tournamentTier === 'Regional' || match.tournamentTier === 'RMR'
        ? 1.5
        : 1.0;
    const rawMerchW = Math.min(
      145_000,
      Math.round(
        ((winner.fanbase ?? 2000) / 1000) *
          (175 + (winner.hq?.mediaHouse ?? 0) * 55) *
          wFanFavMult *
          merchTierMult *
          finW.cityMerchMult
      )
    );
    const rawMerchL = Math.min(
      95_000,
      Math.round(
        ((loser.fanbase ?? 2000) / 1000) *
          (115 + (loser.hq?.mediaHouse ?? 0) * 40) *
          lFanFavMult *
          merchTierMult *
          finL.cityMerchMult
      )
    );
    const viewershipMult = this.world.activeGlobalEvent?.id === 'event_viewership_boom' ? 1.3 : 1.0;
    const merchW = this.applyEquityCut(winner, Math.round(rawMerchW * viewershipMult));
    const merchL = this.applyEquityCut(loser, Math.round(rawMerchL * viewershipMult));
    winner.lastMerchPayout = merchW;
    winner.merchRevenueTotal = (winner.merchRevenueTotal ?? 0) + merchW;
    loser.lastMerchPayout = merchL;
    loser.merchRevenueTotal = (loser.merchRevenueTotal ?? 0) + merchL;

    // Streamers & Club Ambassadors post-match Media Revenue & Fanbase Surge
    const applyAmbassadorMatchRewards = (club: Team, wonMatch: boolean) => {
      let totalCash = 0;
      for (const amb of club.ambassadors ?? []) {
        const mediaGain = Math.round(
          amb.matchMediaBonus * (wonMatch ? 1.15 : 0.75) * merchTierMult * viewershipMult
        );
        const fansGain = Math.round(amb.fanbasePerMatch * (wonMatch ? 1.2 : 0.7) * merchTierMult);
        amb.totalRevenueGenerated += mediaGain;
        amb.totalFansBrought += fansGain;
        totalCash += mediaGain;
        club.fanbase = Math.min(2_500_000, (club.fanbase ?? 2000) + fansGain);
      }
      return this.applyEquityCut(club, totalCash);
    };
    const ambCashW = applyAmbassadorMatchRewards(winner, true);
    const ambCashL = applyAmbassadorMatchRewards(loser, false);

    // Watch Party & Arena Ticket Revenue on Big Nights (HQ City + International Offices)
    const isBigNight =
      match.tournamentTier === 'Major' ||
      match.tournamentTier === 'Masters' ||
      match.tournamentTier === 'Regional' ||
      match.tournamentTier === 'RMR' ||
      /final|playoff|ouro/i.test(match.stageLabel ?? '');
    let watchPartyW = 0;
    let watchPartyL = 0;
    if (isBigNight) {
      const wpTierMult =
        match.tournamentTier === 'Major'
          ? 2.8
          : match.tournamentTier === 'Masters'
          ? 1.65
          : match.tournamentTier === 'Regional' || match.tournamentTier === 'RMR'
          ? 1.35
          : 1.15;
      const calcWatchParty = (club: Team, wonMatch: boolean) => {
        const hqState = club.hqCityId ? citiesMap[club.hqCityId] : undefined;
        const hqBase = hqState ? (hqState.hypeIndex / 100) * (hqState.economyIndex / 100) * 4800 : 2200;
        const officesBase = (club.offices ?? []).reduce((sum, off) => {
          const st = citiesMap[off.cityId];
          return sum + (st ? (st.hypeIndex / 100) * (st.economyIndex / 100) * 3000 : 1400);
        }, 0);
        const fanFactor = 0.65 + Math.min(2.6, (club.fanbase ?? 2000) / 28000);
        const namingBoost = club.namingRights ? 1.18 : 1.0;
        const gross = Math.round(
          (hqBase + officesBase) * fanFactor * wpTierMult * namingBoost * viewershipMult * (wonMatch ? 1.15 : 0.72)
        );
        return this.applyEquityCut(club, Math.min(110_000, gross));
      };
      watchPartyW = calcWatchParty(winner, true);
      watchPartyL = calcWatchParty(loser, false);
      winner.watchPartyRevenueTotal = (winner.watchPartyRevenueTotal ?? 0) + watchPartyW;
      loser.watchPartyRevenueTotal = (loser.watchPartyRevenueTotal ?? 0) + watchPartyL;
    }

    // Club Fan Store matchday sales (Sócio-Torcedor, Camisas, Bonés, Skins, Ingressos de jogos importantes, Box & VIP)
    const fanStoreW = settleFanStoreForMatch(winner, match, true, winnerStarters, now);
    const fanStoreL = settleFanStoreForMatch(loser, match, false, loserStarters, now);
    const netFanStoreW = this.applyEquityCut(winner, fanStoreW.revenue);
    const netFanStoreL = this.applyEquityCut(loser, fanStoreL.revenue);

    // Arena / Stadium Matchday Box Office & VIP Suites (scales up to 205,000+ seats!)
    const arenaCityW = winner.arena ? this.world.cities?.[winner.arena.cityId] : undefined;
    const arenaCityL = loser.arena ? this.world.cities?.[loser.arena.cityId] : undefined;
    const arenaW = settleArenaMatchdayRevenue(winner, match, true, arenaCityW);
    const arenaL = settleArenaMatchdayRevenue(loser, match, false, arenaCityL);
    const netArenaW = this.applyEquityCut(winner, arenaW.ticketRevenue);
    const netArenaL = this.applyEquityCut(loser, arenaL.ticketRevenue);
    if (arenaW.newFans > 0) winner.fanbase = (winner.fanbase ?? 3000) + arenaW.newFans;
    if (arenaL.newFans > 0) loser.fanbase = (loser.fanbase ?? 3000) + arenaL.newFans;

    winner.cash += matchCash + mediaBonusW + merchW + watchPartyW + ambCashW + netFanStoreW + netArenaW;
    loser.cash += Math.round(matchCash * 0.25) + mediaBonusL + merchL + watchPartyL + ambCashL + netFanStoreL + netArenaL;

    // Record Head-to-Head (H2H) history for every official match
    this.world.headToHead = this.world.headToHead ?? {};
    updateHeadToHeadWithMatch(this.world.headToHead, match);

    // Update Manager Career XP, Level & Reputation for BOTH Human and AI managers!
    this.world.managers = this.world.managers ?? {};
    const tierXpMult =
      match.tournamentTier === 'Major'
        ? 2.8
        : match.tournamentTier === 'RMR' || match.tournamentTier === 'Masters'
        ? 1.9
        : match.tournamentTier === 'Regional'
        ? 1.6
        : 1.0;
    const winMgr = winner.managerId ? this.world.managers[winner.managerId] : null;
    if (winMgr) {
      grantManagerCareerXp(winMgr, winner, {
        xpGain: Math.round((42 + (isUpset ? 28 : 0)) * tierXpMult),
        repDelta: isUpset ? 2.5 : tierXpMult >= 1.6 ? 1.6 : 0.7,
        won: true,
      });
    }
    const loseMgr = loser.managerId ? this.world.managers[loser.managerId] : null;
    if (loseMgr) {
      grantManagerCareerXp(loseMgr, loser, {
        xpGain: Math.round(14 * tierXpMult),
        repDelta: isUpset ? -1.4 : -0.45,
        won: false,
      });
    }

    // Update Bombsite Duos Synergy for both clubs' starters
    updateTeamDuosAfterMatch(winner, winnerStarters.map((p) => p.id), true, now);
    updateTeamDuosAfterMatch(loser, loserStarters.map((p) => p.id), false, now);

    // Two-way City Economy & Hype impact from match outcome
    this.updateCityEconomyFromMatch(winner, loser, match, isUpset, now);

    // Track recent form (last 8 matches) for AI crisis detection & Team Profile form strip
    winner.recentForm = [...(winner.recentForm ?? []).slice(-7), 'W'];
    loser.recentForm = [...(loser.recentForm ?? []).slice(-7), 'L'];

    if ((winner.hq?.warRoom ?? 0) >= 1 && match.maps[0]) {
      const mName = match.maps[0].mapName;
      winner.mapMastery[mName] = clamp((winner.mapMastery[mName] ?? 65) + 1, 50, 99);
    }

    winner.weeklyMatchesPlayed += 1;
    winner.weeklyWins += 1;
    loser.weeklyMatchesPlayed += 1;

    this.recomputeVrsRanks();
    this.updateSponsorProgress(winner);
    this.updateSponsorProgress(loser);

    // Notify human clubs about match result & update daily missions
    const scoreSummary =
      match.format === 'MD3'
        ? `${match.mapsWonA}–${match.mapsWonB}`
        : `${match.maps[0]?.scoreA ?? 0}–${match.maps[0]?.scoreB ?? 0}`;
    if (winner.isHuman) {
      const wpNote = watchPartyW > 0 ? ` · Watch Party +$${watchPartyW.toLocaleString('pt-BR')}` : '';
      const upsetNote = isUpset ? ' · ZEBRA (+80% torcida & hype na sede!)' : '';
      this.pushTeamNotification(
        winner.id,
        {
          category: 'match',
          title: `Vitória vs ${loser.name} [${loser.tag}]`,
          body: `${match.tournamentName} (${scoreSummary}) · +${deltaWin} pts VRS · +$${(matchCash + mediaBonusW + merchW + watchPartyW).toLocaleString('pt-BR')} em caixa${wpNote}${upsetNote}.`,
          actionTab: 'live',
          actionMatchId: match.id,
        },
        now
      );
      this.recordDailyMissionProgress(winner.id, 'play_matches', 1, now);
      this.recordDailyMissionProgress(winner.id, 'win_official', 1, now);
    }
    if (loser.isHuman) {
      const wpNote = watchPartyL > 0 ? ` · Watch Party +$${watchPartyL.toLocaleString('pt-BR')}` : '';
      this.pushTeamNotification(
        loser.id,
        {
          category: 'match',
          title: `Fim de jogo vs ${winner.name} [${winner.tag}]`,
          body: `${match.tournamentName} (${scoreSummary}) · ${deltaLoss} pts VRS${wpNote}.`,
          actionTab: 'live',
          actionMatchId: match.id,
        },
        now
      );
      this.recordDailyMissionProgress(loser.id, 'play_matches', 1, now);
    }

    // Update career stats, morale, fatigue (reduced by Bio-Lab & International Offices on travel events), passive bench recovery & anti-monopoly bench unrest
    const tourForMatch = this.world.tournaments[match.tournamentId];
    const isArgentineStageMatch = tourForMatch?.format === 'Argentino';
    const isInternationalTravelEvent =
      match.tournamentTier === 'Masters' ||
      match.tournamentTier === 'Regional' ||
      match.tournamentTier === 'RMR' ||
      match.tournamentTier === 'Major';
    const totalRounds = match.maps.reduce((acc, m) => acc + m.currentRound, 0);
    const playedPlayerIds = new Set<string>(Object.keys(match.playerStats));

    Object.values(match.playerStats).forEach((st) => {
      const pl = this.world.players[st.playerId];
      if (!pl) return;
      const plTeam = pl.teamId ? this.world.teams[pl.teamId] : undefined;
      const bioLvl = plTeam?.hq?.bioLab ?? 0;
      const psychLvl = plTeam?.staff?.psychologistLevel ?? 0;
      const officeCount = plTeam?.offices?.length ?? 0;
      const travelReduction = isInternationalTravelEvent ? Math.min(0.24, officeCount * 0.08) : 0;

      pl.benchMatchesStreak = 0;
      pl.careerStats.mapsPlayed += match.maps.filter((m) => m.status === 'finished').length;
      pl.careerStats.kills += st.kills;
      pl.careerStats.deaths += st.deaths;
      pl.careerStats.assists += st.assists;
      pl.careerStats.totalDamage += st.damage;
      pl.careerStats.totalRounds += totalRounds;
      pl.careerStats.clutchesWon += st.clutchesWon;
      pl.careerStats.ratingSum = Number((pl.careerStats.ratingSum + st.rating).toFixed(2));
      pl.recentRatings = [...pl.recentRatings.slice(-7), st.rating];

      const won = pl.teamId === winner.id;
      const pMeta = pl.personality ? PERSONALITY_META[pl.personality] : undefined;
      const teamHasCharismatic = (won ? winnerStarters : loserStarters).some((x) => x.personality === 'Carismático');
      const rivalryMorale = match.isRivalry && won ? 4 : 0;
      const upsetMorale = isUpset ? (won ? 4 : -3) : 0;
      const rawLossDrop = Math.max(1, randInt(1, 4) - psychLvl);
      const shieldedLossDrop = Math.max(
        1,
        Math.round(rawLossDrop * (1 - (pMeta?.moraleDecayShield ?? 0) * 0.5) * (teamHasCharismatic ? 0.75 : 1))
      );
      const moraleGain = won
        ? randInt(2, 5) + rivalryMorale + upsetMorale
        : -shieldedLossDrop + upsetMorale;
      pl.morale = clamp(pl.morale + moraleGain, 20, 100);

      const rawFatigue = isArgentineStageMatch ? randInt(4, 7) : randInt(6, 11);
      const reducedFatigue = Math.max(
        2,
        Math.round(rawFatigue * (1 - bioLvl * 0.13) * (1 - travelReduction) * (pMeta?.fatigueMult ?? 1.0))
      );
      pl.fatigue = clamp(pl.fatigue + reducedFatigue, 0, 100);

      const injChance = Math.max(0.02, 0.14 - bioLvl * 0.022);
      if (pl.fatigue >= 86 && !pl.injury && Math.random() < injChance) {
        pl.injury = {
          type: pick(INJURY_TYPES),
          severity: 'Leve',
          recoveryAt: now + Math.max(1, 6 - bioLvl) * 60 * 60 * 1000,
        };
      }

      // Organic youth & Wonderkid development from official matches (drives exponential value rise!)
      if (pl.age <= 22 && pl.overall < 95) {
        const isProdigy = (pl.perks ?? []).includes('prodigy');
        const perfBoost = st.rating >= 1.15 ? 0.12 : st.rating >= 1.0 ? 0.05 : 0;
        const growthChance =
          (pl.isWonderkid ? 0.28 : pl.potential >= 5 ? 0.16 : pl.potential === 4 ? 0.09 : 0.04) +
          (isProdigy ? 0.08 : 0) +
          perfBoost;
        if (Math.random() < growthChance) {
          const statKeys: (keyof PlayerAttributes)[] = ['aim', 'reflex', 'gameSense', 'utility', 'clutch'];
          const chosenKey = pick(statKeys);
          if (pl.attributes[chosenKey] < 99) {
            pl.attributes[chosenKey] += 1;
            refreshPlayerValuation(pl);
          }
        }
      }
    });

    // Passive recovery for bench teammates + Anti-Monopoly Bench Unrest for 86+ OVR stars kept on bench
    for (const pl of Object.values(this.world.players)) {
      if ((pl.teamId === teamA.id || pl.teamId === teamB.id) && !playedPlayerIds.has(pl.id)) {
        const plTeam = this.world.teams[pl.teamId];
        const bioLvl = plTeam?.hq?.bioLab ?? 0;
        const restRecovery = randInt(10, 14) + bioLvl * 2;
        pl.fatigue = clamp(pl.fatigue - restRecovery, 0, 100);

        pl.benchMatchesStreak = (pl.benchMatchesStreak ?? 0) + 1;
        if (pl.overall >= 86 && plTeam) {
          const sameRoleCount = Object.values(this.world.players).filter(
            (x) => x.teamId === plTeam.id && x.role === pl.role
          ).length;
          // Only trigger bench unrest if truly sidelined without rotation (12+ straight matches, or 9+ when club hoards 3+ in the same role)
          const unrestThreshold = sameRoleCount >= 3 ? 9 : 12;
          if (pl.benchMatchesStreak >= 8) {
            pl.morale = clamp(pl.morale - 4, 25, 100);
          }
          if (pl.benchMatchesStreak >= unrestThreshold) {
            if (!plTeam.isHuman && !pl.listedForTransfer && !this.isPlayerShieldedFromPoaching(pl)) {
              pl.listedForTransfer = true;
              pl.askingPrice = Math.round((pl.marketValue * 0.96) / 1000) * 1000;
              this.pushNews(
                'MERCADO',
                `INSATISFAÇÃO NO BANCO: ${pl.nickname} (${pl.overall} OVR) pede saída da ${plTeam.name}!`,
                `Após ${pl.benchMatchesStreak} jogos seguidos fora da rotação, a estrela exigiu espaço e entrou na lista de transferências por $${pl.askingPrice.toLocaleString('pt-BR')}.`,
                [plTeam.id],
                now
              );
            } else if (
              plTeam.isHuman &&
              (pl.benchMatchesStreak === unrestThreshold || pl.benchMatchesStreak === unrestThreshold + 4)
            ) {
              this.pushTeamNotification(
                plTeam.id,
                {
                  category: 'club',
                  title: `${pl.nickname} (${pl.overall} OVR) pede mais minutos em jogo`,
                  body: `O jogador acumula ${pl.benchMatchesStreak} jogos seguidos no banco (Moral ${pl.morale}%). Ative a Rotação Automática ou escale-o nos jogos de divisão.`,
                  actionTab: 'team',
                },
                now
              );
            }
          }
        }
      }
    }

    // Upset ("Zebra!") News Trigger
    if (loser.vrsPoints - winner.vrsPoints > 170) {
      this.pushNews(
        'ZEBRA',
        `Zebra no ${match.tournamentName}! ${winner.name} derruba ${loser.name}`,
        `Em confronto oficial (${match.mapsWonA}x${match.mapsWonB}), ${winner.tag} surpreendeu o favorito ${loser.tag}, ganhou +${deltaWin} pts VRS e inflamou a torcida na cidade-sede!`,
        [winner.id, loser.id],
        now
      );
    }

    // Advance tournament state (Argentine / Swiss / Knockout)
    this.onMatchFinishedInTournament(match, now);
    this.dirty = true;
  }

  private updateSponsorProgress(team: Team) {
    if (!team.sponsors) team.sponsors = {};
    if (team.activeSponsor && !team.sponsors.main) {
      team.sponsors.main = { ...team.activeSponsor, slot: team.activeSponsor.slot ?? 'main' };
    }
    const slots: SponsorSlot[] = ['main', 'peripherals', 'agency', 'local'];
    for (const slot of slots) {
      const sp = team.sponsors[slot];
      if (!sp || sp.completed) continue;
      if (sp.objectiveType === 'matches_played') sp.currentValue = team.weeklyMatchesPlayed;
      if (sp.objectiveType === 'wins') sp.currentValue = team.weeklyWins;
      if (sp.objectiveType === 'top_vrs') sp.currentValue = team.vrsRank;

      const met =
        sp.objectiveType === 'top_vrs'
          ? team.vrsRank <= sp.targetValue
          : sp.currentValue >= sp.targetValue;
      if (met) {
        sp.completed = true;
        const mediaMult = 1 + (team.hq?.mediaHouse ?? 0) * 0.1;
        const grossPayout = Math.round(sp.weeklyPayout * mediaMult);
        const totalPayout = this.applyEquityCut(team, grossPayout);
        team.cash += totalPayout;
        if (team.isHuman) {
          this.pushTeamNotification(team.id, {
            category: 'club',
            title: `Patrocínio concluído: ${sp.name}`,
            body: `Meta "${sp.objectiveLabel}" atingida! Bônus líquido de +$${totalPayout.toLocaleString('pt-BR')} creditado no caixa.`,
            actionTab: 'team',
          });
        }
      }
    }
    // Keep legacy activeSponsor field synced with main slot (or first active)
    team.activeSponsor =
      team.sponsors.main ??
      team.sponsors.peripherals ??
      team.sponsors.agency ??
      team.sponsors.local ??
      null;
  }

  private countClubsInCity(cityId: string): number {
    let count = 0;
    for (const team of Object.values(this.world.teams)) {
      if (team.hqCityId === cityId) count += 1;
    }
    return count;
  }

  private getCityStateOrDefault(cityId?: string | null): CityEconomyState {
    if (!this.world.cities) {
      this.world.cities = createInitialCityStates(Date.now());
    }
    const spec = getCityById(cityId);
    const existing = this.world.cities[spec.id];
    if (existing) return existing;
    const created: CityEconomyState = {
      cityId: spec.id,
      economyIndex: spec.baseEconomy,
      hypeIndex: spec.baseHype,
      titlesWonHere: 0,
      lastUpdatedAt: Date.now(),
    };
    this.world.cities[spec.id] = created;
    return created;
  }

  private getTeamEquitySharePct(team: Team): number {
    return Math.min(
      40,
      (team.equityInvestors ?? []).reduce((s, inv) => s + inv.equityPct, 0)
    );
  }

  private applyEquityCut(team: Team, grossAmount: number): number {
    if (grossAmount <= 0) return 0;
    const totalPct = this.getTeamEquitySharePct(team);
    if (totalPct <= 0) return grossAmount;
    const totalCut = Math.round(grossAmount * (totalPct / 100));
    return Math.max(0, grossAmount - totalCut);
  }

  private updateCityEconomyFromMatch(
    winner: Team,
    loser: Team,
    match: Match,
    isUpset: boolean,
    now: number
  ) {
    if (!this.world.cities) return;
    const tierImpact =
      match.tournamentTier === 'Major'
        ? 5
        : match.tournamentTier === 'Masters'
        ? 3
        : match.tournamentTier === 'Regional' || match.tournamentTier === 'RMR'
        ? 2
        : 1;

    const wCity = winner.hqCityId ? this.world.cities[winner.hqCityId] : undefined;
    if (wCity) {
      const hypeGain = Math.min(8, tierImpact + (isUpset ? 4 : 0));
      wCity.hypeIndex = clamp(wCity.hypeIndex + hypeGain, 30, 100);
      wCity.economyIndex = clamp(
        wCity.economyIndex + (tierImpact >= 3 ? 2 : 1) + (isUpset ? 1 : 0),
        45,
        100
      );
      wCity.lastUpdatedAt = now;
    }

    // International offices also heat up local markets when the club wins internationally
    if (tierImpact >= 2 && Array.isArray(winner.offices)) {
      for (const off of winner.offices) {
        const oCity = this.world.cities[off.cityId];
        if (oCity) {
          oCity.hypeIndex = clamp(oCity.hypeIndex + 1, 30, 100);
          oCity.lastUpdatedAt = now;
        }
      }
    }

    const lCity = loser.hqCityId ? this.world.cities[loser.hqCityId] : undefined;
    if (lCity && lCity.cityId !== wCity?.cityId) {
      const hypeDrop = isUpset ? 3 : 1;
      lCity.hypeIndex = clamp(lCity.hypeIndex - hypeDrop, 30, 100);
      if (isUpset || tierImpact >= 3) {
        lCity.economyIndex = clamp(lCity.economyIndex - 1, 45, 100);
      }
      lCity.lastUpdatedAt = now;
    }
  }

  private settleTransferWithSellOnAndAgency(
    buyer: Team,
    seller: Team,
    player: Player,
    grossPrice: number,
    isBuyout: boolean,
    now: number
  ): {
    sellerNet: number;
    agencyBonus: number;
    sellOnPaid: number;
    sellOnClubTag: string | null;
    agentEquityPaid: number;
  } {
    const baseRatio = isBuyout ? 0.9 : 1.0;
    const sellerEffects = computeTeamActiveSponsorEffects(seller);
    const agencyBonus = Math.round(grossPrice * (sellerEffects.resaleBonusPct / 100));

    // Permanent 15% Forming Club Solidarity Mechanism (Mecanismo de Solidariedade) + Sell-On Clause!
    const formingClubId = player.homegrownClubId ?? player.originTeamId ?? null;
    const beneficiaryClubId =
      player.sellOnTeamId && player.sellOnTeamId !== seller.id && player.sellOnTeamId !== buyer.id
        ? player.sellOnTeamId
        : formingClubId && formingClubId !== seller.id && formingClubId !== buyer.id
        ? formingClubId
        : null;

    let sellOnPaid = 0;
    let sellOnClubTag: string | null = null;
    if (beneficiaryClubId) {
      const originClub = this.world.teams[beneficiaryClubId];
      if (originClub) {
        const isForming = beneficiaryClubId === formingClubId;
        const effectivePct =
          beneficiaryClubId === player.sellOnTeamId
            ? Math.max(player.sellOnPct ?? 15, isForming ? 15 : 0)
            : 15;
        sellOnPaid = Math.round(grossPrice * (effectivePct / 100));
        originClub.cash += sellOnPaid;
        originClub.solidarityReceivedTotal = (originClub.solidarityReceivedTotal ?? 0) + sellOnPaid;
        sellOnClubTag = originClub.tag;
        if (originClub.isHuman) {
          this.pushTeamNotification(
            originClub.id,
            {
              category: 'market',
              title: `${isForming ? 'Mecanismo de Solidariedade' : 'Cláusula de Revenda'} (${effectivePct}%): ${player.nickname}!`,
              body: `A venda de ${player.nickname} para [${buyer.tag}] rendeu +$${sellOnPaid.toLocaleString('pt-BR')} automáticos para o caixa do clube formador!`,
              actionTab: 'team',
            },
            now
          );
        }
        if (sellOnPaid >= 30_000) {
          this.pushNews(
            'MERCADO',
            `CLUBE FORMADOR (${effectivePct}%): ${originClub.name} fatura $${sellOnPaid.toLocaleString('pt-BR')} por ${player.nickname}!`,
            `Pelo mecanismo de solidariedade, a ${originClub.tag} recebeu ${effectivePct}% da transferência de [${seller.tag}] para [${buyer.tag}].`,
            [originClub.id, seller.id, buyer.id],
            now
          );
        }
      }
    }

    // If seller is selling its own academy graduate for the first time, stamp forming club & sell-on!
    if ((player.originTeamId === seller.id || player.homegrownClubId === seller.id) && !player.sellOnTeamId) {
      player.homegrownClubId = seller.id;
      player.homegrownClubTag = seller.tag;
      player.sellOnTeamId = seller.id;
      player.sellOnPct = seller.division >= 3 ? 20 : 15;
    }

    // Agent Economic Rights Cut (when an agent previously helped co-pay this player's salary for % of pass!)
    let agentEquityPaid = 0;
    if ((player.agentEquityPct ?? 0) > 0 && grossPrice > 0) {
      agentEquityPaid = Math.round(grossPrice * ((player.agentEquityPct ?? 0) / 100));
      if (seller.isHuman && agentEquityPaid > 0) {
        this.pushTeamNotification(
          seller.id,
          {
            category: 'market',
            title: `Repasse ao Agente (${player.agentEquityPct}%): ${player.nickname}`,
            body: `${player.agentSalarySponsorName ?? 'Agente parceiro'} recebeu $${agentEquityPaid.toLocaleString('pt-BR')} referentes à participação adquirida quando ajudou nos salários do atleta.`,
            actionTab: 'market',
          },
          now
        );
      }
      // Agent cashes out on sale; clear co-pay terms for the new club
      player.agentEquityPct = 0;
      player.agentSalarySharePct = 0;
      player.agentSalaryTournamentsLeft = 0;
      player.agentSalarySponsorName = null;
    }

    // Buying a player from another club permanently shields them on the buying club (cannot be bought again by another team!)
    player.protectedTeamId = buyer.id;
    player.acquisitionSource = 'transfer';

    const sellerNet = Math.max(0, Math.round(grossPrice * baseRatio) - sellOnPaid - agentEquityPaid + agencyBonus);
    seller.cash += sellerNet;
    return { sellerNet, agencyBonus, sellOnPaid, sellOnClubTag, agentEquityPaid };
  }

  private applyExpansionFunding(
    team: Team,
    cost: number,
    source: ExpansionFundingSource,
    label: string,
    now: number
  ): string {
    if (source === 'cash') {
      if (team.cash < cost) {
        throw new Error(
          `Caixa insuficiente ($${team.cash.toLocaleString('pt-BR')}). Necessário $${cost.toLocaleString('pt-BR')} ou escolha outro financiamento (Bolso do Presidente, Investidor ou Empréstimo).`
        );
      }
      team.cash -= cost;
      return `Caixa do Clube (-$${cost.toLocaleString('pt-BR')})`;
    }

    if (source === 'president') {
      team.president = team.president ?? createPresidentProfile(team.division, team.isHuman, team.managerName);
      const remainingCap = Math.max(0, team.president.seasonalCap - team.president.injectedThisSeason);
      if (team.president.personalWealth < cost) {
        throw new Error(
          `Patrimônio pessoal do presidente ($${team.president.personalWealth.toLocaleString('pt-BR')}) insuficiente para cobrir $${cost.toLocaleString('pt-BR')}.`
        );
      }
      if (cost > remainingCap) {
        throw new Error(
          `Limite de aporte presidencial nesta temporada excedido (disponível $${remainingCap.toLocaleString('pt-BR')}).`
        );
      }
      team.president.personalWealth -= cost;
      team.president.injectedThisSeason += cost;
      team.president.pressure = clamp(team.president.pressure + Math.min(22, Math.max(8, Math.round(cost / 25_000))), 0, 100);
      return `Bolso do Presidente ${team.president.name} ($${cost.toLocaleString('pt-BR')})`;
    }

    if (source === 'investor') {
      team.equityInvestors = team.equityInvestors ?? [];
      const currentEquity = this.getTeamEquitySharePct(team);
      const maxRemainingEquity = 40 - currentEquity;
      if (maxRemainingEquity < 10) {
        throw new Error('Limite máximo de 40% de equity vendido já atingido. Recompre participação ou use outro financiamento.');
      }
      const clubValuation = Math.max(
        500_000,
        (6 - team.division) * 280_000 + team.vrsPoints * 350 + (team.fanbase ?? 2000) * 14
      );
      const neededPct = Math.max(10, Math.min(25, Math.ceil((cost / clubValuation) * 100 / 5) * 5));
      if (neededPct > maxRemainingEquity) {
        throw new Error(
          `Seria necessário vender ${neededPct}% de equity, mas só restam ${maxRemainingEquity}% disponíveis (máx. 40%).`
        );
      }
      const raised = Math.max(cost, Math.round(clubValuation * (neededPct / 100)));
      const invTpl = pick(INVESTOR_GROUPS);
      const inv: ClubEquityInvestor = {
        id: uid('eq'),
        investorName: invTpl.name,
        equityPct: neededPct,
        amountRaised: raised,
        buybackCost: Math.round(raised * 1.25),
        signedAt: now,
      };
      team.equityInvestors.push(inv);
      const surplus = raised - cost;
      if (surplus > 0) team.cash += surplus;
      return `Investidor ${inv.investorName} (${neededPct}% equity · +$${raised.toLocaleString('pt-BR')})`;
    }

    // source === 'loan'
    team.loans = team.loans ?? [];
    if (team.loans.length >= 2) {
      throw new Error('Limite de 2 linhas de crédito ativas simultâneas. Quite um empréstimo antes.');
    }
    const seasons = 4;
    const totalDue = Math.round(cost * 1.14);
    const installment = Math.ceil(totalDue / seasons);
    const loan: ClubLoan = {
      id: uid('loan'),
      bankName: 'Apex Global Esports Bank',
      principal: cost,
      remainingBalance: totalDue,
      installmentPerSeason: installment,
      interestRatePct: 14,
      takenAt: now,
    };
    team.loans.push(loan);
    return `Empréstimo Bancário (${seasons}x de $${installment.toLocaleString('pt-BR')}/temp. para ${label})`;
  }

  private initDoubleElimSlots(seedOrigin = 'Seed'): BracketSlot[] {
    return [
      // Winner Bracket
      {
        slotId: 'WQF1',
        label: 'Quartas Winner 1',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: `1º ${seedOrigin}`,
        placeholderB: `8º ${seedOrigin}`,
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WQF2',
        label: 'Quartas Winner 2',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: `4º ${seedOrigin}`,
        placeholderB: `5º ${seedOrigin}`,
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WQF3',
        label: 'Quartas Winner 3',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: `2º ${seedOrigin}`,
        placeholderB: `7º ${seedOrigin}`,
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WQF4',
        label: 'Quartas Winner 4',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: `3º ${seedOrigin}`,
        placeholderB: `6º ${seedOrigin}`,
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WSF1',
        label: 'Semifinal Winner 1',
        bracketType: 'winner',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. W-QF1',
        placeholderB: 'Venc. W-QF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WSF2',
        label: 'Semifinal Winner 2',
        bracketType: 'winner',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. W-QF3',
        placeholderB: 'Venc. W-QF4',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'WF',
        label: 'Final da Chave Winner',
        bracketType: 'winner',
        roundIndex: 2,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. W-SF1',
        placeholderB: 'Venc. W-SF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      // Lower Bracket
      {
        slotId: 'LR1_1',
        label: 'Lower Rodada 1A',
        bracketType: 'lower',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Perd. W-QF1',
        placeholderB: 'Perd. W-QF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'LR1_2',
        label: 'Lower Rodada 1B',
        bracketType: 'lower',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Perd. W-QF3',
        placeholderB: 'Perd. W-QF4',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'LQF1',
        label: 'Quartas Lower 1',
        bracketType: 'lower',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. L-R1A',
        placeholderB: 'Perd. W-SF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'LQF2',
        label: 'Quartas Lower 2',
        bracketType: 'lower',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. L-R1B',
        placeholderB: 'Perd. W-SF1',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'LSF',
        label: 'Semifinal Lower',
        bracketType: 'lower',
        roundIndex: 2,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. L-QF1',
        placeholderB: 'Venc. L-QF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'LF',
        label: 'Final da Chave Lower',
        bracketType: 'lower',
        roundIndex: 3,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Perd. W-Final',
        placeholderB: 'Venc. L-Semi',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      // Grand Final
      {
        slotId: 'GF',
        label: 'Grande Final',
        bracketType: 'final',
        roundIndex: 3,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Campeão Winner',
        placeholderB: 'Campeão Lower',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
    ];
  }

  private initSingleElimSlots(): BracketSlot[] {
    return [
      {
        slotId: 'QF1',
        label: 'Quartas 1',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Seed #1',
        placeholderB: 'Seed #8',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'QF2',
        label: 'Quartas 2',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Seed #4',
        placeholderB: 'Seed #5',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'QF3',
        label: 'Quartas 3',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Seed #2',
        placeholderB: 'Seed #7',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'QF4',
        label: 'Quartas 4',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Seed #3',
        placeholderB: 'Seed #6',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'SF1',
        label: 'Semifinal 1',
        bracketType: 'winner',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. QF1',
        placeholderB: 'Venc. QF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'SF2',
        label: 'Semifinal 2',
        bracketType: 'winner',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. QF3',
        placeholderB: 'Venc. QF4',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'GF',
        label: 'Grande Final',
        bracketType: 'final',
        roundIndex: 2,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. SF1',
        placeholderB: 'Venc. SF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
    ];
  }

  private initTop4PlayoffSlots(): BracketSlot[] {
    return [
      {
        slotId: 'SF1',
        label: 'Semifinal 1',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Suíça #1',
        placeholderB: 'Suíça #4',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'SF2',
        label: 'Semifinal 2',
        bracketType: 'winner',
        roundIndex: 0,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Suíça #2',
        placeholderB: 'Suíça #3',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
      {
        slotId: 'GF',
        label: 'Grande Final',
        bracketType: 'final',
        roundIndex: 1,
        teamAId: null,
        teamBId: null,
        placeholderA: 'Venc. SF1',
        placeholderB: 'Venc. SF2',
        matchId: null,
        winnerId: null,
        loserId: null,
      },
    ];
  }

  private seedFourTeamsIntoSlots(tour: Tournament, orderedTeamIds: string[], scheduledAt: number) {
    const seeds = orderedTeamIds.slice(0, 4);
    if (seeds.length < 4 || !tour.bracketSlots) {
      this.spawnNextKnockoutRound(tour, orderedTeamIds, scheduledAt);
      return;
    }
    const pairs: [string, number, number][] = [
      ['SF1', 0, 3],
      ['SF2', 1, 2],
    ];
    for (const [slotId, idxA, idxB] of pairs) {
      const slot = tour.bracketSlots.find((s) => s.slotId === slotId);
      if (slot) {
        slot.teamAId = seeds[idxA];
        slot.teamBId = seeds[idxB];
      }
    }
    this.populateAndScheduleReadySlots(tour, scheduledAt);
  }

  private getSlotBracketGroupName(slot: BracketSlot): string {
    if (slot.bracketType === 'final') return 'Grande Final';
    if (slot.slotId.startsWith('WQF')) return 'Quartas Winner';
    if (slot.slotId.startsWith('WSF')) return 'Semifinais Winner';
    if (slot.slotId === 'WF') return 'Final Winner';
    if (slot.slotId.startsWith('LR1')) return 'Lower Rodada 1';
    if (slot.slotId.startsWith('LQF')) return 'Quartas Lower';
    if (slot.slotId === 'LSF') return 'Semifinal Lower';
    if (slot.slotId === 'LF') return 'Final Lower';
    if (slot.slotId.startsWith('QF')) return 'Quartas de Final';
    if (slot.slotId.startsWith('SF')) return 'Semifinais';
    return slot.label;
  }

  private populateAndScheduleReadySlots(tour: Tournament, scheduledAt: number) {
    if (!tour.bracketSlots || tour.bracketSlots.length === 0) return;

    for (const slot of tour.bracketSlots) {
      if (slot.teamAId && slot.teamBId && !slot.matchId) {
        const isBigSeries =
          tour.tier === 'Major' ||
          tour.tier === 'Masters' ||
          tour.tier === 'Premier' ||
          tour.tier === 'Showdown' ||
          tour.format === 'SwissKnockout' ||
          slot.slotId === 'GF' ||
          slot.slotId === 'WF' ||
          slot.slotId === 'LF';
        const matchFormat: 'MD1' | 'MD3' = isBigSeries ? 'MD3' : tour.matchFormat;

        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: slot.label,
          format: matchFormat,
          teamAId: slot.teamAId,
          teamBId: slot.teamBId,
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        slot.matchId = m.id;

        const groupName = this.getSlotBracketGroupName(slot);
        let br = tour.brackets.find((b) => b.name === groupName);
        if (!br) {
          br = { name: groupName, matchIds: [] };
          tour.brackets.push(br);
        }
        br.matchIds.push(m.id);
      }
    }
  }

  private seedEightTeamsIntoSlots(tour: Tournament, orderedTeamIds: string[], scheduledAt: number) {
    const seeds = orderedTeamIds.slice(0, 8);
    if (seeds.length < 8 || !tour.bracketSlots) {
      this.spawnNextKnockoutRound(tour, orderedTeamIds, scheduledAt);
      return;
    }

    const pairs: [string, number, number][] = tour.hasDoubleElim
      ? [
          ['WQF1', 0, 7],
          ['WQF2', 3, 4],
          ['WQF3', 1, 6],
          ['WQF4', 2, 5],
        ]
      : [
          ['QF1', 0, 7],
          ['QF2', 3, 4],
          ['QF3', 1, 6],
          ['QF4', 2, 5],
        ];

    for (const [slotId, idxA, idxB] of pairs) {
      const slot = tour.bracketSlots.find((s) => s.slotId === slotId);
      if (slot) {
        slot.teamAId = seeds[idxA];
        slot.teamBId = seeds[idxB];
      }
    }
    this.populateAndScheduleReadySlots(tour, scheduledAt);
  }

  private propagateBracketSlotResult(tour: Tournament, slot: BracketSlot, winnerId: string, loserId: string, now: number) {
    if (!tour.bracketSlots) return;
    slot.winnerId = winnerId;
    slot.loserId = loserId;

    const assign = (targetSlotId: string, side: 'A' | 'B', teamId: string) => {
      const target = tour.bracketSlots?.find((s) => s.slotId === targetSlotId);
      if (!target) return;
      if (side === 'A' && !target.teamAId) target.teamAId = teamId;
      else if (side === 'B' && !target.teamBId) target.teamBId = teamId;
    };

    switch (slot.slotId) {
      // Double Elimination mappings
      case 'WQF1':
        assign('WSF1', 'A', winnerId);
        assign('LR1_1', 'A', loserId);
        break;
      case 'WQF2':
        assign('WSF1', 'B', winnerId);
        assign('LR1_1', 'B', loserId);
        break;
      case 'WQF3':
        assign('WSF2', 'A', winnerId);
        assign('LR1_2', 'A', loserId);
        break;
      case 'WQF4':
        assign('WSF2', 'B', winnerId);
        assign('LR1_2', 'B', loserId);
        break;
      case 'WSF1':
        assign('WF', 'A', winnerId);
        assign('LQF2', 'B', loserId);
        break;
      case 'WSF2':
        assign('WF', 'B', winnerId);
        assign('LQF1', 'B', loserId);
        break;
      case 'LR1_1':
        assign('LQF1', 'A', winnerId);
        break;
      case 'LR1_2':
        assign('LQF2', 'A', winnerId);
        break;
      case 'LQF1':
        assign('LSF', 'A', winnerId);
        break;
      case 'LQF2':
        assign('LSF', 'B', winnerId);
        break;
      case 'LSF':
        assign('LF', 'B', winnerId);
        break;
      case 'WF':
        assign('GF', 'A', winnerId);
        assign('LF', 'A', loserId);
        break;
      case 'LF':
        assign('GF', 'B', winnerId);
        break;
      // Single Elimination mappings
      case 'QF1':
        assign('SF1', 'A', winnerId);
        break;
      case 'QF2':
        assign('SF1', 'B', winnerId);
        break;
      case 'QF3':
        assign('SF2', 'A', winnerId);
        break;
      case 'QF4':
        assign('SF2', 'B', winnerId);
        break;
      case 'SF1':
        assign('GF', 'A', winnerId);
        break;
      case 'SF2':
        assign('GF', 'B', winnerId);
        break;
      case 'GF':
        this.crownTournamentChampion(tour, winnerId, now);
        return;
    }

    this.populateAndScheduleReadySlots(tour, now + getInterRoundDelayMs(tour.tier, true));
  }

  private onMatchFinishedInTournament(match: Match, now: number) {
    const tour = this.world.tournaments[match.tournamentId];
    if (!tour || tour.status === 'finished') return;

    if (tour.format === 'Argentino' && tour.argentineStage) {
      this.advanceArgentineTournament(tour, match, now);
      return;
    }

    if (tour.format === 'RoundRobin') {
      const allDone = tour.brackets.every((b) =>
        b.matchIds.every((id) => this.world.matches[id]?.status === 'finished')
      );
      if (allDone) {
        tour.status = 'finished';
        tour.finishedAt = now;
        this.recordTournamentPlacements(tour, now, false);
      }
      return;
    }

    // Check if match belongs to a structured BracketSlot (DoubleElim, Open Knockout, or Swiss Playoffs)
    if (tour.bracketSlots && tour.bracketSlots.length > 0) {
      const slot = tour.bracketSlots.find((s) => s.matchId === match.id);
      if (slot && match.winnerId) {
        const loserId = match.winnerId === match.teamAId ? match.teamBId : match.teamAId;
        this.propagateBracketSlotResult(tour, slot, match.winnerId, loserId, now);
        return;
      }
    }

    if (tour.tier === 'RMR' && tour.format !== 'SwissKnockout') {
      const currentBracket = tour.brackets[tour.brackets.length - 1];
      if (!currentBracket) return;
      const allDone = currentBracket.matchIds.every(
        (id) => this.world.matches[id]?.status === 'finished'
      );
      if (!allDone) return;
      const qualifiers = currentBracket.matchIds
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((w): w is string => Boolean(w));
      tour.status = 'finished';
      tour.finishedAt = now;
      tour.winnerId = qualifiers[0] ?? null;
      this.recordTournamentPlacements(tour, now, true);
      this.launchMajorAfterRmr(qualifiers, now);
      return;
    }

    if (tour.format === 'Knockout' || tour.format === 'DoubleElim') {
      const currentBracket = tour.brackets[tour.brackets.length - 1];
      if (!currentBracket) return;
      const allDone = currentBracket.matchIds.every(
        (id) => this.world.matches[id]?.status === 'finished'
      );
      if (!allDone) return;

      const winners = currentBracket.matchIds
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((w): w is string => Boolean(w));

      if (winners.length === 1) {
        this.crownTournamentChampion(tour, winners[0], now);
      } else {
        this.spawnNextKnockoutRound(tour, winners, now + getInterRoundDelayMs(tour.tier, true));
      }
      return;
    }

    if (tour.format === 'SwissKnockout') {
      const inPlayoffs =
        Boolean(tour.bracketSlots?.some((s) => Boolean(s.matchId))) ||
        tour.brackets.some(
          (b) => b.name.includes('Quartas') || b.name.includes('Semifinal') || b.name.includes('Final')
        );

      if (!inPlayoffs) {
        const winsTarget = tour.winsToQualify ?? 3;
        const lossesTarget = tour.lossesToEliminate ?? 3;
        const winRow = tour.swissTable.find((s) => s.teamId === match.winnerId);
        const loserId = match.winnerId === match.teamAId ? match.teamBId : match.teamAId;
        const loseRow = tour.swissTable.find((s) => s.teamId === loserId);
        const rDiff =
          match.maps.reduce((s, m) => s + (m.scoreA - m.scoreB), 0) *
          (match.winnerId === match.teamAId ? 1 : -1);

        if (winRow) {
          winRow.wins += 1;
          winRow.roundDiff += Math.abs(rDiff);
          if (winRow.wins >= winsTarget) winRow.qualified = true;
        }
        if (loseRow) {
          loseRow.losses += 1;
          loseRow.roundDiff -= Math.abs(rDiff);
          if (loseRow.losses >= lossesTarget) loseRow.eliminated = true;
        }

        const latestRound = tour.brackets[tour.brackets.length - 1];
        const roundDone = latestRound?.matchIds.every(
          (id) => this.world.matches[id]?.status === 'finished'
        );
        if (!roundDone) return;

        const remainingActive = tour.swissTable.filter((s) => !s.qualified && !s.eliminated);
        const maxSwissRounds = winsTarget === 3 ? 5 : 3;
        if (remainingActive.length >= 2 && tour.swissRound < maxSwissRounds) {
          this.spawnNextSwissRound(tour, now + getInterRoundDelayMs(tour.tier, false));
        } else {
          const qualifyCount =
            tour.tier === 'Relegation'
              ? (tour.relegationSpots ?? 3)
              : tour.maxTeams <= 8
              ? 4
              : 8;
          const qualifiers = [...tour.swissTable]
            .sort(
              (a, b) =>
                Number(b.qualified) - Number(a.qualified) ||
                b.wins - a.wins ||
                a.losses - b.losses ||
                b.roundDiff - a.roundDiff
            )
            .slice(0, qualifyCount)
            .map((s) => s.teamId);

          if (tour.tier === 'RMR') {
            tour.status = 'finished';
            tour.finishedAt = now;
            tour.winnerId = qualifiers[0] ?? null;
            this.recordTournamentPlacements(tour, now, true);
            this.launchMajorAfterRmr(qualifiers, now);
            return;
          }

          if (tour.tier === 'Relegation') {
            tour.status = 'finished';
            tour.finishedAt = now;
            tour.winnerId = qualifiers[0] ?? null;
            this.recordTournamentPlacements(tour, now, true);
            this.applyDailyRelegationResults(tour, qualifiers, now);
            return;
          }

          const playoffDelay = getInterRoundDelayMs(tour.tier, true);
          if (tour.bracketSlots && tour.bracketSlots.length > 0) {
            if (qualifyCount === 4) {
              this.seedFourTeamsIntoSlots(tour, qualifiers, now + playoffDelay);
            } else {
              this.seedEightTeamsIntoSlots(tour, qualifiers, now + playoffDelay);
            }
          } else {
            this.spawnNextKnockoutRound(tour, qualifiers, now + playoffDelay);
          }
        }
      } else {
        const latest = tour.brackets[tour.brackets.length - 1];
        const allDone = latest?.matchIds.every(
          (id) => this.world.matches[id]?.status === 'finished'
        );
        if (!allDone) return;
        const winners = latest.matchIds
          .map((id) => this.world.matches[id]?.winnerId)
          .filter((w): w is string => Boolean(w));
        if (winners.length === 1) {
          this.crownTournamentChampion(tour, winners[0], now);
        } else {
          this.spawnNextKnockoutRound(tour, winners, now + getInterRoundDelayMs(tour.tier, true));
        }
      }
    }
  }

  private appendTeamTournamentRecord(team: Team, record: TeamTournamentRecord) {
    if (!Array.isArray(team.tournamentHistory)) {
      team.tournamentHistory = [];
    }
    if (team.tournamentHistory.some((r) => r.tournamentId === record.tournamentId)) {
      return;
    }
    team.tournamentHistory.unshift(record);
    if (team.tournamentHistory.length > 40) {
      team.tournamentHistory = team.tournamentHistory.slice(0, 40);
    }
  }

  private recordTournamentPlacements(tour: Tournament, now: number, distributeRunnerUpPrizes = true) {
    if (tour.tier === 'Scrim') return;
    const totalTeams = Math.max(2, tour.participantIds.length);
    const placements = new Map<string, { placement: number; label: string; isTitle: boolean; prize: number }>();

    if (tour.format === 'Argentino' && tour.argentineStage) {
      const arg = tour.argentineStage;
      const goldFinal = arg.goldBracketMatchIds.final ? this.world.matches[arg.goldBracketMatchIds.final] : null;
      const silverFinal = arg.silverBracketMatchIds.final ? this.world.matches[arg.silverBracketMatchIds.final] : null;
      const goldSfLosers = new Set(
        arg.goldBracketMatchIds.sf
          .map((id) => this.world.matches[id])
          .filter((m): m is Match => Boolean(m && m.winnerId))
          .map((m) => (m.winnerId === m.teamAId ? m.teamBId : m.teamAId))
      );
      const goldQfLosers = new Set(
        arg.goldBracketMatchIds.qf
          .map((id) => this.world.matches[id])
          .filter((m): m is Match => Boolean(m && m.winnerId))
          .map((m) => (m.winnerId === m.teamAId ? m.teamBId : m.teamAId))
      );
      const silverRunnerUp =
        silverFinal && silverFinal.winnerId
          ? silverFinal.winnerId === silverFinal.teamAId
            ? silverFinal.teamBId
            : silverFinal.teamAId
          : null;

      if (arg.goldChampionId) {
        placements.set(arg.goldChampionId, {
          placement: 1,
          label: '1º (Campeão Chave Ouro)',
          isTitle: true,
          prize: Math.round(tour.prizePool * 0.45),
        });
      }
      const goldRunner =
        arg.goldRunnerUpId ??
        (goldFinal && goldFinal.winnerId
          ? goldFinal.winnerId === goldFinal.teamAId
            ? goldFinal.teamBId
            : goldFinal.teamAId
          : null);
      if (goldRunner && !placements.has(goldRunner)) {
        placements.set(goldRunner, {
          placement: 2,
          label: '2º (Vice Chave Ouro)',
          isTitle: false,
          prize: Math.round(tour.prizePool * 0.22),
        });
      }
      for (const tid of goldSfLosers) {
        if (!placements.has(tid)) {
          placements.set(tid, {
            placement: 3,
            label: '3º–4º (Semifinal Ouro)',
            isTitle: false,
            prize: Math.round(tour.prizePool * 0.09),
          });
        }
      }
      for (const tid of goldQfLosers) {
        if (!placements.has(tid)) {
          placements.set(tid, {
            placement: 5,
            label: '5º–8º (Quartas Ouro)',
            isTitle: false,
            prize: Math.round(tour.prizePool * 0.05),
          });
        }
      }
      if (arg.silverChampionId && !placements.has(arg.silverChampionId)) {
        placements.set(arg.silverChampionId, {
          placement: 9,
          label: '9º (Campeão Sobrevivência)',
          isTitle: false,
          prize: Math.round(tour.prizePool * 0.07),
        });
      }
      if (silverRunnerUp && !placements.has(silverRunnerUp)) {
        placements.set(silverRunnerUp, {
          placement: 10,
          label: '10º (Final Sobrevivência)',
          isTitle: false,
          prize: Math.round(tour.prizePool * 0.045),
        });
      }
      const allSortedZones = [...this.sortArgentineZoneRows(arg.zoneA), ...this.sortArgentineZoneRows(arg.zoneB)].sort(
        (a, b) => b.points - a.points || b.regWins - a.regWins || (b.roundsWon - b.roundsLost) - (a.roundsWon - a.roundsLost)
      );
      allSortedZones.forEach((row, idx) => {
        if (!placements.has(row.teamId)) {
          placements.set(row.teamId, {
            placement: Math.max(11, idx + 1),
            label: `Chave Prata (${row.points} pts)`,
            isTitle: false,
            prize: Math.round(tour.prizePool * 0.025),
          });
        }
      });
    } else if (tour.tier === 'Divisão' && tour.divisionFilter) {
      const divTeams = tour.participantIds
        .map((id) => this.world.teams[id])
        .filter((t): t is Team => Boolean(t))
        .sort(
          (a, b) =>
            b.divisionPoints - a.divisionPoints ||
            b.divisionWins - a.divisionWins ||
            b.divisionRoundsWon - b.divisionRoundsLost - (a.divisionRoundsWon - a.divisionRoundsLost)
        );
      divTeams.forEach((t, idx) => {
        const place = idx + 1;
        placements.set(t.id, {
          placement: place,
          label: place === 1 ? `1º (Campeão Div. ${tour.divisionFilter})` : `${place}º lugar`,
          isTitle: place === 1,
          prize: place === 1 ? Math.round(tour.prizePool * 0.5) : place === 2 ? Math.round(tour.prizePool * 0.25) : place === 3 ? Math.round(tour.prizePool * 0.15) : 0,
        });
      });
    } else if (tour.tier === 'RMR') {
      if (tour.swissTable.length > 0) {
        const sortedSwiss = [...tour.swissTable].sort(
          (a, b) =>
            Number(b.qualified) - Number(a.qualified) ||
            b.wins - a.wins ||
            a.losses - b.losses ||
            b.roundDiff - a.roundDiff
        );
        const qualPrize = Math.round(tour.prizePool / 4);
        sortedSwiss.forEach((row, idx) => {
          const isQual = row.qualified || idx < 4;
          if (isQual) {
            const topBucket = row.losses === 0;
            placements.set(row.teamId, {
              placement: topBucket ? 1 : 3,
              label: topBucket
                ? `1º–2º (Classificado ao Major · ${row.wins}V-${row.losses}D)`
                : `3º–4º (Classificado ao Major · ${row.wins}V-${row.losses}D)`,
              isTitle: false,
              prize: qualPrize,
            });
          } else {
            const wonOne = row.wins >= 1;
            placements.set(row.teamId, {
              placement: wonOne ? 5 : 7,
              label: wonOne
                ? `5º–6º (Eliminado no RMR · ${row.wins}V-${row.losses}D)`
                : `7º–8º (Eliminado no RMR · ${row.wins}V-${row.losses}D)`,
              isTitle: false,
              prize: 0,
            });
          }
        });
      } else {
        const lastBracket = tour.brackets[tour.brackets.length - 1];
        const qualifiers = new Set(
          (lastBracket?.matchIds ?? [])
            .map((id) => this.world.matches[id]?.winnerId)
            .filter((w): w is string => Boolean(w))
        );
        tour.participantIds.forEach((tid) => {
          if (qualifiers.has(tid)) {
            placements.set(tid, {
              placement: 1,
              label: '1º–4º (Classificado ao Major)',
              isTitle: false,
              prize: Math.round(tour.prizePool / 4),
            });
          } else {
            placements.set(tid, {
              placement: 5,
              label: '5º–8º (Eliminado no RMR)',
              isTitle: false,
              prize: 0,
            });
          }
        });
      }
    } else if (tour.tier === 'Relegation') {
      const upperDiv = tour.relegationUpperDiv ?? 1;
      const lowerDiv = upperDiv + 1;
      const spots = tour.relegationSpots ?? 3;
      const sortedSwiss = [...tour.swissTable].sort(
        (a, b) =>
          Number(b.qualified) - Number(a.qualified) ||
          b.wins - a.wins ||
          a.losses - b.losses ||
          b.roundDiff - a.roundDiff
      );
      const spotPrize = Math.round(tour.prizePool / spots);
      sortedSwiss.forEach((row, idx) => {
        const wonSpot = row.qualified || idx < spots;
        if (wonSpot) {
          placements.set(row.teamId, {
            placement: idx + 1,
            label: `${idx + 1}º (Vaga Div. ${upperDiv} · ${row.wins}V-${row.losses}D)`,
            isTitle: false,
            prize: spotPrize,
          });
        } else {
          placements.set(row.teamId, {
            placement: idx + 1,
            label: `${idx + 1}º (Div. ${lowerDiv} · ${row.wins}V-${row.losses}D)`,
            isTitle: false,
            prize: 0,
          });
        }
      });
    } else {
      // Cup / Playoffs / DoubleElim / SwissKnockout
      if (tour.winnerId) {
        placements.set(tour.winnerId, {
          placement: 1,
          label: '1º (Campeão)',
          isTitle: true,
          prize: Math.round(tour.prizePool * 0.55),
        });
      }

      if (tour.bracketSlots && tour.bracketSlots.length > 0) {
        const bySlot = new Map(tour.bracketSlots.map((s) => [s.slotId, s]));
        const gf = bySlot.get('GF');
        if (gf?.loserId && !placements.has(gf.loserId)) {
          placements.set(gf.loserId, {
            placement: 2,
            label: '2º (Vice-Campeão)',
            isTitle: false,
            prize: Math.round(tour.prizePool * 0.25),
          });
        }

        if (tour.hasDoubleElim) {
          const lf = bySlot.get('LF');
          if (lf?.loserId && !placements.has(lf.loserId)) {
            placements.set(lf.loserId, {
              placement: 3,
              label: '3º lugar',
              isTitle: false,
              prize: Math.round(tour.prizePool * 0.12),
            });
          }
          const lsf = bySlot.get('LSF');
          if (lsf?.loserId && !placements.has(lsf.loserId)) {
            placements.set(lsf.loserId, {
              placement: 4,
              label: '4º lugar',
              isTitle: false,
              prize: Math.round(tour.prizePool * 0.08),
            });
          }
          for (const sid of ['LQF1', 'LQF2']) {
            const sl = bySlot.get(sid);
            if (sl?.loserId && !placements.has(sl.loserId)) {
              placements.set(sl.loserId, {
                placement: 5,
                label: '5º–6º',
                isTitle: false,
                prize: 0,
              });
            }
          }
          for (const sid of ['LR1_1', 'LR1_2']) {
            const sl = bySlot.get(sid);
            if (sl?.loserId && !placements.has(sl.loserId)) {
              placements.set(sl.loserId, {
                placement: 7,
                label: '7º–8º',
                isTitle: false,
                prize: 0,
              });
            }
          }
        } else {
          for (const sid of ['SF1', 'SF2']) {
            const sl = bySlot.get(sid);
            if (sl?.loserId && !placements.has(sl.loserId)) {
              placements.set(sl.loserId, {
                placement: 3,
                label: '3º–4º',
                isTitle: false,
                prize: Math.round(tour.prizePool * 0.1),
              });
            }
          }
          for (const sid of ['QF1', 'QF2', 'QF3', 'QF4']) {
            const sl = bySlot.get(sid);
            if (sl?.loserId && !placements.has(sl.loserId)) {
              placements.set(sl.loserId, {
                placement: 5,
                label: '5º–8º',
                isTitle: false,
                prize: 0,
              });
            }
          }
        }
      } else if (tour.brackets.length > 0) {
        // Legacy knockout brackets without structured slots
        const reversed = [...tour.brackets].reverse();
        reversed.forEach((br, idx) => {
          for (const mid of br.matchIds) {
            const m = this.world.matches[mid];
            if (!m || !m.winnerId) continue;
            const loserId = m.winnerId === m.teamAId ? m.teamBId : m.teamAId;
            if (placements.has(loserId)) continue;
            if (idx === 0) {
              placements.set(loserId, {
                placement: 2,
                label: '2º (Vice-Campeão)',
                isTitle: false,
                prize: Math.round(tour.prizePool * 0.25),
              });
            } else if (idx === 1) {
              placements.set(loserId, {
                placement: 3,
                label: '3º–4º',
                isTitle: false,
                prize: Math.round(tour.prizePool * 0.1),
              });
            } else {
              placements.set(loserId, {
                placement: 5,
                label: '5º–8º',
                isTitle: false,
                prize: 0,
              });
            }
          }
        });
      }

      // Swiss-eliminated teams ranked precisely by Swiss record
      if (tour.swissTable.length > 0) {
        const remainingSwiss = [...tour.swissTable]
          .filter((s) => !placements.has(s.teamId))
          .sort(
            (a, b) =>
              b.wins - a.wins ||
              a.losses - b.losses ||
              b.roundDiff - a.roundDiff
          );
        const startRank = tour.maxTeams <= 8 ? Math.max(5, placements.size + 1) : Math.max(9, placements.size + 1);
        remainingSwiss.forEach((row, idx) => {
          const rank = startRank + idx;
          const label =
            tour.maxTeams <= 8
              ? row.wins >= 1
                ? `5º–6º (${row.wins}V-${row.losses}D Suíça)`
                : `7º–8º (${row.wins}V-${row.losses}D Suíça)`
              : `${rank}º (${row.wins}V-${row.losses}D Suíça)`;
          placements.set(row.teamId, {
            placement: tour.maxTeams <= 8 ? (row.wins >= 1 ? 5 : 7) : rank,
            label,
            isTitle: false,
            prize: 0,
          });
        });
      }

      // Fallback for any other participant not matched above (participation share helps cover tournament payroll!)
      const fallbackRank = Math.max(2, placements.size + 1);
      for (const tid of tour.participantIds) {
        if (!placements.has(tid)) {
          placements.set(tid, {
            placement: fallbackRank,
            label: `${fallbackRank}º lugar`,
            isTitle: false,
            prize: Math.round(tour.prizePool * 0.03),
          });
        }
      }
    }

    // Ensure every participant gets at least a 3% participation payout in cups/Majors/RMRs if prize was 0
    for (const [tid, info] of placements.entries()) {
      if (info.prize <= 0 && tour.prizePool > 0) {
        info.prize = Math.round(tour.prizePool * 0.03);
        placements.set(tid, info);
      }
    }

    for (const [teamId, info] of placements.entries()) {
      const team = this.world.teams[teamId];
      if (!team) continue;
      if (distributeRunnerUpPrizes && info.placement >= 2 && info.prize > 0) {
        team.cash += info.prize;
      }

      // Track tournament performance streak for AI coach/roster shakeups
      if (tour.tier !== 'Relegation') {
        if (info.placement <= 3) {
          team.poorTournamentsStreak = 0;
        } else if (info.placement > Math.ceil(totalTeams / 2)) {
          team.poorTournamentsStreak = (team.poorTournamentsStreak ?? 0) + 1;
        }
      }

      // Major Sticker Capsule tier upgrade + bonus royalties for Playoffs (Legends) & Champion
      if (tour.tier === 'Major' && info.placement <= 8) {
        const cap = (team.stickerCapsules ?? []).find((c) => c.tournamentId === tour.id);
        const bonusRoyalty = info.isTitle ? 480_000 : info.placement <= 4 ? 280_000 : 180_000;
        if (cap) {
          cap.tier = info.isTitle ? 'Champions' : 'Legends';
          cap.royaltyEarned += bonusRoyalty;
          team.cash += bonusRoyalty;
          if (team.isHuman) {
            this.pushTeamNotification(
              team.id,
              {
                category: 'club',
                title: `Bônus de Stickers ${cap.tier} do Major!`,
                body: `A venda da cápsula ${cap.tier} da [${team.tag}] rendeu mais +$${bonusRoyalty.toLocaleString('pt-BR')} em royalties!`,
                actionTab: 'team',
              },
              now
            );
          }
        }
      }

      this.appendTeamTournamentRecord(team, {
        tournamentId: tour.id,
        tournamentName: tour.name,
        tier: tour.tier,
        seasonNumber: this.world.seasonNumber,
        placement: info.placement,
        placementLabel: info.label,
        totalTeams,
        isTitle: info.isTitle,
        prizeWon: info.prize,
        finishedAt: now,
      });

      // 1) Passive Youth Evolution in the Club's Academy Pipeline after every tournament!
      this.evolveTeamAcademyPipelineAfterTournament(team, now);

      // 2) Per-Tournament Financial Close: Salaries deducted + Arena/Store/Sponsor revenues + Agent/Company/President Rescues!
      this.settlePostTournamentFinances(team, tour, info, now);

      if (distributeRunnerUpPrizes) {
        if (info.isTitle) {
          const champMgr = team.managerId ? this.world.managers?.[team.managerId] : null;
          if (champMgr) {
            const titleXp = tour.tier === 'Major' ? 650 : tour.tier === 'Masters' ? 320 : tour.tier === 'Regional' ? 220 : 140;
            const titleRep = tour.tier === 'Major' ? 8 : tour.tier === 'Masters' ? 4 : 2;
            grantManagerCareerXp(champMgr, team, {
              xpGain: titleXp,
              repDelta: titleRep,
              titleWon: true,
            });
          }
          const champCoach = team.coachId ? this.world.coaches?.[team.coachId] : null;
          if (champCoach) {
            champCoach.titlesWon += 1;
            champCoach.reputation = clamp(champCoach.reputation + (tour.tier === 'Major' ? 4 : 1), 25, 99);
          }
        }
        this.studyTeamTournamentTrajectory(team, tour, info.placement, totalTeams, now);
      }
    }

    // Spawn 5 fresh 90+ OVR superstar auctions (1 of each role: IGL, AWPer, Entry, Rifler, Lurker) at the end of every finished tournament!
    if (distributeRunnerUpPrizes) {
      this.spawnPostTournamentSuperstarAuctions(tour, now);
    }
  }

  private evolveTeamAcademyPipelineAfterTournament(team: Team, now: number) {
    team.academyPipeline = team.academyPipeline ?? [];
    const acadLv = team.hq?.academyHub ?? 0;

    // Auto-stock 1 fresh youth prospect when Academy Hub >= 1 and pipeline has < 3 prospects
    if (acadLv >= 1 && team.academyPipeline.length < 3) {
      const hqCity = team.hqCityId ? getCityById(team.hqCityId) : undefined;
      const isWonderkid = acadLv >= 8 ? Math.random() < 0.45 : acadLv >= 5 ? Math.random() < 0.2 : false;
      const baseOvr = clamp(62 + Math.round(acadLv * 1.9) + (isWonderkid ? 4 : 0) + randInt(-2, 2), 62, 85);
      const prospect = createPlayer({
        baseOvr,
        role: pick(ROLES),
        teamId: null,
        isStarter: false,
        isAcademy: true,
        isWonderkid,
        potentialOverride: isWonderkid ? 5 : acadLv >= 6 ? randInt(4, 5) : randInt(3, 5),
        age: randInt(16, 18),
      });
      if (hqCity) prospect.nationality = hqCity.countryCode;
      prospect.homegrownClubId = team.id;
      prospect.homegrownClubTag = team.tag;
      prospect.originTeamId = team.id;
      refreshPlayerValuation(prospect);
      team.academyPipeline.push(prospect);
    }

    // Passively evolve every waiting youth prospect scaled by Academy Hub level (up to 10/10!)
    const maxCap = Math.min(89, 71 + acadLv * 2);
    const evolveChance = clamp(0.28 + acadLv * 0.08, 0.28, 1.0);
    for (const youth of team.academyPipeline) {
      if (youth.overall >= maxCap) continue;
      if (Math.random() > evolveChance) continue;
      const gain = acadLv >= 9 && Math.random() < 0.45 ? 2 : 1;
      youth.attributes.aim = clamp(youth.attributes.aim + gain, 45, 96);
      youth.attributes.reflex = clamp(youth.attributes.reflex + gain, 45, 96);
      youth.attributes.gameSense = clamp(youth.attributes.gameSense + gain, 45, 96);
      youth.attributes.utility = clamp(youth.attributes.utility + gain, 45, 96);
      youth.attributes.clutch = clamp(youth.attributes.clutch + gain, 45, 96);
      youth.overall = clamp(computeOverall(youth.attributes), youth.overall + gain, maxCap);
      if (acadLv >= 8 && youth.overall >= 80) {
        youth.isWonderkid = true;
        youth.potential = 5;
      }
      youth.homegrownClubId = youth.homegrownClubId ?? team.id;
      youth.homegrownClubTag = youth.homegrownClubTag ?? team.tag;
      refreshPlayerValuation(youth);
    }
    this.dirty = true;
    void now;
  }

  private settlePostTournamentFinances(
    team: Team,
    tour: Tournament,
    placementInfo: { placement: number; label: string; isTitle: boolean; prize: number },
    now: number
  ) {
    // Guard against settling the same tournament twice for the same team
    if (team.lastTournamentFinance?.tournamentId === tour.id) return;

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id && !p.isStandIn);
    const citiesMap = this.world.cities ?? {};
    const allTeamsList = Object.values(this.world.teams);
    const fin = computeTeamFinancialSnapshot(team, roster, citiesMap, allTeamsList);
    const crisisInfo = getTeamCityCrisisUpkeepMultiplier(team, citiesMap);

    // 1) Revenues for this tournament (Prize + Arena Box Office + Playoff Host Bonus + Fan Store + Sponsor share)
    const prizeIncome = placementInfo.prize;
    const tierMult =
      tour.tier === 'Major'
        ? 2.4
        : tour.tier === 'Masters'
        ? 1.7
        : tour.tier === 'Regional'
        ? 1.25
        : tour.tier === 'Premier'
        ? 1.35
        : tour.tier === 'Showdown'
        ? 1.15
        : tour.tier === 'Brawl'
        ? 1.0
        : 0.85;

    let arenaBoxOfficeIncome = 0;
    let arenaPlayoffHostBonus = 0;
    if (team.arena) {
      const cap = team.arena.capacity ?? 4000;
      const vipMult = 1 + (team.arena.vipLevel ?? 1) * 0.08;
      const mallMult = 1 + (team.arena.merchMallLevel ?? 1) * 0.06;
      const attendanceRate = clamp(0.42 + Math.min(0.55, (team.fanbase ?? 3000) / Math.max(8000, cap * 1.4)), 0.42, 0.97);
      const rawBoxOffice = Math.round(cap * attendanceRate * 0.55 * vipMult * mallMult * tierMult);
      arenaBoxOfficeIncome = team.arena.mode === 'owned' ? rawBoxOffice : Math.round(rawBoxOffice * 0.65);

      // Extra playoff / finals hosting revenue for owned arenas (scales hugely for 100k–205k+ mega-stadiums!)
      if (team.arena.mode === 'owned' && (placementInfo.placement <= 4 || cap >= 50_000)) {
        const hostFactor = placementInfo.placement <= 2 ? 0.52 : placementInfo.placement <= 4 ? 0.34 : 0.18;
        arenaPlayoffHostBonus = Math.round(cap * hostFactor * tierMult * (1 + (team.arena.stageLevel ?? 1) * 0.05));
      }
      team.arena.totalTicketRevenue = (team.arena.totalTicketRevenue ?? 0) + arenaBoxOfficeIncome + arenaPlayoffHostBonus;
    }

    let fanStoreIncome = 0;
    if (team.fanStore) {
      const totalStoreLvl = Object.values(team.fanStore.productLevels ?? {}).reduce((s, lv) => s + (lv ?? 0), 0);
      if (totalStoreLvl > 0) {
        const fanFactor = Math.min(2.8, 0.5 + Math.sqrt(Math.max(1000, team.fanbase ?? 2000)) / 240);
        fanStoreIncome = Math.round(totalStoreLvl * 2_200 * fanFactor * fin.cityMerchMult * (placementInfo.placement <= 4 ? 1.2 : 1.0));
        team.fanStore.seasonRevenue = (team.fanStore.seasonRevenue ?? 0) + fanStoreIncome;
        team.fanStore.totalRevenue = (team.fanStore.totalRevenue ?? 0) + fanStoreIncome;
      }
    }

    const activeSponsors = Object.values(team.sponsors ?? {}).filter((s): s is TeamSponsor => Boolean(s));
    const sponsorIncome = Math.round(
      activeSponsors.reduce((s, sp) => s + (sp.weeklyPayout ?? 0), 0) * 0.45
    );

    const extraRevenues = arenaBoxOfficeIncome + arenaPlayoffHostBonus + fanStoreIncome + sponsorIncome;
    const netExtraRevenues = team.isHuman ? this.applyEquityCut(team, extraRevenues) : extraRevenues;
    team.cash += netExtraRevenues;

    // 2) Expenses deducted at the end of EVERY tournament: Player Salaries (minus active Agent co-pay!) + Coach Salary + Upkeep
    let grossPayroll = 0;
    let agentSalaryRelief = 0;
    for (const pl of roster) {
      const wage = pl.loanedFromTeamId
        ? Math.round((pl.salary || 0) * ((pl.loanWageSharePct ?? 60) / 100))
        : (pl.salary || 0);
      grossPayroll += wage;
      if ((pl.agentSalarySharePct ?? 0) > 0 && (pl.agentSalaryTournamentsLeft ?? 0) > 0) {
        const relief = Math.round(wage * ((pl.agentSalarySharePct ?? 0) / 100));
        agentSalaryRelief += relief;
        pl.agentSalaryTournamentsLeft = Math.max(0, (pl.agentSalaryTournamentsLeft ?? 0) - 1);
        if (pl.agentSalaryTournamentsLeft === 0) {
          pl.agentSalarySharePct = 0;
        }
      }
    }
    const netPayrollPaid = Math.max(0, grossPayroll - agentSalaryRelief);
    const activeCoach = team.coachId ? this.world.coaches?.[team.coachId] : null;
    const coachSalaryPaid = activeCoach?.salary ?? 0;

    const arenaUpkeep = team.arena ? computeArenaWeeklyUpkeep(team.arena) : 0;
    const upkeepPaid = Math.round((fin.hqUpkeep + fin.officesUpkeep + arenaUpkeep) * crisisInfo.multiplier * 0.45);
    const totalExpenses = netPayrollPaid + coachSalaryPaid + upkeepPaid;

    team.cash -= totalExpenses;

    const totalIncome = prizeIncome + netExtraRevenues;
    const netBalance = totalIncome - totalExpenses;
    const rescues: TournamentFinancialRescue[] = [];

    // 3) Financial Rescue Package when Payroll > Revenue leaves club short on cash
    // IMPORTANT: Player morale is NEVER penalized and Auction/Free-Agent Shield is NEVER lost!
    // Instead, an Agent (for % of player rights), an Autonomous Company, or the Club President steps in to help!
    if (team.cash < 25_000) {
      // 3a) Agent Co-Pay Rescue: pays immediate salary support + co-pays 40% of top-salary player for 5 tournaments in exchange for 25% of their rights!
      const highWagePlayer = roster
        .filter((p) => !p.loanedFromTeamId && !(p.agentEquityPct && p.agentEquityPct > 0))
        .sort((a, b) => b.salary - a.salary)[0];
      if (highWagePlayer) {
        const agentName = highWagePlayer.agent?.name ?? 'Apex Sports Agency';
        const needed = Math.max(30_000, 35_000 - team.cash);
        const agentSupport = Math.min(needed, Math.max(30_000, Math.round(highWagePlayer.salary * 3.5)));
        const equityPct = 25;
        const sharePct = 40;
        team.cash += agentSupport;
        highWagePlayer.agentSalarySharePct = sharePct;
        highWagePlayer.agentSalaryTournamentsLeft = 5;
        highWagePlayer.agentSalarySponsorName = agentName;
        highWagePlayer.agentEquityPct = equityPct;
        rescues.push({
          source: 'agent',
          actorName: agentName,
          amount: agentSupport,
          detail: `Cobriu $${agentSupport.toLocaleString('pt-BR')} da folha e pagará ${sharePct}% do salário de ${highWagePlayer.nickname} por 5 campeonatos em troca de ${equityPct}% do passe.`,
        });
        if (agentSupport >= 60_000) {
          this.pushNews(
            'MERCADO',
            `APOIO DE AGENTE: ${agentName} ajuda ${team.name} na folha de ${highWagePlayer.nickname}!`,
            `O agente injetou $${agentSupport.toLocaleString('pt-BR')} e vai bancar ${sharePct}% dos salários do atleta pelos próximos 5 campeonatos em troca de ${equityPct}% dos direitos econômicos.`,
            [team.id],
            now
          );
        }
      }

      // 3b) Autonomous Company Rescue: wealthy company steps in to help cover remaining payroll gap!
      if (team.cash < 25_000 && this.world.companies) {
        const companies = Object.values(this.world.companies)
          .filter((c) => c.cash >= 140_000)
          .sort((a, b) => {
            const sameCityA = a.hqCityId === team.hqCityId || (a.officeCityIds ?? []).includes(team.hqCityId ?? '') ? 1 : 0;
            const sameCityB = b.hqCityId === team.hqCityId || (b.officeCityIds ?? []).includes(team.hqCityId ?? '') ? 1 : 0;
            return sameCityB - sameCityA || b.cash - a.cash;
          });
        const comp = companies[0];
        if (comp) {
          const needed = Math.max(35_000, 40_000 - team.cash);
          const grant = Math.min(needed, Math.round(comp.cash * 0.16));
          if (grant >= 20_000) {
            comp.cash -= grant;
            comp.totalInvested = (comp.totalInvested ?? 0) + grant;
            team.cash += grant;
            comp.investmentsLog = comp.investmentsLog ?? [];
            comp.investmentsLog.unshift({
              id: uid('cinv'),
              type: 'sponsor_club',
              targetLabel: team.name,
              amount: grant,
              note: `Aporte emergencial de folha pós-${tour.name}`,
              timestamp: now,
            });
            comp.investmentsLog = comp.investmentsLog.slice(0, 25);
            rescues.push({
              source: 'company',
              actorName: comp.name,
              amount: grant,
              detail: `A empresa ${comp.name} (Pres. ${comp.presidentName}) aportou $${grant.toLocaleString('pt-BR')} para equilibrar a folha salarial.`,
            });
            this.pushNews(
              'MERCADO',
              `RESGATE EMPRESARIAL: ${comp.name} injeta $${grant.toLocaleString('pt-BR')} na ${team.name}!`,
              `Presidida por ${comp.presidentName}, a empresa parceira ajudou a cobrir a folha salarial pós-${tour.name} sem afetar o elenco.`,
              [team.id],
              now
            );
          }
        }
      }

      // 3c) Club President Personal Rescue!
      if (team.cash < 20_000 && team.president && (team.president.personalWealth ?? 0) >= 25_000) {
        const needed = Math.max(25_000, 30_000 - team.cash);
        const presGrant = Math.min(needed, team.president.personalWealth);
        team.president.personalWealth -= presGrant;
        team.president.injectedThisSeason = (team.president.injectedThisSeason ?? 0) + presGrant;
        team.cash += presGrant;
        rescues.push({
          source: 'president',
          actorName: team.president.name,
          amount: presGrant,
          detail: `O presidente ${team.president.name} colocou $${presGrant.toLocaleString('pt-BR')} do bolso pessoal para manter os salários em dia.`,
        });
      }

      // Hard floor safeguard so cash never stays negative
      if (team.cash < 5_000) {
        team.cash = 5_000;
      }
    }

    const report: TournamentFinancialReport = {
      tournamentId: tour.id,
      tournamentName: tour.name,
      tier: tour.tier,
      placementLabel: placementInfo.label,
      finishedAt: now,
      prizeIncome,
      arenaBoxOfficeIncome,
      arenaPlayoffHostBonus,
      fanStoreIncome,
      sponsorIncome,
      totalIncome,
      grossPayroll,
      agentSalaryRelief,
      netPayrollPaid,
      coachSalaryPaid,
      upkeepPaid,
      cityCrisisMultiplier: crisisInfo.multiplier,
      totalExpenses,
      netBalance,
      rescues,
    };

    team.lastTournamentFinance = report;
    team.recentTournamentFinances = [report, ...(team.recentTournamentFinances ?? [])].slice(0, 6);

    if (team.isHuman) {
      const rescueText =
        rescues.length > 0
          ? ` Apoio recebido: ${rescues.map((r) => `${r.actorName} (+$${r.amount.toLocaleString('pt-BR')})`).join(', ')}.`
          : '';
      this.pushTeamNotification(
        team.id,
        {
          category: 'club',
          title: `Extrato Pós-Campeonato (${tour.name}): ${netBalance >= 0 ? '+' : ''}$${netBalance.toLocaleString('pt-BR')}`,
          body: `Receitas: $${totalIncome.toLocaleString('pt-BR')} (Prêmio $${prizeIncome.toLocaleString('pt-BR')} · Estádio $${(arenaBoxOfficeIncome + arenaPlayoffHostBonus).toLocaleString('pt-BR')} · Loja $${fanStoreIncome.toLocaleString('pt-BR')}) | Folha & Custos: -$${totalExpenses.toLocaleString('pt-BR')}.${rescueText}`,
          actionTab: 'team',
        },
        now
      );
    }
    this.dirty = true;
  }

  private studyTeamTournamentTrajectory(
    team: Team,
    tour: Tournament,
    placement: number,
    totalTeams: number,
    now: number
  ) {
    const tourMatches = Object.values(this.world.matches).filter(
      (m) =>
        m.tournamentId === tour.id &&
        m.status === 'finished' &&
        (m.teamAId === team.id || m.teamBId === team.id)
    );
    let wins = 0;
    let losses = 0;
    const mapLosses: Partial<Record<CSMap, number>> = {};
    for (const m of tourMatches) {
      const won = m.winnerId === team.id;
      if (won) wins += 1;
      else losses += 1;
      for (const mp of m.maps) {
        if (mp.status === 'finished' && mp.winnerId && mp.winnerId !== team.id) {
          mapLosses[mp.mapName] = (mapLosses[mp.mapName] ?? 0) + 1;
        }
      }
    }

    const worstMapFromLosses = (Object.entries(mapLosses) as [CSMap, number][]).sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0];
    const lowestMasteryMap = [...OFFICIAL_MAPS].sort(
      (a, b) => (team.mapMastery[a] ?? 65) - (team.mapMastery[b] ?? 65)
    )[0];
    const mapToImprove: CSMap = worstMapFromLosses ?? lowestMasteryMap ?? 'Mirage';

    const starters = Object.values(this.world.players).filter(
      (p) => p.teamId === team.id && p.isStarter
    );
    const weakestStarter = [...starters].sort((a, b) => {
      const avgA =
        a.recentRatings.length > 0
          ? a.recentRatings.reduce((s, r) => s + r, 0) / a.recentRatings.length
          : a.overall / 80;
      const avgB =
        b.recentRatings.length > 0
          ? b.recentRatings.reduce((s, r) => s + r, 0) / b.recentRatings.length
          : b.overall / 80;
      return avgA - avgB || a.overall - b.overall;
    })[0];
    const weakestRole: PlayerRole | null = weakestStarter?.role ?? null;

    const ratio = placement / Math.max(2, totalTeams);
    let grade: TournamentPostStudy['grade'];
    let tacticalEdgePct: number;
    let focusLesson: string;

    if (placement <= 2 || ratio <= 0.2) {
      grade = 'Excelente';
      tacticalEdgePct = 1.4;
      focusLesson = `Campanha forte (${placement}º/${totalTeams}, ${wins}V-${losses}D). Manteve a base tática e ajustou detalhes em ${mapToImprove}.`;
    } else if (ratio <= 0.48) {
      grade = 'Sólido';
      tacticalEdgePct = 2.0;
      focusLesson = `Desempenho consistente (${placement}º/${totalTeams}, ${wins}V-${losses}D). Estudou rotações de meio de round e fortaleceu ${mapToImprove}.`;
    } else if (ratio <= 0.72) {
      grade = 'Abaixo';
      tacticalEdgePct = 3.2;
      focusLesson = `Campanha abaixo do esperado (${placement}º/${totalTeams}, ${wins}V-${losses}D). Demo review focado em ${mapToImprove}${weakestRole ? ` e suporte à função ${weakestRole}` : ''}.`;
    } else {
      grade = 'Crítico';
      tacticalEdgePct = 4.2;
      focusLesson = `Revisão profunda pós-eliminação (${placement}º/${totalTeams}, ${wins}V-${losses}D). Reformulou postura CT/TR, protocolo de veto e foco total em ${mapToImprove}${weakestRole ? ` + reforço para ${weakestRole}` : ''}.`;
    }

    team.lastTournamentReview = {
      tournamentId: tour.id,
      tournamentName: tour.name,
      tier: tour.tier,
      placement,
      totalTeams,
      wins,
      losses,
      grade,
      focusLesson,
      weakestRole,
      mapToImprove,
      tacticalEdgePct,
      studiedAt: now,
    };

    const wentPoorly = grade === 'Crítico' || grade === 'Abaixo';

    // Clubs that went poorly apply immediate tactical corrections & demo-study map mastery boost for the next championship
    if (wentPoorly) {
      team.mapMastery[mapToImprove] = clamp((team.mapMastery[mapToImprove] ?? 65) + 2, 40, 99);
    }

    const canAutoAdaptTactics =
      !team.isHuman ||
      (this.isHumanTeamOffline(team, now) && this.getEffectiveAutopilotSettings(team).autoLineupAndTactics);

    if (canAutoAdaptTactics && wentPoorly) {
      const altStyles = TACTICAL_STYLES.filter((s) => s !== team.tactics.style);
      if (altStyles.length > 0) team.tactics.style = pick(altStyles);
      const altCt = CT_FOCUSES.filter((c) => c !== team.tactics.ctFocus);
      if (altCt.length > 0) team.tactics.ctFocus = pick(altCt);
      const altTr = TR_FOCUSES.filter((tr) => tr !== team.tactics.trFocus);
      if (altTr.length > 0) team.tactics.trFocus = pick(altTr);
      team.tactics.preMatchStance = pick(PRE_MATCH_STANCES);
      team.tactics.aggression = clamp(
        team.tactics.aggression >= 60 ? randInt(35, 55) : randInt(58, 78),
        25,
        85
      );
      team.tactics.mapFocus = mapToImprove;
      team.tactics.trainingFocus = grade === 'Crítico' ? 'Noção & Demo Review' : 'Utilitários & Execuções';
      const sortedMaps = [...OFFICIAL_MAPS].sort(
        (a, b) => (team.mapMastery[b] ?? 65) - (team.mapMastery[a] ?? 65)
      );
      team.tactics.vetoPickPriority = sortedMaps[0];
      team.tactics.vetoBanPriority = sortedMaps[sortedMaps.length - 1];
    }

    if (team.isHuman && wentPoorly) {
      this.pushTeamNotification(
        team.id,
        {
          category: 'club',
          title: `Estudo Pós-Torneio (${grade}): ${tour.name}`,
          body: `${focusLesson} Bônus de adaptação (+${tacticalEdgePct.toFixed(1)}%) pronto para o próximo campeonato!`,
          actionTab: 'team',
        },
        now
      );
    }
  }

  private spawnPostTournamentSuperstarAuctions(
    tour: Tournament,
    now: number,
    opts?: { customBuyoutClause?: number; bypassCooldown?: boolean }
  ) {
    if (!this.world.auctions) this.world.auctions = [];

    // Avoid duplicate 5-role burst if another tournament finished within the last 90 seconds (unless ADM forced)
    if (!opts?.bypassCooldown) {
      const recent90Burst = this.world.auctions.filter(
        (a) => a.status === 'active' && a.player.overall >= 90 && now - a.startedAt < 90_000
      );
      if (recent90Burst.length >= 5) return;
    }

    // Keep all active auctions with user/AI bids intact; retire old unbid active auctions if we'd exceed 10 active slots
    const activeWithBids = this.world.auctions.filter(
      (a) => a.status === 'active' && a.endsAt > now && a.bidCount > 0
    );
    const activeNoBids = this.world.auctions
      .filter((a) => a.status === 'active' && a.endsAt > now && a.bidCount === 0)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 3);
    const closed = this.world.auctions
      .filter((a) => a.status !== 'active' || a.endsAt <= now)
      .sort((a, b) => b.endsAt - a.endsAt)
      .slice(0, 6);

    const customBuyout =
      opts?.customBuyoutClause !== undefined &&
      Number.isFinite(Number(opts.customBuyoutClause)) &&
      Number(opts.customBuyoutClause) >= 10_000
        ? clamp(Math.round(Number(opts.customBuyoutClause)), 10_000, 1_000_000_000)
        : null;

    const spawnedNames: string[] = [];
    const newAuctions: PlayerAuction[] = [];
    const coreRoles: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

    for (const role of coreRoles) {
      const targetOvr = randInt(90, 94);
      const star = createPlayer({
        baseOvr: targetOvr,
        role,
        teamId: null,
        isStarter: false,
        isWonderkid: Math.random() < 0.25,
        age: randInt(19, 25),
      });
      // Guarantee OVR is strictly 90+ for every single post-tournament auction superstar
      while (star.overall < 90) {
        star.attributes.aim = Math.min(99, star.attributes.aim + 2);
        star.attributes.reflex = Math.min(99, star.attributes.reflex + 2);
        star.attributes.gameSense = Math.min(99, star.attributes.gameSense + 2);
        star.attributes.utility = Math.min(99, star.attributes.utility + 1);
        star.attributes.clutch = Math.min(99, star.attributes.clutch + 1);
        star.overall = computeOverall(star.attributes);
      }
      refreshPlayerValuation(star);
      if (customBuyout !== null) {
        star.buyoutClause = customBuyout;
        star.customBuyoutLocked = true;
      }
      star.gear = createDefaultGear(92);

      const startBid = Math.max(
        650_000,
        Math.round((star.marketValue * 0.7) / 10000) * 10000
      );
      const auc: PlayerAuction = {
        id: uid('auc'),
        player: star,
        currentBid: startBid,
        minNextBid: startBid,
        highestBidderTeamId: null,
        highestBidderTag: null,
        startedAt: now,
        endsAt: now + randInt(20, 30) * 60 * 1000,
        status: 'active',
        bidCount: 0,
      };
      newAuctions.push(auc);
      spawnedNames.push(`${star.nickname} (${role} · ${star.overall})`);
    }

    this.world.auctions = [...newAuctions, ...activeWithBids, ...activeNoBids, ...closed];
    this.pushNews(
      'MERCADO',
      `LEILÃO 90+ PÓS-${tour.name.toUpperCase()}: 5 craques (1 por posição) entraram no martelo!`,
      `Novos astros disponíveis no leilão: ${spawnedNames.join(' · ')}.${customBuyout !== null ? ` Multa rescisória estipulada: $${customBuyout.toLocaleString('pt-BR')}.` : ''}`,
      [],
      now
    );
    this.dirty = true;
  }

  private crownTournamentChampion(tour: Tournament, winnerId: string, now: number) {
    tour.status = 'finished';
    tour.finishedAt = now;
    tour.winnerId = winnerId;
    const champ = this.world.teams[winnerId];
    if (champ) {
      champ.titlesWon += 1;
      champ.poorTournamentsStreak = 0;
      const titleFanSurge =
        tour.tier === 'Major'
          ? 18_500
          : tour.tier === 'Masters'
          ? 6_500
          : tour.tier === 'Regional'
          ? 4_500
          : tour.tier === 'Premier'
          ? 2_600
          : 1_200;
      champ.fanbase = Math.min(2_500_000, (champ.fanbase ?? 2000) + titleFanSurge);
      champ.cash += Math.round(tour.prizePool * 0.55);
      champ.vrsPoints +=
        tour.tier === 'Major'
          ? 140
          : tour.tier === 'Masters'
          ? 70
          : tour.tier === 'Premier'
          ? 45
          : tour.tier === 'Showdown'
          ? 35
          : 25;
      this.recomputeVrsRanks();
      this.pushNews(
        tour.tier === 'Major' ? 'MAJOR' : 'RANKING',
        `${champ.name} é campeão do ${tour.name}!`,
        `Com campanha dominante, a ${champ.tag} fatura $${Math.round(tour.prizePool * 0.55).toLocaleString('pt-BR')}, ganha +${titleFanSurge.toLocaleString('pt-BR')} torcedores e consolida sua posição (#${champ.vrsRank} VRS).`,
        [champ.id],
        now
      );
    }
    this.recordTournamentPlacements(tour, now, true);
    if (tour.id === this.world.majorDirector.tournamentId) {
      this.world.majorDirector.status = 'completed';
    }

    // Circuit Grand Slam (4 Masters/Major in rolling 10 events -> $1M) & Regional King (3 Regional Cups/season -> $250k)
    if (champ) {
      this.world.grandSlam = this.world.grandSlam ?? {
        editionNumber: 1,
        recentWinners: [],
        championsHistory: [],
        regionalKingSeasonCounts: {},
        regionalKingWinners: [],
      };
      const gs = this.world.grandSlam;

      if (tour.tier === 'Masters' || tour.tier === 'Major') {
        // Check Spoiler Bonus ($150k if runner-up had 3 Grand Slam wins and lost the final!)
        const finalBracket = tour.brackets[tour.brackets.length - 1];
        const finalMatch = finalBracket?.matchIds
          .map((id) => this.world.matches[id])
          .find((m) => m && m.status === 'finished');
        const runnerUpId =
          finalMatch && finalMatch.winnerId === champ.id
            ? finalMatch.teamAId === champ.id
              ? finalMatch.teamBId
              : finalMatch.teamAId
            : null;
        if (runnerUpId) {
          const runnerUpCount = gs.recentWinners.filter((w) => w.teamId === runnerUpId).length;
          if (runnerUpCount >= 3) {
            champ.cash += 150_000;
            const ruTeam = this.world.teams[runnerUpId];
            this.pushNews(
              'MAJOR',
              `BÔNUS SPOILER! ${champ.name} impede Grand Slam da ${ruTeam?.name ?? 'rival'} e fatura +$150.000!`,
              `[${champ.tag}] venceu a Grande Final contra [${ruTeam?.tag ?? '---'}] (que tinha 3/4 títulos) e garantiu o prêmio extra de spoiler.`,
              [champ.id, runnerUpId],
              now
            );
          }
        }

        gs.recentWinners.push({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tier: tour.tier,
          teamId: champ.id,
          teamTag: champ.tag,
          teamName: champ.name,
          wonAt: now,
        });
        if (gs.recentWinners.length > 10) {
          gs.recentWinners = gs.recentWinners.slice(-10);
        }
        const champCount = gs.recentWinners.filter((w) => w.teamId === champ.id).length;
        if (champCount >= 4) {
          champ.cash += 1_000_000;
          champ.fanbase = Math.min(2_500_000, (champ.fanbase ?? 2000) + 35_000);
          gs.championsHistory.unshift({
            editionNumber: gs.editionNumber,
            teamId: champ.id,
            teamTag: champ.tag,
            teamName: champ.name,
            prizeAwarded: 1_000_000,
            wonAt: now,
          });
          this.pushNews(
            'MAJOR',
            `GRAND SLAM CONQUISTADO! ${champ.name} completa 4 títulos e fatura $1.000.000!`,
            `Feito histórico na Edição #${gs.editionNumber} do ApexCS Grand Slam: [${champ.tag}] dominou 4 Masters/Majors em 10 torneios e leva a barra de ouro de $1 milhão!`,
            [champ.id],
            now
          );
          gs.editionNumber += 1;
          gs.recentWinners = [];
        }
      }

      if (tour.tier === 'Regional') {
        const nextCount = (gs.regionalKingSeasonCounts[champ.id] ?? 0) + 1;
        gs.regionalKingSeasonCounts[champ.id] = nextCount;
        if (nextCount === 3) {
          champ.cash += 250_000;
          champ.fanbase = Math.min(2_500_000, (champ.fanbase ?? 2000) + 12_000);
          gs.regionalKingWinners.unshift({
            seasonNumber: this.world.seasonNumber,
            teamId: champ.id,
            teamTag: champ.tag,
            teamName: champ.name,
            prizeAwarded: 250_000,
            wonAt: now,
          });
          this.pushNews(
            'RANKING',
            `REI DA REGIÃO! ${champ.name} vence 3 Copas Regionais na temporada e ganha +$250.000!`,
            `[${champ.tag}] alcançou a Coroa Regional da Temporada ${this.world.seasonNumber} com domínio absoluto nas noites de 22:15 BRT.`,
            [champ.id],
            now
          );
        }
      }
    }

    // Rotate Global Circuit Event / CS Balance Patch right after each daily Masters finishes
    if (tour.tier === 'Masters') {
      const nextEv = pickNextGlobalEvent(this.world.activeGlobalEvent?.id, now, 'post_masters');
      this.world.activeGlobalEvent = nextEv;
      this.pushNews(
        'TEMPORADA',
        `NOVO ${nextEv.category.toUpperCase()}: ${nextEv.title}`,
        `${nextEv.description} Efeito ativo em todo o circuito: ${nextEv.effectsSummary}.`,
        [],
        now
      );
    }
  }

  private spawnNextKnockoutRound(tour: Tournament, teamIds: string[], scheduledAt: number) {
    const label =
      teamIds.length === 2
        ? 'Grande Final'
        : teamIds.length === 4
        ? 'Semifinais'
        : 'Quartas de Final';
    const matchFormat =
      tour.tier === 'Major' || tour.tier === 'Masters' || tour.tier === 'Showdown' || label === 'Grande Final'
        ? 'MD3'
        : 'MD1';
    const matchIds: string[] = [];
    for (let i = 0; i + 1 < teamIds.length; i += 2) {
      const m = this.buildMatchObject({
        tournamentId: tour.id,
        tournamentName: tour.name,
        tournamentTier: tour.tier,
        stageLabel: label,
        format: matchFormat,
        teamAId: teamIds[i],
        teamBId: teamIds[i + 1],
        scheduledAt,
      });
      this.world.matches[m.id] = m;
      matchIds.push(m.id);
    }
    tour.brackets.push({ name: label, matchIds });
  }

  private spawnNextSwissRound(tour: Tournament, scheduledAt: number) {
    tour.swissRound += 1;
    const active = tour.swissTable
      .filter((s) => !s.qualified && !s.eliminated)
      .sort(
        (a, b) =>
          b.wins - a.wins ||
          a.losses - b.losses ||
          b.roundDiff - a.roundDiff
      );

    // Collect past pairings to avoid rematches when possible
    const playedPairs = new Set<string>();
    for (const br of tour.brackets) {
      for (const mid of br.matchIds) {
        const m = this.world.matches[mid];
        if (m) {
          playedPairs.add(`${m.teamAId}::${m.teamBId}`);
          playedPairs.add(`${m.teamBId}::${m.teamAId}`);
        }
      }
    }

    const pairs: [string, string][] = [];
    if (tour.swissRound === 1 && active.length >= 6 && active.length % 2 === 0) {
      // Classic Swiss Round 1 seeding: Upper vs Lower (6 teams: 1v4,2v5,3v6; 8 teams: 1v5..4v8; 16 teams: 1v9..8v16)
      const half = Math.floor(active.length / 2);
      for (let i = 0; i < half; i++) {
        pairs.push([active[i].teamId, active[i + half].teamId]);
      }
    } else {
      const pool = [...active];
      while (pool.length >= 2) {
        const first = pool.shift()!;
        let oppIdx = pool.findIndex(
          (cand) =>
            cand.wins === first.wins &&
            cand.losses === first.losses &&
            !playedPairs.has(`${first.teamId}::${cand.teamId}`)
        );
        if (oppIdx === -1) {
          oppIdx = pool.findIndex((cand) => !playedPairs.has(`${first.teamId}::${cand.teamId}`));
        }
        if (oppIdx === -1) oppIdx = 0;
        const [second] = pool.splice(oppIdx, 1);
        pairs.push([first.teamId, second.teamId]);
      }
    }

    const winsTarget = tour.winsToQualify ?? 3;
    const lossesTarget = tour.lossesToEliminate ?? 3;
    const matchIds: string[] = [];
    for (const [teamAId, teamBId] of pairs) {
      const recA = tour.swissTable.find((s) => s.teamId === teamAId);
      const recB = tour.swissTable.find((s) => s.teamId === teamBId);
      const bucketTag = recA ? `${recA.wins}-${recA.losses}` : `R${tour.swissRound}`;
      let useMd3 = false;
      if (tour.matchFormat === 'MD3') {
        if (
          tour.tier === 'Major' ||
          tour.tier === 'Masters' ||
          tour.tier === 'RMR' ||
          tour.tier === 'Relegation'
        ) {
          const aDecisive = Boolean(recA && (recA.wins === winsTarget - 1 || recA.losses === lossesTarget - 1));
          const bDecisive = Boolean(recB && (recB.wins === winsTarget - 1 || recB.losses === lossesTarget - 1));
          useMd3 = aDecisive || bDecisive;
        } else {
          // 8-team synchronized division cycle Swiss: R1 & R2 MD1, R3 (1-1 decisive) MD3
          useMd3 = tour.swissRound >= 3 || Boolean(recA && recA.wins === 1 && recA.losses === 1);
        }
      }
      const m = this.buildMatchObject({
        tournamentId: tour.id,
        tournamentName: tour.name,
        tournamentTier: tour.tier,
        stageLabel: `Suíça R${tour.swissRound} (${bucketTag})`,
        format: useMd3 ? 'MD3' : 'MD1',
        teamAId,
        teamBId,
        scheduledAt,
      });
      this.world.matches[m.id] = m;
      matchIds.push(m.id);
    }
    tour.brackets.push({ name: `Suíça R${tour.swissRound}`, matchIds });
  }

  private sortArgentineZoneRows(rows: ArgentineZoneRow[]): ArgentineZoneRow[] {
    return [...rows].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.regWins !== a.regWins) return b.regWins - a.regWins;
      const rdA = a.roundsWon - a.roundsLost;
      const rdB = b.roundsWon - b.roundsLost;
      if (rdB !== rdA) return rdB - rdA;
      const vrsA = this.world.teams[a.teamId]?.vrsPoints ?? 0;
      const vrsB = this.world.teams[b.teamId]?.vrsPoints ?? 0;
      return vrsB - vrsA;
    });
  }

  private buildArgentineZonePairs(zoneIds: string[], roundNum: number): [string, string][] {
    // Standard Circle Method for 8 teams (7 unique rounds, every team plays every other team once)
    const n = zoneIds.length;
    if (n < 2) return [];
    const fixed = zoneIds[0];
    const rotating = zoneIds.slice(1);
    const shift = (roundNum - 1) % rotating.length;
    const rotated = [...rotating.slice(shift), ...rotating.slice(0, shift)];
    const arr = [fixed, ...rotated];
    const pairs: [string, string][] = [];
    for (let i = 0; i < Math.floor(n / 2); i++) {
      pairs.push([arr[i], arr[n - 1 - i]]);
    }
    return pairs;
  }

  private spawnArgentineZoneRound(tour: Tournament, roundNum: number, scheduledAt: number) {
    const arg = tour.argentineStage;
    if (!arg) return;
    arg.currentRound = roundNum;
    const matchIds: string[] = [];

    if (roundNum <= 7) {
      const pairsA = this.buildArgentineZonePairs(arg.zoneAIds, roundNum);
      const pairsB = this.buildArgentineZonePairs(arg.zoneBIds, roundNum);
      for (const [teamAId, teamBId] of pairsA) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: `Zona A · Rodada ${roundNum}`,
          format: 'MD1',
          teamAId,
          teamBId,
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        matchIds.push(m.id);
      }
      for (const [teamAId, teamBId] of pairsB) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: `Zona B · Rodada ${roundNum}`,
          format: 'MD1',
          teamAId,
          teamBId,
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        matchIds.push(m.id);
      }
      tour.brackets.push({ name: `Rodada ${roundNum} (Zonas A & B)`, matchIds });
    } else {
      // Round 8: Rodada de Clássicos Interzonais (1ºA x 1ºB ... 8ºA x 8ºB)
      const sortedA = this.sortArgentineZoneRows(arg.zoneA);
      const sortedB = this.sortArgentineZoneRows(arg.zoneB);
      const pairCount = Math.min(sortedA.length, sortedB.length);
      for (let i = 0; i < pairCount; i++) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: `R8 Clássico Interzonal (${i + 1}ºA × ${i + 1}ºB)`,
          format: 'MD1',
          teamAId: sortedA[i].teamId,
          teamBId: sortedB[i].teamId,
          scheduledAt,
        });
        m.isRivalry = true; // Clássico Interzonal carries extra VRS & hype!
        this.world.matches[m.id] = m;
        matchIds.push(m.id);
      }
      tour.brackets.push({ name: 'Rodada 8 · Clássicos Interzonais', matchIds });
    }
  }

  private spawnArgentinePlayoffsRound(tour: Tournament, playoffRound: number, scheduledAt: number) {
    const arg = tour.argentineStage;
    if (!arg) return;
    arg.phase = 'playoffs';
    arg.playoffRound = playoffRound;
    const matchIds: string[] = [];

    if (playoffRound === 1) {
      // Parallel Quarterfinals: Gold Bracket (Top 4 A x Top 4 B) + Silver Survival Bracket (5th-8th A x 5th-8th B)
      const sortedA = this.sortArgentineZoneRows(arg.zoneA);
      const sortedB = this.sortArgentineZoneRows(arg.zoneB);
      if (sortedA.length < 8 || sortedB.length < 8) return;

      const goldPairs: [string, string, string][] = [
        [sortedA[0].teamId, sortedB[3].teamId, 'Chave Ouro · Quartas (1ºA × 4ºB)'],
        [sortedB[1].teamId, sortedA[2].teamId, 'Chave Ouro · Quartas (2ºB × 3ºA)'],
        [sortedB[0].teamId, sortedA[3].teamId, 'Chave Ouro · Quartas (1ºB × 4ºA)'],
        [sortedA[1].teamId, sortedB[2].teamId, 'Chave Ouro · Quartas (2ºA × 3ºB)'],
      ];
      const silverPairs: [string, string, string][] = [
        [sortedA[4].teamId, sortedB[7].teamId, 'Sobrevivência · Quartas (5ºA × 8ºB)'],
        [sortedB[5].teamId, sortedA[6].teamId, 'Sobrevivência · Quartas (6ºB × 7ºA)'],
        [sortedB[4].teamId, sortedA[7].teamId, 'Sobrevivência · Quartas (5ºB × 8ºA)'],
        [sortedA[5].teamId, sortedB[6].teamId, 'Sobrevivência · Quartas (6ºA × 7ºB)'],
      ];

      arg.goldBracketMatchIds.qf = [];
      for (const [aId, bId, label] of goldPairs) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: label,
          format: 'MD1',
          teamAId: aId,
          teamBId: bId,
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        arg.goldBracketMatchIds.qf.push(m.id);
        matchIds.push(m.id);
      }

      arg.silverBracketMatchIds.qf = [];
      for (const [aId, bId, label] of silverPairs) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: label,
          format: 'MD1',
          teamAId: aId,
          teamBId: bId,
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        arg.silverBracketMatchIds.qf.push(m.id);
        matchIds.push(m.id);
      }

      tour.brackets.push({ name: 'Playoffs · Quartas (Ouro & Prata)', matchIds });
    } else if (playoffRound === 2) {
      const goldWinners = arg.goldBracketMatchIds.qf
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((id): id is string => Boolean(id));
      const silverWinners = arg.silverBracketMatchIds.qf
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((id): id is string => Boolean(id));

      arg.goldBracketMatchIds.sf = [];
      for (let i = 0; i + 1 < goldWinners.length; i += 2) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: `Chave Ouro · Semifinal ${i / 2 + 1}`,
          format: 'MD1',
          teamAId: goldWinners[i],
          teamBId: goldWinners[i + 1],
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        arg.goldBracketMatchIds.sf.push(m.id);
        matchIds.push(m.id);
      }

      arg.silverBracketMatchIds.sf = [];
      for (let i = 0; i + 1 < silverWinners.length; i += 2) {
        const m = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: `Sobrevivência · Semifinal ${i / 2 + 1}`,
          format: 'MD1',
          teamAId: silverWinners[i],
          teamBId: silverWinners[i + 1],
          scheduledAt,
        });
        this.world.matches[m.id] = m;
        arg.silverBracketMatchIds.sf.push(m.id);
        matchIds.push(m.id);
      }

      tour.brackets.push({ name: 'Playoffs · Semifinais (Ouro & Prata)', matchIds });
    } else if (playoffRound === 3) {
      const goldFinalists = arg.goldBracketMatchIds.sf
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((id): id is string => Boolean(id));
      const silverFinalists = arg.silverBracketMatchIds.sf
        .map((id) => this.world.matches[id]?.winnerId)
        .filter((id): id is string => Boolean(id));

      if (goldFinalists.length >= 2) {
        const gf = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: 'Grande Final · Chave Ouro (MD3)',
          format: 'MD3',
          teamAId: goldFinalists[0],
          teamBId: goldFinalists[1],
          scheduledAt,
        });
        this.world.matches[gf.id] = gf;
        arg.goldBracketMatchIds.final = gf.id;
        matchIds.push(gf.id);
      }

      if (silverFinalists.length >= 2) {
        const sf = this.buildMatchObject({
          tournamentId: tour.id,
          tournamentName: tour.name,
          tournamentTier: tour.tier,
          stageLabel: 'Final da Sobrevivência · Chave Prata',
          format: 'MD1',
          teamAId: silverFinalists[0],
          teamBId: silverFinalists[1],
          scheduledAt,
        });
        this.world.matches[sf.id] = sf;
        arg.silverBracketMatchIds.final = sf.id;
        matchIds.push(sf.id);
      }

      tour.brackets.push({ name: 'Finais da Etapa (Ouro MD3 & Prata)', matchIds });
    }
  }

  private advanceArgentineTournament(tour: Tournament, match: Match, now: number) {
    const arg = tour.argentineStage;
    if (!arg || !match.winnerId) return;

    if (arg.phase === 'zones') {
      // Overtime 3 / 2 / 1 / 0 Scoring into both Zone Table AND Accumulated Division Table
      const wentToOt = match.maps.some((m) => m.overtimeCount > 0);
      const totalRoundsA = match.maps.reduce((s, m) => s + m.scoreA, 0);
      const totalRoundsB = match.maps.reduce((s, m) => s + m.scoreB, 0);
      const aWon = match.winnerId === match.teamAId;
      const ptsA = aWon ? (wentToOt ? 2 : 3) : wentToOt ? 1 : 0;
      const ptsB = !aWon ? (wentToOt ? 2 : 3) : wentToOt ? 1 : 0;

      const applyZoneRow = (teamId: string, won: boolean, pts: number, rw: number, rl: number) => {
        const row =
          arg.zoneA.find((r) => r.teamId === teamId) ?? arg.zoneB.find((r) => r.teamId === teamId);
        if (row) {
          row.played += 1;
          row.points += pts;
          if (won) {
            if (wentToOt) row.otWins += 1;
            else row.regWins += 1;
          } else {
            if (wentToOt) row.otLosses += 1;
            else row.regLosses += 1;
          }
          row.roundsWon += rw;
          row.roundsLost += rl;
        }

        const team = this.world.teams[teamId];
        if (team) {
          team.divisionPlayed += 1;
          team.divisionPoints += pts;
          team.divisionRoundsWon += rw;
          team.divisionRoundsLost += rl;
          if (won) {
            team.divisionWins += 1;
            if (wentToOt) team.divisionOtWins = (team.divisionOtWins ?? 0) + 1;
            else team.divisionRegWins = (team.divisionRegWins ?? 0) + 1;
          } else {
            team.divisionLosses += 1;
            if (wentToOt) team.divisionOtLosses = (team.divisionOtLosses ?? 0) + 1;
          }
        }
      };

      applyZoneRow(match.teamAId, aWon, ptsA, totalRoundsA, totalRoundsB);
      applyZoneRow(match.teamBId, !aWon, ptsB, totalRoundsB, totalRoundsA);
      arg.zoneA = this.sortArgentineZoneRows(arg.zoneA);
      arg.zoneB = this.sortArgentineZoneRows(arg.zoneB);

      const latestBracket = tour.brackets[tour.brackets.length - 1];
      const roundDone = latestBracket?.matchIds.every(
        (id) => this.world.matches[id]?.status === 'finished'
      );
      if (!roundDone) return;

      if (arg.currentRound < arg.totalZoneRounds) {
        this.spawnArgentineZoneRound(tour, arg.currentRound + 1, now + getInterRoundDelayMs(tour.tier, false));
      } else {
        // Zone phase completed -> launch Parallel Gold & Silver Playoffs (all 16 teams play!)
        this.spawnArgentinePlayoffsRound(tour, 1, now + getInterRoundDelayMs(tour.tier, true));
      }
      return;
    }

    if (arg.phase === 'playoffs') {
      const latestBracket = tour.brackets[tour.brackets.length - 1];
      const roundDone = latestBracket?.matchIds.every(
        (id) => this.world.matches[id]?.status === 'finished'
      );
      if (!roundDone) return;

      if (arg.playoffRound < 3) {
        this.spawnArgentinePlayoffsRound(tour, arg.playoffRound + 1, now + getInterRoundDelayMs(tour.tier, true));
      } else {
        this.crownArgentineStage(tour, now);
      }
    }
  }

  private crownArgentineStage(tour: Tournament, now: number) {
    const arg = tour.argentineStage;
    if (!arg) return;
    arg.phase = 'finished';
    tour.status = 'finished';
    tour.finishedAt = now;

    const goldFinal = arg.goldBracketMatchIds.final ? this.world.matches[arg.goldBracketMatchIds.final] : null;
    const silverFinal = arg.silverBracketMatchIds.final ? this.world.matches[arg.silverBracketMatchIds.final] : null;

    const goldChampId = goldFinal?.winnerId ?? this.sortArgentineZoneRows(arg.zoneA)[0]?.teamId ?? null;
    const goldRunnerId =
      goldFinal && goldFinal.winnerId
        ? goldFinal.winnerId === goldFinal.teamAId
          ? goldFinal.teamBId
          : goldFinal.teamAId
        : null;
    const silverChampId = silverFinal?.winnerId ?? null;
    const silverRunnerId =
      silverFinal && silverFinal.winnerId
        ? silverFinal.winnerId === silverFinal.teamAId
          ? silverFinal.teamBId
          : silverFinal.teamAId
        : null;

    arg.goldChampionId = goldChampId;
    arg.goldRunnerUpId = goldRunnerId;
    arg.silverChampionId = silverChampId;
    tour.winnerId = goldChampId;

    const div = tour.divisionFilter ?? 5;
    const vrsScale = div === 1 ? 1.0 : div === 2 ? 0.8 : div === 3 ? 0.62 : div === 4 ? 0.48 : 0.38;

    const goldSfLosers = arg.goldBracketMatchIds.sf
      .map((id) => this.world.matches[id])
      .filter((m): m is Match => Boolean(m && m.winnerId))
      .map((m) => (m.winnerId === m.teamAId ? m.teamBId : m.teamAId));
    const goldQfLosers = arg.goldBracketMatchIds.qf
      .map((id) => this.world.matches[id])
      .filter((m): m is Match => Boolean(m && m.winnerId))
      .map((m) => (m.winnerId === m.teamAId ? m.teamBId : m.teamAId));

    // Top 4 of each Zone (Gold Bracket 8 clubs) receive strong Division Table & Global/Regional VRS points!
    const awardTeam = (teamId: string | null, divPts: number, vrsBonus: number, cashPrize: number, isTitle = false) => {
      if (!teamId) return;
      const t = this.world.teams[teamId];
      if (!t) return;
      t.divisionPoints += divPts;
      t.vrsPoints += Math.round(vrsBonus * vrsScale);
      t.cash += cashPrize;
      if (isTitle) {
        t.titlesWon += 1;
        t.poorTournamentsStreak = 0;
        const fanSurge = div === 1 ? 3000 : div === 2 ? 2100 : div === 3 ? 1500 : 1000;
        t.fanbase = Math.min(2_500_000, (t.fanbase ?? 2000) + fanSurge);
      }
    };

    awardTeam(goldChampId, 12, 48, Math.round(tour.prizePool * 0.45), true);
    awardTeam(goldRunnerId, 8, 28, Math.round(tour.prizePool * 0.22));
    for (const id of goldSfLosers) awardTeam(id, 5, 16, Math.round(tour.prizePool * 0.09));
    for (const id of goldQfLosers) awardTeam(id, 3, 9, Math.round(tour.prizePool * 0.05));

    // Silver Survival Bracket awards crucial Division Table escape points + survival & participation prizes
    awardTeam(silverChampId, 3, 4, Math.round(tour.prizePool * 0.07));
    awardTeam(silverRunnerId, 1, 0, Math.round(tour.prizePool * 0.045));
    const alreadyPaid = new Set(
      [goldChampId, goldRunnerId, ...goldSfLosers, ...goldQfLosers, silverChampId, silverRunnerId].filter(
        (x): x is string => Boolean(x)
      )
    );
    for (const tid of tour.participantIds) {
      if (!alreadyPaid.has(tid)) {
        awardTeam(tid, 0, 0, Math.round(tour.prizePool * 0.025));
      }
    }

    this.recomputeVrsRanks();
    this.recordTournamentPlacements(tour, now, false);

    const champ = goldChampId ? this.world.teams[goldChampId] : null;
    const silverChamp = silverChampId ? this.world.teams[silverChampId] : null;
    if (champ) {
      this.pushNews(
        'RANKING',
        `${champ.name} conquista ${tour.name} na Chave Ouro!`,
        `Com título na Final MD3, [${champ.tag}] soma +12 pts na tabela da Divisão ${div}, fatura $${Math.round(tour.prizePool * 0.45).toLocaleString('pt-BR')} e avança no VRS (#${champ.vrsRank}).${silverChamp ? ` Na Chave Prata (Sobrevivência), [${silverChamp.tag}] venceu e garantiu +3 pts vitais contra o Relegation.` : ''}`,
        silverChamp ? [champ.id, silverChamp.id] : [champ.id],
        now
      );
    }
  }

  private spawnSingleDivisionCycle(
    div: number,
    now: number,
    startNow: boolean,
    suppressNews = false
  ): Tournament[] {
    this.ensureDivisionCyclesInitialized();
    const cfg = DIVISION_CIRCUIT_CONFIG[div];
    if (!cfg) return [];

    // Protect Division 1 teams currently active or about to play in Masters or Major from double-booking
    if (div === 1 && this.isMajorOrMastersBusy(now)) {
      return [];
    }

    const divTeams = Object.values(this.world.teams).filter((t) => t.division === div);
    if (divTeams.length < 16) return [];

    const divState = this.world.divisionCycles![div];
    const cycleNum = Math.max(1, divState.cycleNumber);
    const scheduledAt = startNow ? now : now + 60 * 1000;

    const [groupA, groupB] = this.splitDivisionTeamsFreshly(divTeams, divState.lastGroupAIds);
    divState.lastGroupAIds = groupA.map((t) => t.id);

    const zoneAIds = groupA.map((t) => t.id);
    const zoneBIds = groupB.map((t) => t.id);
    const makeZoneRow = (teamId: string): ArgentineZoneRow => ({
      teamId,
      played: 0,
      points: 0,
      regWins: 0,
      otWins: 0,
      otLosses: 0,
      regLosses: 0,
      roundsWon: 0,
      roundsLost: 0,
    });

    const cityName = cfg.cities[(cycleNum - 1) % cfg.cities.length];
    const tourId = uid(`${cfg.tier.toLowerCase()}_arg_d${div}_c${cycleNum}`);
    const argentineStage: ArgentineStageState = {
      phase: 'zones',
      currentRound: 0,
      totalZoneRounds: 8,
      zoneAIds,
      zoneBIds,
      zoneA: zoneAIds.map(makeZoneRow),
      zoneB: zoneBIds.map(makeZoneRow),
      playoffRound: 0,
      goldBracketMatchIds: { qf: [], sf: [], final: null },
      silverBracketMatchIds: { qf: [], sf: [], final: null },
      goldChampionId: null,
      goldRunnerUpId: null,
      silverChampionId: null,
    };

    const tour: Tournament = {
      id: tourId,
      name: `${cfg.tier} ${cityName} · Etapa #${cycleNum}`,
      tier: cfg.tier,
      format: 'Argentino',
      matchFormat: 'MD1',
      status: startNow ? 'live' : 'upcoming',
      divisionFilter: div,
      cycleNumber: cycleNum,
      maxTeams: 16,
      prizePool: cfg.prizePool,
      scheduledAt,
      startedAt: startNow ? scheduledAt : null,
      finishedAt: null,
      participantIds: [...zoneAIds, ...zoneBIds],
      swissTable: [],
      swissRound: 0,
      argentineStage,
      brackets: [],
      winnerId: null,
      description: cfg.description,
    };

    if (startNow) {
      this.spawnArgentineZoneRound(tour, 1, scheduledAt);
    }
    this.world.tournaments[tourId] = tour;

    if (!startNow && !suppressNews) {
      this.pushNews(
        'TEMPORADA',
        `Divisão ${div} · Etapa #${cycleNum} (${tour.name}) sorteada em Zona A & Zona B!`,
        `Os 16 clubes da Divisão ${div} foram reembaralhados em 2 zonas de 8 equipes (7 rodadas + Clássicos Interzonais com pontuação OT 3/2/1/0 + Playoffs Ouro & Prata).`,
        [],
        now
      );
    }

    this.syncLegacyCircuitSummary();
    return [tour];
  }

  private spawnDivisionCircuitCycle(now: number, startNow: boolean) {
    this.ensureDivisionCyclesInitialized();
    const spawned: Tournament[] = [];
    for (let div = 1; div <= 5; div++) {
      const created = this.spawnSingleDivisionCycle(div, now, startNow, true);
      spawned.push(...created);
    }
    if (spawned.length > 0 && !startNow) {
      const maxCycle = this.world.circuitCycleNumber ?? 1;
      this.pushNews(
        'TEMPORADA',
        `Etapa #${maxCycle} aberta nas 5 Divisões (${spawned.length} campeonatos Zona A & Zona B)`,
        'Todas as organizações foram sorteadas em Zona A e Zona B (8 rodadas com pontuação OT 3/2/1/0 + Playoffs Paralelos Ouro & Prata).',
        [],
        now
      );
    }
    return spawned;
  }

  private spawnDivisionSingleTournament(
    tier: 'Open' | 'Contender' | 'Brawl' | 'Showdown' | 'Premier',
    scheduledAt: number,
    startNow: boolean
  ) {
    const divEntry = Object.entries(DIVISION_CIRCUIT_CONFIG).find(([, c]) => c.tier === tier);
    const div = divEntry ? Number(divEntry[0]) : 5;
    const cfg = DIVISION_CIRCUIT_CONFIG[div];
    const divTeams = shuffleFisherYates(
      Object.values(this.world.teams).filter((t) => t.division === div)
    ).slice(0, 8);
    if (divTeams.length < 8) return null;

    const ordered = [...divTeams].sort((a, b) => a.vrsRank - b.vrsRank);
    const city = cfg.cities[crypto.randomInt(0, cfg.cities.length)];
    const tourId = uid(tier.toLowerCase());
    const tour: Tournament = {
      id: tourId,
      name: `${tier} ${city} Especial`,
      tier,
      format: 'SwissKnockout',
      matchFormat: 'MD3',
      status: startNow ? 'live' : 'upcoming',
      divisionFilter: div,
      maxTeams: 8,
      prizePool: cfg.prizePool,
      scheduledAt,
      startedAt: startNow ? scheduledAt : null,
      finishedAt: null,
      participantIds: ordered.map((t) => t.id),
      swissTable: ordered.map((t) => ({
        teamId: t.id,
        wins: 0,
        losses: 0,
        roundDiff: 0,
        eliminated: false,
        qualified: false,
      })),
      swissRound: 0,
      winsToQualify: 2,
      lossesToEliminate: 2,
      hasDoubleElim: false,
      bracketSlots: this.initTop4PlayoffSlots(),
      brackets: [],
      winnerId: null,
      description: cfg.description,
    };

    if (startNow) {
      this.spawnNextSwissRound(tour, scheduledAt);
    }
    this.world.tournaments[tourId] = tour;
    return tour;
  }

  private spawnOpenOrBrawlCup(tier: 'Open' | 'Brawl', scheduledAt: number, startNow: boolean, _dailyHour?: number) {
    this.spawnDivisionSingleTournament(tier, scheduledAt, startNow);
  }

  private spawnShowdownOrMasters(
    tier: 'Showdown' | 'Masters',
    scheduledAt: number,
    startNow: boolean,
    dailyHour?: number
  ) {
    if (tier === 'Showdown') {
      this.spawnDivisionSingleTournament('Showdown', scheduledAt, startNow);
      return;
    }

    const sorted = Object.values(this.world.teams).sort((a, b) => a.vrsRank - b.vrsRank);
    const slice = sorted.slice(0, 16);
    const tourId = uid('masters');
    const name = `ApexCS Masters ${dailyHour ? `${dailyHour}h BRT` : 'Elite'}`;

    const tour: Tournament = {
      id: tourId,
      name,
      tier: 'Masters',
      format: 'SwissKnockout',
      matchFormat: 'MD3',
      status: startNow ? 'live' : 'upcoming',
      maxTeams: 16,
      prizePool: 1200000,
      scheduledAt,
      startedAt: startNow ? scheduledAt : null,
      finishedAt: null,
      participantIds: slice.map((t) => t.id),
      swissTable: slice.map((t) => ({
        teamId: t.id,
        wins: 0,
        losses: 0,
        roundDiff: 0,
        eliminated: false,
        qualified: false,
      })),
      swissRound: 0,
      winsToQualify: 3,
      lossesToEliminate: 3,
      hasDoubleElim: true,
      bracketSlots: this.initDoubleElimSlots('Suíça'),
      brackets: [],
      winnerId: null,
      description:
        'Evento nobre diário (21:00 BRT, exceto dias de RMR/Major) reunindo o Top 16 do Ranking Mundial VRS: Fase Suíça (3V/3D) + Playoffs Winner & Lower MD3.',
      isFixedDaily: dailyHour !== undefined,
      dailyHourBrt: dailyHour,
    };

    if (startNow) {
      this.spawnNextSwissRound(tour, scheduledAt);
    }
    this.world.tournaments[tourId] = tour;
  }

  private computeRegionalMajorAndRmrSlots(): {
    directMajorIds: string[];
    rmrIds: string[];
    byRegion: Record<VrsMacroRegion, Team[]>;
  } {
    const sortedVrs = Object.values(this.world.teams).sort((a, b) => a.vrsRank - b.vrsRank);
    const byRegion: Record<VrsMacroRegion, Team[]> = {
      AMERICAS: [],
      EUROPE: [],
      APAC: [],
    };
    for (const team of sortedVrs) {
      byRegion[getVrsMacroRegion(team.region)].push(team);
    }

    // 12 Direct Major Slots: 6 Americas + 4 Europe + 2 APAC (Valve VRS regional quota)
    const directSet = new Set<string>();
    for (const spec of VRS_MACRO_REGIONS) {
      const picks = byRegion[spec.id].slice(0, spec.directMajorSlots);
      for (const t of picks) directSet.add(t.id);
    }
    // Global VRS fallback if any region had fewer clubs than its quota
    for (const t of sortedVrs) {
      if (directSet.size >= 12) break;
      directSet.add(t.id);
    }

    // 8 RMR Play-In Slots: next 3 Americas + 3 Europe + 2 APAC
    const rmrSet = new Set<string>();
    for (const spec of VRS_MACRO_REGIONS) {
      const remaining = byRegion[spec.id].filter((t) => !directSet.has(t.id));
      for (const t of remaining.slice(0, spec.rmrSlots)) {
        rmrSet.add(t.id);
      }
    }
    // Global VRS fallback if any region had fewer remaining clubs
    for (const t of sortedVrs) {
      if (rmrSet.size >= 8) break;
      if (!directSet.has(t.id)) rmrSet.add(t.id);
    }

    return {
      directMajorIds: Array.from(directSet).slice(0, 12),
      rmrIds: Array.from(rmrSet).slice(0, 8),
      byRegion,
    };
  }

  private spawnSeasonRegionalCups(scheduledAt: number, startNow: boolean, now: number): Tournament[] {
    const sortedVrs = Object.values(this.world.teams).sort((a, b) => a.vrsRank - b.vrsRank);
    const byRegion: Record<VrsMacroRegion, Team[]> = {
      AMERICAS: [],
      EUROPE: [],
      APAC: [],
    };
    for (const t of sortedVrs) {
      byRegion[getVrsMacroRegion(t.region)].push(t);
    }

    const brtNow = getBrtParts(scheduledAt);
    const dayTag = `${String(brtNow.day).padStart(2, '0')}/${String(brtNow.month).padStart(2, '0')}`;
    const spawned: Tournament[] = [];
    for (const spec of VRS_MACRO_REGIONS) {
      const pool = byRegion[spec.id];
      if (pool.length < 4) continue;

      const use8TeamSwiss = pool.length >= 8;
      const participants = pool.slice(0, use8TeamSwiss ? 8 : 4);
      const tourId = uid(`regional_${spec.id.toLowerCase()}_s${this.world.seasonNumber}`);

      const tour: Tournament = {
        id: tourId,
        name: `${spec.cupName} (${dayTag})`,
        tier: 'Regional',
        format: use8TeamSwiss ? 'SwissKnockout' : 'Knockout',
        matchFormat: 'MD3',
        status: startNow ? 'live' : 'upcoming',
        regionalMacroRegion: spec.id,
        maxTeams: participants.length,
        prizePool: 480000,
        scheduledAt,
        startedAt: startNow ? scheduledAt : null,
        finishedAt: null,
        participantIds: participants.map((t) => t.id),
        swissTable: use8TeamSwiss
          ? participants.map((t) => ({
              teamId: t.id,
              wins: 0,
              losses: 0,
              roundDiff: 0,
              eliminated: false,
              qualified: false,
            }))
          : [],
        swissRound: 0,
        winsToQualify: 2,
        lossesToEliminate: 2,
        hasDoubleElim: false,
        bracketSlots: this.initTop4PlayoffSlots(),
        brackets: [],
        winnerId: null,
        description: `Copa Regional diária pós-Masters (${spec.names.pt} · 22:15 BRT · $480.000 · peso 1.45x VRS): os ${participants.length} melhores clubes da região disputam o título regional e pontos VRS rumo ao RMR e Major.`,
        isFixedDaily: true,
        dailyHourBrt: 22,
      };

      if (startNow) {
        if (use8TeamSwiss) {
          this.spawnNextSwissRound(tour, scheduledAt);
        } else {
          this.seedFourTeamsIntoSlots(tour, tour.participantIds, scheduledAt);
        }
      }
      this.world.tournaments[tourId] = tour;
      spawned.push(tour);
    }

    this.world.majorDirector.regionalCupsSpawnedSeason = this.world.seasonNumber;
    if (spawned.length > 0) {
      this.pushNews(
        'TEMPORADA',
        `Copas Regionais (${dayTag} · pós-Masters) abertas: Américas · Europa · APAC!`,
        `Os melhores clubes VRS de cada região entram em ação às 22:15 BRT por $480.000 e peso 1.45x no Ranking VRS. Hora de usar a rotatividade do elenco!`,
        spawned.flatMap((t) => t.participantIds.slice(0, 2)).slice(0, 6),
        now
      );
      for (const tour of spawned) {
        for (const tid of tour.participantIds) {
          const team = this.world.teams[tid];
          if (team?.isHuman) {
            this.pushTeamNotification(
              tid,
              {
                category: 'tournament',
                title: `Convocação oficial: ${tour.name}`,
                body: `Seu clube garantiu vaga pelo Ranking VRS Regional! Premiação de $${tour.prizePool.toLocaleString('pt-BR')} e peso 1.45x VRS.`,
                actionTab: 'tournaments',
              },
              now
            );
            this.pushSystemMail(
              tid,
              `Convocação Oficial · ${tour.name}`,
              `Parabéns, ${team.managerName}! A organização [${team.tag}] ${team.name} foi convocada pelo Ranking VRS Regional para disputar a ${tour.name} ($${tour.prizePool.toLocaleString('pt-BR')}). Revise suas táticas e a rotatividade do elenco antes da abertura das partidas.`,
              now
            );
          }
        }
      }
    }
    return spawned;
  }

  private spawnRmrPlayInSwiss(scheduledAt: number, startNow: boolean, now: number, labelSuffix = '') {
    const { directMajorIds, rmrIds } = this.computeRegionalMajorAndRmrSlots();

    const rmrId = uid('rmr');
    const rmrTour: Tournament = {
      id: rmrId,
      name: `Major RMR Play-In${labelSuffix} — Temp. ${this.world.seasonNumber}`,
      tier: 'RMR',
      format: 'SwissKnockout',
      matchFormat: 'MD3',
      status: startNow ? 'live' : 'upcoming',
      maxTeams: 8,
      prizePool: 520000,
      scheduledAt,
      startedAt: startNow ? now : null,
      finishedAt: null,
      participantIds: rmrIds,
      swissTable: rmrIds.map((teamId) => ({
        teamId,
        wins: 0,
        losses: 0,
        roundDiff: 0,
        eliminated: false,
        qualified: false,
      })),
      swissRound: 0,
      winsToQualify: 2,
      lossesToEliminate: 2,
      hasDoubleElim: false,
      bracketSlots: [],
      brackets: [],
      winnerId: null,
      description:
        'Classificatória RMR Play-In Regional (3 Américas · 3 Europa · 2 Ásia/Oceania) em Fase Suíça 2V/2D valendo as 4 últimas vagas do Major.',
    };

    if (startNow) {
      this.spawnNextSwissRound(rmrTour, scheduledAt);
    }
    this.world.tournaments[rmrId] = rmrTour;
    this.world.majorDirector = {
      ...this.world.majorDirector,
      status: 'rmr_live',
      rmrScheduledAt: scheduledAt,
      rmrTournamentId: rmrId,
      invitedTeamIds: directMajorIds,
      rationale: `Major RMR Play-In Regional (3 Américas · 3 Europa · 2 APAC) valendo as 4 últimas vagas ao lado dos 12 classificados diretos regionais (6 Américas · 4 Europa · 2 APAC).`,
    };
    this.pushNews(
      'MAJOR',
      `RMR PLAY-IN REGIONAL ABERTO! 8 desafiantes (3 AM · 3 EU · 2 APAC) por 4 vagas no Major (Temp. ${this.world.seasonNumber})`,
      'Os 12 classificados diretos pelo Ranking VRS Regional (6 Américas, 4 Europa e 2 Ásia/Oceania) já estão garantidos no Major Championship de $1.000.000.',
      rmrIds.slice(0, 6),
      now
    );
    for (const tid of rmrIds) {
      const team = this.world.teams[tid];
      if (team?.isHuman) {
        this.pushTeamNotification(
          tid,
          {
            category: 'tournament',
            title: `Convocado para o Major RMR Play-In!`,
            body: `Sua equipe está entre os 8 desafiantes regionais lutando por 4 vagas no Major Championship ($1.000.000).`,
            actionTab: 'tournaments',
          },
          now
        );
        this.pushSystemMail(
          tid,
          `Convocação · Major RMR Play-In (Temp. ${this.world.seasonNumber})`,
          `${team.managerName}, seu clube [${team.tag}] ${team.name} conquistou vaga no RMR Play-In Regional! Vença 2 séries na Fase Suíça (2V/2D) para garantir lugar no Major Championship.`,
          now
        );
      }
    }
    for (const tid of directMajorIds) {
      const team = this.world.teams[tid];
      if (team?.isHuman) {
        this.pushTeamNotification(
          tid,
          {
            category: 'tournament',
            title: `Classificação Direta ao Major Confirmada!`,
            body: `Seu clube garantiu vaga direta pelo Ranking VRS Regional no Major Championship de $1.000.000.`,
            actionTab: 'tournaments',
          },
          now
        );
      }
    }
    return rmrTour;
  }

  private seedInitialLiveMatches(now: number) {
    // Pick up to 4 scheduled matches across divisions/cups and bring them live mid-game
    const scheduled = Object.values(this.world.matches)
      .filter((m) => m.status === 'scheduled')
      .slice(0, 4);

    const targetRounds = [11, 7, 15, 4];
    scheduled.forEach((m, idx) => {
      m.status = 'live';
      m.startedAt = now - targetRounds[idx] * ROUND_DURATION_MS;
      m.lastRoundAt = now - 6000; // Next round in ~24s!
      m.maps[0].status = 'live';
      for (let r = 0; r < targetRounds[idx]; r++) {
        if (m.status === 'live') {
          this.simulateSingleRound(m, m.startedAt + (r + 1) * ROUND_DURATION_MS);
        }
      }
      m.lastRoundAt = now - 5000;
    });
  }

  private catchUpElapsed(now: number) {
    // If the container restarted after being offline, catch up rounds & schedules smoothly
    const liveMatches = Object.values(this.world.matches).filter((m) => m.status === 'live');
    for (const m of liveMatches) {
      const last = m.lastRoundAt ?? m.startedAt ?? now;
      const elapsedRounds = Math.min(35, Math.floor((now - last) / ROUND_DURATION_MS));
      for (let i = 1; i <= elapsedRounds; i++) {
        if (m.status === 'live') {
          this.simulateSingleRound(m, last + i * ROUND_DURATION_MS);
        }
      }
    }
    this.tick(now);
  }

  public tick(now: number) {
    this.world.lastTickAt = now;

    // 1. Start upcoming tournaments whose scheduledAt arrived
    for (const tour of Object.values(this.world.tournaments)) {
      if (tour.status === 'upcoming' && now >= tour.scheduledAt) {
        tour.status = 'live';
        tour.startedAt = now;
        if ((tour.format === 'Knockout' || tour.format === 'DoubleElim') && tour.brackets.length === 0) {
          if (tour.bracketSlots && tour.bracketSlots.length > 0) {
            if (tour.participantIds.length <= 4) {
              this.seedFourTeamsIntoSlots(tour, tour.participantIds, now);
            } else {
              this.seedEightTeamsIntoSlots(tour, tour.participantIds, now);
            }
          } else {
            this.spawnNextKnockoutRound(tour, tour.participantIds, now);
          }
        } else if (tour.format === 'SwissKnockout' && tour.brackets.length === 0) {
          this.spawnNextSwissRound(tour, now);
        } else if (tour.format === 'Argentino' && tour.brackets.length === 0) {
          this.spawnArgentineZoneRound(tour, 1, now);
        }
        if (!tour.cycleNumber || tour.tier === 'Major' || tour.tier === 'RMR' || tour.tier === 'Masters') {
          this.pushNews(
            tour.tier === 'Major' || tour.tier === 'RMR' ? 'MAJOR' : 'RANKING',
            `${tour.name} acaba de começar ao vivo!`,
            `${tour.participantIds.length} equipes entram no servidor disputando $${tour.prizePool.toLocaleString('pt-BR')} em premiação.`,
            tour.participantIds.slice(0, 4),
            now
          );
        }
        this.dirty = true;
      }
    }

    // 2. Live Map Veto (Human vs Human) & Start scheduled matches whose scheduledAt arrived
    for (const match of Object.values(this.world.matches)) {
      if (match.status !== 'scheduled') continue;
      const teamA = this.world.teams[match.teamAId];
      const teamB = this.world.teams[match.teamBId];
      const bothHuman = Boolean(teamA?.isHuman && teamB?.isHuman);
      const isForcedScrim =
        match.tournamentTier === 'Scrim' &&
        match.vetoLog.length === 1 &&
        match.vetoLog[0].teamId === 'SERVER';

      // Open Live Map Veto up to 90s before kickoff for Human vs Human matches
      if (
        bothHuman &&
        !isForcedScrim &&
        !match.liveVeto &&
        now >= match.scheduledAt - 90 * 1000
      ) {
        this.startLiveVeto(match, now);
        this.dirty = true;
      }

      // Advance Live Veto if a human manager lets the 15s turn timer expire
      if (match.liveVeto && match.liveVeto.status === 'active') {
        if (now >= match.liveVeto.turnDeadlineAt) {
          this.autoPlayCurrentVetoTurn(match, now);
          this.dirty = true;
        }
        // Hold match kickoff while live veto is still active
        continue;
      }

      if (now >= match.scheduledAt) {
        this.kickoffScheduledMatch(match, now);
        this.dirty = true;
      }
    }

    // 3. Advance live matches by configured round duration
    const roundMs = this.getRoundDurationMs();
    for (const match of Object.values(this.world.matches)) {
      if (match.status === 'live') {
        const last = match.lastRoundAt ?? match.startedAt ?? now;
        if (now - last >= roundMs) {
          this.simulateSingleRound(match, now);
          this.dirty = true;
        }
      }
    }

    // 4. Heal expired injuries, expire temporary Stand-ins & check live player auctions
    for (const pl of Object.values(this.world.players)) {
      if (pl.injury && now >= pl.injury.recoveryAt) {
        pl.injury = null;
        this.dirty = true;
      }
      if (pl.isStandIn && pl.standInExpiresAt && now >= pl.standInExpiresAt) {
        const formerTeamId = pl.teamId;
        delete this.world.players[pl.id];
        if (formerTeamId) {
          const formerTeam = this.world.teams[formerTeamId];
          this.autoRotateTeamSquad(formerTeamId, now, true);
          if (formerTeam?.isHuman) {
            this.pushTeamNotification(
              formerTeamId,
              {
                category: 'club',
                title: `Contrato temporário encerrado: ${pl.nickname} (Stand-in)`,
                body: `O período de emergência de 24h do stand-in ${pl.nickname} terminou. Seu elenco titular foi ajustado automaticamente.`,
                actionTab: 'team',
              },
              now
            );
          }
        }
        this.dirty = true;
      }
    }
    this.processAuctions(now);

    // 4b. Daily CS Weapon Meta / Balance Patch rotation (rotates cleanly every day at 00:00 BRT!)
    const { dateKey: todayMetaKey } = getBrtDateKeyAndNextMidnight(now);
    if (!this.world.activeWeaponMeta || this.world.activeWeaponMeta.dateKey !== todayMetaKey) {
      const nextMeta = buildDailyWeaponMetaForDate(
        now,
        this.world.seasonNumber,
        this.world.activeWeaponMeta?.id
      );
      this.world.activeWeaponMeta = nextMeta;
      this.pushNews(
        'TEMPORADA',
        `ATUALIZAÇÃO DIÁRIA DO CS (${nextMeta.patchVersion}): ${nextMeta.title}`,
        `${nextMeta.summary} Buffs ativos hoje: ${nextMeta.buffedNote}.`,
        [],
        now
      );
      this.dirty = true;
    }

    // 4c. Daily fallback rotation for Global CS Event (if >24h since last Masters rotation)
    if (
      !this.world.activeGlobalEvent ||
      now - this.world.activeGlobalEvent.startedAt >= 24 * 60 * 60 * 1000
    ) {
      const nextEv = pickNextGlobalEvent(this.world.activeGlobalEvent?.id, now, 'daily_rotation');
      this.world.activeGlobalEvent = nextEv;
      this.pushNews(
        'TEMPORADA',
        `NOVO ${nextEv.category.toUpperCase()}: ${nextEv.title}`,
        `${nextEv.description} Efeito ativo: ${nextEv.effectsSummary}.`,
        [],
        now
      );
      this.dirty = true;
    }

    // 5. Daily Fixed Cups & Continuous 24/7 Cups + AI Major Director (check every 15s)
    if (now - this.world.lastScheduleCheckAt >= 15000) {
      this.world.lastScheduleCheckAt = now;
      this.runTournamentSchedulerAndDirector(now);
    }

    // 6. 24/7 Autonomous AI Transfer Market, Offline Human Autopilot, HQ, Gear, Auctions, Crisis & Investors (every 45s)
    if (now - this.world.lastMarketTickAt >= 45000) {
      this.world.lastMarketTickAt = now;
      this.runAutonomousMarketActivity(now);
    }

    // 7. Weekly 7-Day Season Rollover (01:00 BRT + Grace Period waiting for any active Masters / Regional / RMR / Major to finish)
    if (now >= this.world.seasonEndsAt && !this.hasBlockingNobleTournament()) {
      this.rolloverWeeklySeason(now);
    }

    // 8. Periodic memory & disk hygiene every 5 minutes
    this.pruneWorldState(now);

    // Periodic non-blocking async save every 30s if dirty
    if (this.dirty && now - this.lastSaveAt >= 30000) {
      this.saveNow();
    }
  }

  private getEffectiveAutopilotSettings(team: Team): OfflineAutopilotSettings {
    return {
      autoLineupAndTactics: team.offlineAutopilot?.autoLineupAndTactics ?? true,
      autoTransfers: team.offlineAutopilot?.autoTransfers ?? true,
      autoUpgradesAndSponsors: team.offlineAutopilot?.autoUpgradesAndSponsors ?? true,
      autoRotateWhenOnline: team.offlineAutopilot?.autoRotateWhenOnline ?? true,
      lastRunAt: team.offlineAutopilot?.lastRunAt,
      lastSummary: team.offlineAutopilot?.lastSummary ?? null,
    };
  }

  private isHumanTeamOffline(team: Team, now: number): boolean {
    if (!team.isHuman) return false;
    if (realtimeHub.isTeamOnline(team.id)) return false;
    return now - (team.lastSeenOnlineAt ?? 0) >= 90_000;
  }

  private getAutonomousTransferClubs(now: number): Team[] {
    return Object.values(this.world.teams).filter((t) => {
      if (!t.isHuman) return true;
      if (!this.isHumanTeamOffline(t, now)) return false;
      return this.getEffectiveAutopilotSettings(t).autoTransfers;
    });
  }

  private getAutonomousUpgradeClubs(now: number): Team[] {
    return Object.values(this.world.teams).filter((t) => {
      if (!t.isHuman) return true;
      if (!this.isHumanTeamOffline(t, now)) return false;
      return this.getEffectiveAutopilotSettings(t).autoUpgradesAndSponsors;
    });
  }

  private recordOfflineAutopilotAction(
    team: Team,
    actionSummary: string,
    now: number,
    category: 'market' | 'club' = 'club',
    actionTab: 'team' | 'market' | 'hq' | 'cities' | 'store' = 'team'
  ) {
    if (!team.isHuman) return;
    const ap = this.getEffectiveAutopilotSettings(team);
    team.offlineAutopilot = {
      ...ap,
      lastRunAt: now,
      lastSummary: actionSummary,
    };
    const resolvedTab: 'team' | 'market' | 'home' =
      actionTab === 'market' ? 'market' : 'team';
    this.pushTeamNotification(
      team.id,
      {
        category,
        title: `Piloto Automático (Offline): ${actionSummary.slice(0, 78)}`,
        body: actionSummary,
        actionTab: resolvedTab,
      },
      now
    );
  }

  private isPlayerShieldedFromPoaching(player: Player): boolean {
    return Boolean(
      player.teamId &&
      player.protectedTeamId &&
      player.protectedTeamId === player.teamId
    );
  }

  private doesTeamNeedPlayerRole(teamId: string, candidate: Player, maxPerRole = 2): boolean {
    const roster = Object.values(this.world.players).filter((p) => p.teamId === teamId && !p.isStandIn);
    const sameRole = roster.filter((p) => p.role === candidate.role).sort((a, b) => b.overall - a.overall);

    // If roster is already 10/10, confirm there is at least one permanent weaker player we can release to make room!
    if (roster.length >= MAX_ROSTER_SIZE) {
      const canReleaseSameRole = sameRole.some((p) => !p.loanedFromTeamId && p.overall < candidate.overall);
      const canReleaseBench =
        sameRole.length === 0 &&
        roster.some((p) => !p.isStarter && !p.loanedFromTeamId && p.overall < candidate.overall);
      if (!canReleaseSameRole && !canReleaseBench) return false;
    }

    if (sameRole.length === 0) return true; // Missing role -> immediate priority even at 10/10!

    const bestInRole = sameRole[0];
    // Aggressive upgrade whenever the club's best player in this role is under 85 OVR (even with a 10/10 squad!)
    // e.g. 80 OVR IGL immediately pursues an 82+, 85+, or 90+ IGL on the market/auction/inquiry!
    if (bestInRole.overall < 85 && candidate.overall >= bestInRole.overall + 2) {
      return true;
    }
    // Star-level upgrade when best in role is already 85+ OVR (still upgrades even at 10/10!)
    if (bestInRole.overall >= 85 && candidate.overall >= bestInRole.overall + 3) {
      return true;
    }
    // Building role depth/backup when the squad still has room under MAX_ROSTER_SIZE
    if (sameRole.length < maxPerRole && roster.length < MAX_ROSTER_SIZE) {
      return candidate.overall >= bestInRole.overall - 4;
    }
    return false;
  }

  private integrateNewSigningIntoSquad(
    teamId: string,
    signing: Player,
    now: number
  ): { releasedPlayer: Player | null } {
    signing.benchMatchesStreak = 0;
    signing.listedForTransfer = false;
    signing.loanAvailable = false;

    const team = this.world.teams[teamId];
    let releasedPlayer: Player | null = null;

    const releaseToFreeAgency = (victim: Player, reasonLabel: string) => {
      victim.teamId = null;
      victim.isStarter = false;
      victim.listedForTransfer = false;
      victim.loanAvailable = false;
      victim.protectedTeamId = null;
      victim.benchMatchesStreak = 0;
      victim.marketValue = Math.max(
        12_000,
        Math.round((victim.marketValue * 0.9) / 1000) * 1000
      );
      victim.askingPrice = victim.marketValue;
      releasedPlayer = victim;
      if (team?.isHuman) {
        this.pushTeamNotification(
          team.id,
          {
            category: 'market',
            title: `Dispensa ${reasonLabel}: ${victim.nickname}`,
            body: `Com a chegada de ${signing.nickname} (${signing.role} · ${signing.overall} OVR), ${victim.nickname} (${victim.role} · ${victim.overall} OVR) foi dispensado para o mercado livre.`,
            actionTab: 'team',
          },
          now
        );
      }
    };

    // 1) Same-role excess cleanup: if the club ALREADY has 2+ players in signing.role (1 starter + 1+ backup),
    // automatically dismiss the weakest permanent player of THAT EXACT SAME ROLE if signing has a higher OVR!
    const existingSameRole = Object.values(this.world.players)
      .filter((p) => p.teamId === teamId && p.id !== signing.id && p.role === signing.role && !p.isStandIn)
      .sort((a, b) => a.overall - b.overall);

    if (existingSameRole.length >= 2) {
      const weakestSameRole = existingSameRole.find((p) => !p.loanedFromTeamId && p.overall < signing.overall);
      if (weakestSameRole) {
        releaseToFreeAgency(weakestSameRole, `na posição (${signing.role})`);
      }
    }

    // 1b) Hard 10/10 roster cap enforcement: if signing pushed squad over MAX_ROSTER_SIZE,
    // dismiss the genuinely lowest-OVR permanent player of the SAME ROLE first, or weakest permanent bench player overall!
    let fullSquad = Object.values(this.world.players).filter((p) => p.teamId === teamId && !p.isStandIn);
    while (fullSquad.length > MAX_ROSTER_SIZE) {
      const others = fullSquad.filter((p) => p.id !== signing.id && !p.loanedFromTeamId);
      if (others.length === 0) break;
      const sameRoleOthers = others
        .filter((p) => p.role === signing.role)
        .sort((a, b) => a.overall - b.overall);
      const benchOthers = others
        .filter((p) => !p.isStarter)
        .sort((a, b) => a.overall - b.overall);
      const anyOthers = [...others].sort((a, b) => a.overall - b.overall);
      const victim = sameRoleOthers[0] ?? benchOthers[0] ?? anyOthers[0];
      if (!victim) break;
      releaseToFreeAgency(victim, victim.role === signing.role ? `na posição (${signing.role})` : 'para vaga no elenco (10/10)');
      fullSquad = Object.values(this.world.players).filter((p) => p.teamId === teamId && !p.isStandIn);
    }

    const roster = Object.values(this.world.players).filter((p) => p.teamId === teamId && p.id !== signing.id);
    const starters = roster.filter((p) => p.isStarter);

    if (starters.length < 5) {
      signing.isStarter = true;
    } else {
      const sameRoleStarters = starters.filter((s) => s.role === signing.role).sort((a, b) => a.overall - b.overall);
      const weakestSameRole = sameRoleStarters[0];
      const weakestOverall = [...starters].sort((a, b) => a.overall - b.overall)[0];
      if (weakestSameRole && signing.overall > weakestSameRole.overall) {
        weakestSameRole.isStarter = false;
        weakestSameRole.benchMatchesStreak = 0;
        signing.isStarter = true;
      } else if (!weakestSameRole) {
        // Missing role in starting 5: replace the weakest starter from a duplicated role first (or weakest overall if >= +1 OVR)
        const roleCounts: Record<string, number> = {};
        for (const s of starters) roleCounts[s.role] = (roleCounts[s.role] ?? 0) + 1;
        const dupStarters = starters
          .filter((s) => (roleCounts[s.role] ?? 0) > 1)
          .sort((a, b) => a.overall - b.overall);
        if (dupStarters[0]) {
          dupStarters[0].isStarter = false;
          dupStarters[0].benchMatchesStreak = 0;
          signing.isStarter = true;
        } else if (weakestOverall && signing.overall >= weakestOverall.overall + 1) {
          weakestOverall.isStarter = false;
          weakestOverall.benchMatchesStreak = 0;
          signing.isStarter = true;
        } else {
          signing.isStarter = false;
        }
      } else {
        signing.isStarter = false;
      }
    }

    if (team && (!team.isHuman || (this.isHumanTeamOffline(team, now) && this.getEffectiveAutopilotSettings(team).autoLineupAndTactics))) {
      this.autoRotateTeamSquad(teamId, now, false, { isBigStage: true });
    }
    return { releasedPlayer };
  }

  // Ensures a club that lost a player (or lacks a same-role backup) replaces that exact position:
  // 1) Promote Academy prospect of that role -> 2) Sign Free Agent / Listed player of that role -> 3) Domino Inquiry on another club!
  private ensureClubRoleReplacement(
    teamId: string,
    role: PlayerRole,
    now: number,
    dominoDepth = 0
  ): boolean {
    const team = this.world.teams[teamId];
    if (!team) return false;
    if (team.isHuman) {
      const offline = this.isHumanTeamOffline(team, now);
      const ap = this.getEffectiveAutopilotSettings(team);
      if (!offline || !ap.autoTransfers) return false;
    }
    if (this.getRosterLockStatus(team.id, now).locked) return false;

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const sameRoleCount = roster.filter((p) => p.role === role).length;
    if (sameRoleCount >= 2 || roster.length >= MAX_ROSTER_SIZE) return false;

    // A) Academy Promotion First!
    const academyIdx = (team.academyPipeline ?? []).findIndex((p) => p.role === role);
    if (academyIdx !== -1) {
      const [prospect] = team.academyPipeline.splice(academyIdx, 1);
      prospect.teamId = team.id;
      prospect.originTeamId = team.id;
      prospect.homegrownClubId = team.id;
      prospect.homegrownClubTag = team.tag;
      prospect.acquisitionSource = 'academy';
      prospect.protectedTeamId = null;
      prospect.isAcademy = false;
      prospect.contractSeasonsLeft = 4;
      prospect.buyoutClause = computeBuyoutClause(prospect);
      this.world.players[prospect.id] = prospect;
      this.integrateNewSigningIntoSquad(team.id, prospect, now);
      if (team.isHuman) {
        this.recordOfflineAutopilotAction(team, `Promoveu ${prospect.nickname} (${prospect.role} · ${prospect.overall} OVR) da Base`, now, 'market', 'team');
      }
      this.dirty = true;
      return true;
    }

    // B) Market Search Specifically for `role` (Free Agents + Listed Players) — no percentage cap!
    const spendable = Math.max(0, team.cash - 15_000);
    const candidates = Object.values(this.world.players)
      .filter((p) => {
        if (p.role !== role || p.isAcademy || p.isStandIn || p.loanedFromTeamId) return false;
        if (p.teamId === team.id) return false;
        if (p.teamId !== null) {
          if (!p.listedForTransfer) return false;
          if (this.isPlayerShieldedFromPoaching(p)) return false;
          if (this.getRosterLockStatus(p.teamId, now).locked) return false;
          const sellerCount = Object.values(this.world.players).filter((x) => x.teamId === p.teamId).length;
          if (sellerCount <= 5) return false;
        }
        const price = p.teamId ? p.askingPrice : p.marketValue;
        return price <= spendable;
      })
      .sort((a, b) => b.overall - a.overall);

    const pickMarket = candidates[0];
    if (pickMarket) {
      const price = pickMarket.teamId ? pickMarket.askingPrice : pickMarket.marketValue;
      const prevTeam = pickMarket.teamId ? this.world.teams[pickMarket.teamId] : null;
      team.cash -= price;
      if (prevTeam) {
        this.settleTransferWithSellOnAndAgency(team, prevTeam, pickMarket, price, false, now);
      }
      pickMarket.teamId = team.id;
      pickMarket.acquisitionSource = prevTeam ? 'transfer' : 'free_agent';
      pickMarket.protectedTeamId = team.id;
      pickMarket.contractSeasonsLeft = 3;
      pickMarket.buyoutClause = computeBuyoutClause(pickMarket);
      this.integrateNewSigningIntoSquad(team.id, pickMarket, now);
      if (team.isHuman) {
        this.recordOfflineAutopilotAction(team, `Repôs ${role} contratando ${pickMarket.nickname} (${pickMarket.overall} OVR · $${price.toLocaleString('pt-BR')})`, now, 'market', 'team');
      }
      this.dirty = true;
      return true;
    }

    // C) Domino Club-to-Club Inquiry (if urgent starter gap or club missing role backup)
    if (dominoDepth < 2 && spendable >= 55_000) {
      const dominoDone = this.tryAiClubInquiry(team, role, now, dominoDepth + 1);
      if (dominoDone) return true;
    }

    // D) Emergency Academy Graduate if starter role is completely missing (0 in role)
    if (sameRoleCount === 0) {
      const academyLv = team.hq?.academyHub ?? 0;
      const baseOvr = clamp(65 + Math.round(academyLv * 2.1), 65, 86);
      const grad = createPlayer({
        baseOvr,
        role,
        teamId: team.id,
        isStarter: true,
        age: randInt(16, 19),
      });
      grad.originTeamId = team.id;
      grad.homegrownClubId = team.id;
      grad.homegrownClubTag = team.tag;
      grad.acquisitionSource = 'academy';
      grad.protectedTeamId = null;
      this.world.players[grad.id] = grad;
      this.integrateNewSigningIntoSquad(team.id, grad, now);
      this.dirty = true;
      return true;
    }
    return false;
  }

  // Fallback Academy Lookup & Gem Promotion: whenever the market didn't yield a higher-OVR player,
  // ANY club first checks its own Academy Pipeline (even if Academy Hub < 6!) — if a prospect beats a current player in that role,
  // it promotes the youth prospect and automatically dismisses the weaker same-role player!
  private tryPromoteAcademyGemForClub(buyer: Team, now: number): string | null {
    if (this.getRosterLockStatus(buyer.id, now).locked) return null;
    const academyLv = buyer.hq?.academyHub ?? 0;
    const pipeline = buyer.academyPipeline ?? [];
    if (pipeline.length === 0 && academyLv < 8) return null;

    const lastProm = this.lastAcademyGemPromotedAt.get(buyer.id) ?? 0;
    const cooldownMs = academyLv >= 10 ? 8 * 60 * 1000 : 12 * 60 * 1000;
    if (now - lastProm < cooldownMs) return null;

    const roster = Object.values(this.world.players).filter((p) => p.teamId === buyer.id && !p.isStandIn);
    const coreRoles: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

    // Identify priority role: missing role first -> weakest starter under 85 OVR -> role with < 2 players
    const missingRole = coreRoles.find((r) => roster.filter((p) => p.role === r).length === 0);
    const roleStrengths = coreRoles
      .map((r) => {
        const best = roster.filter((p) => p.role === r).sort((a, b) => b.overall - a.overall)[0];
        return { role: r, bestOvr: best?.overall ?? 0, count: roster.filter((p) => p.role === r).length };
      })
      .sort((a, b) => a.bestOvr - b.bestOvr);

    const weakestRoleEntry = roleStrengths[0];
    const targetRole = missingRole ?? weakestRoleEntry?.role ?? 'Rifler';
    const currentBestInTarget = weakestRoleEntry?.bestOvr ?? 0;

    // 1) Check existing Academy Pipeline first for ANY prospect that beats a current same-role player (even at 10/10!)
    const pipelineCandidates = pipeline
      .map((p, idx) => {
        const sameRole = roster.filter((r) => r.role === p.role && !r.loanedFromTeamId).sort((a, b) => a.overall - b.overall);
        const weakestInRole = sameRole[0];
        const beatsSameRole = Boolean(weakestInRole && p.overall > weakestInRole.overall);
        const needsRole = this.doesTeamNeedPlayerRole(buyer.id, p, 2);
        return { p, idx, beatsSameRole, needsRole, gain: weakestInRole ? p.overall - weakestInRole.overall : p.overall };
      })
      .filter((entry) => entry.needsRole || entry.beatsSameRole)
      .sort((a, b) => b.gain - a.gain || b.p.overall - a.p.overall);

    const bestPipelinePick = pipelineCandidates[0];
    if (bestPipelinePick) {
      const [gem] = pipeline.splice(bestPipelinePick.idx, 1);
      // Boost gem slightly if Academy Hub is 9-10/10 and hasn't matured yet
      if (academyLv >= 9 && gem.overall < 84) {
        const boost = academyLv >= 10 ? randInt(3, 6) : randInt(2, 4);
        gem.overall = clamp(gem.overall + boost, 72, 89);
        gem.attributes.aim = clamp(gem.attributes.aim + boost, 60, 96);
        gem.attributes.reflex = clamp(gem.attributes.reflex + boost, 60, 96);
        gem.attributes.gameSense = clamp(gem.attributes.gameSense + boost, 60, 96);
        gem.attributes.clutch = clamp(gem.attributes.clutch + boost, 60, 96);
        gem.attributes.utility = clamp(gem.attributes.utility + boost, 60, 96);
        gem.isWonderkid = true;
        gem.potential = 5;
      }
      gem.teamId = buyer.id;
      gem.originTeamId = buyer.id;
      gem.homegrownClubId = buyer.id;
      gem.homegrownClubTag = buyer.tag;
      gem.acquisitionSource = 'academy';
      gem.protectedTeamId = null;
      gem.isAcademy = false;
      gem.contractSeasonsLeft = 4;
      gem.buyoutClause = computeBuyoutClause(gem);
      this.world.players[gem.id] = gem;
      const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, gem, now);
      this.lastAcademyGemPromotedAt.set(buyer.id, now);
      const summary = `Subiu promessa da Base (Nv.${academyLv}/10): ${gem.nickname} (${gem.role} · ${gem.overall} OVR)${releasedPlayer ? ` dispensando ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR)` : ''}`;
      if (buyer.isHuman) {
        this.recordOfflineAutopilotAction(buyer, summary, now, 'market', 'team');
      }
      if (gem.overall >= 80 || academyLv >= 9) {
        this.pushNews(
          'MERCADO',
          `JOIA DA BASE PROMOVIDA: ${buyer.name} sobe ${gem.nickname} (${gem.age} anos · ${gem.role} · ${gem.overall} OVR)!`,
          `Sem achar opção superior no mercado, a ${buyer.tag} recorreu à própria Base (Nv.${academyLv}/10) e promoveu a joia com 15% de direitos de clube formador.${releasedPlayer ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da posição.` : ''}`,
          [buyer.id],
          now
        );
      }
      this.dirty = true;
      return summary;
    }

    // 2) When Academy Hub is elite (Nv. 8–10, especially 10/10!) and a starter is still < 85 OVR (or missing role),
    // graduate a homegrown Wonderkid prospect scaled to Academy Hub level!
    if (academyLv >= 8 && (missingRole || currentBestInTarget < 85)) {
      const minOvr = academyLv >= 10 ? 81 : academyLv === 9 ? 77 : 74;
      const maxOvr = academyLv >= 10 ? 88 : academyLv === 9 ? 84 : 81;
      const desiredOvr = clamp(Math.max(minOvr, currentBestInTarget + randInt(2, 4)), minOvr, maxOvr);
      // Only graduate if it is genuinely an upgrade over current best in role (or missing role)
      if (!missingRole && desiredOvr < currentBestInTarget + 2) return null;

      const grad = createPlayer({
        baseOvr: desiredOvr,
        role: targetRole,
        teamId: buyer.id,
        isStarter: true,
        age: randInt(16, 18),
      });
      grad.originTeamId = buyer.id;
      grad.homegrownClubId = buyer.id;
      grad.homegrownClubTag = buyer.tag;
      grad.acquisitionSource = 'academy';
      grad.protectedTeamId = null;
      grad.potential = 5;
      grad.isWonderkid = academyLv >= 9 || grad.overall >= 82;
      grad.contractSeasonsLeft = 4;
      grad.buyoutClause = computeBuyoutClause(grad);
      this.world.players[grad.id] = grad;
      const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, grad, now);
      this.lastAcademyGemPromotedAt.set(buyer.id, now);

      const summary = `Revelou joia da Base (Nv.${academyLv}/10): ${grad.nickname} (${grad.role} · ${grad.overall} OVR · ${grad.age}a)${releasedPlayer ? ` dispensando ${releasedPlayer.nickname}` : ''}`;
      if (buyer.isHuman) {
        this.recordOfflineAutopilotAction(buyer, summary, now, 'market', 'team');
      }
      this.pushNews(
        'MERCADO',
        `FÁBRICA DE CRAQUES (BASE ${academyLv}/10): ${buyer.name} revela ${grad.nickname} (${grad.age} anos · ${grad.role} · ${grad.overall} OVR)!`,
        `Sem encontrar reforço superior no mercado, a ${buyer.tag} recorreu à Academia Nv.${academyLv} e subiu a joia diretamente para disputar titularidade (com 15% de clube formador).${releasedPlayer ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da posição.` : ''}`,
        [buyer.id],
        now
      );
      this.dirty = true;
      return summary;
    }

    return null;
  }

  private tryAiClubInquiry(
    buyer: Team,
    preferredRole: PlayerRole | null,
    now: number,
    dominoDepth = 0
  ): boolean {
    if (this.getRosterLockStatus(buyer.id, now).locked) return false;
    const buyerRoster = Object.values(this.world.players).filter((p) => p.teamId === buyer.id && !p.isStandIn);
    const coreRoles: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

    // Determine target role: preferredRole -> missing role -> weakest starter < 85 OVR -> thin role (<2) -> weakest starter overall
    let targetRole = preferredRole;
    if (!targetRole) {
      const missingRole = coreRoles.find((r) => buyerRoster.filter((p) => p.role === r).length === 0);
      const weakestUnder85 = buyerRoster
        .filter((p) => p.isStarter && p.overall < 85)
        .sort((a, b) => a.overall - b.overall)[0];
      const thinRole = coreRoles.find((r) => buyerRoster.filter((p) => p.role === r).length < 2);
      const weakestStarter = buyerRoster
        .filter((p) => p.isStarter)
        .sort((a, b) => a.overall - b.overall)[0];
      targetRole = missingRole ?? weakestUnder85?.role ?? thinRole ?? weakestStarter?.role ?? pick(coreRoles);
    }

    const bestInRole = buyerRoster
      .filter((p) => p.role === targetRole)
      .sort((a, b) => b.overall - a.overall)[0];
    const minNeededOvr = bestInRole
      ? bestInRole.overall + (bestInRole.overall < 85 ? 2 : 3)
      : 68;

    // NO percentage spending cap! Keep only a minimal $15k operating buffer.
    const budget = Math.max(0, buyer.cash - 15_000);
    if (budget < 45_000) return false;

    // Look for a target player of `targetRole` on another club (AI or Human!)
    const candidates = Object.values(this.world.players)
      .filter((p) => {
        if (p.role !== targetRole || !p.teamId || p.teamId === buyer.id) return false;
        if (p.isAcademy || p.isStandIn || p.loanedFromTeamId) return false;
        if (this.isPlayerShieldedFromPoaching(p)) return false;
        if (p.overall < minNeededOvr) return false;
        if (!this.doesTeamNeedPlayerRole(buyer.id, p, 2)) return false;
        const seller = this.world.teams[p.teamId];
        if (!seller) return false;
        if (this.getRosterLockStatus(seller.id, now).locked) return false;
        const sellerRoster = Object.values(this.world.players).filter((x) => x.teamId === seller.id);
        if (sellerRoster.length <= 5) return false;
        // Avoid spamming duplicate active offers for the same player from the same club
        const dupOffer = (this.world.transferOffers ?? []).some(
          (o) =>
            o.playerId === p.id &&
            o.fromTeamId === buyer.id &&
            (o.status === 'pending' || o.status === 'countered') &&
            o.expiresAt > now
        );
        if (dupOffer) return false;
        const buyout = p.buyoutClause ?? computeBuyoutClause(p);
        return buyout * 0.72 <= budget;
      })
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 10);

    if (candidates.length === 0) return false;
    const target = candidates[0];
    const seller = this.world.teams[target.teamId!];
    if (!seller) return false;

    const sellerSameRoleCount = Object.values(this.world.players).filter(
      (x) => x.teamId === seller.id && x.role === target.role
    ).length;
    const hasBiddingWar = (this.world.transferOffers ?? []).some(
      (o) => o.playerId === target.id && o.fromTeamId !== buyer.id && o.status === 'pending' && o.expiresAt > now
    );
    const report = evaluatePlayerInquiry({
      player: target,
      buyer,
      seller,
      sellerSameRoleCount,
      hasBiddingWar,
    });

    const offerFee = Math.min(
      report.buyoutClause,
      Math.max(
        Math.round((target.marketValue * 0.98) / 1000) * 1000,
        Math.round((report.estimatedClubAsk * (report.agentVerdict === 'Facilitando' ? 0.96 : 1.0)) / 1000) * 1000
      )
    );
    const agentCommission = Math.round(((offerFee * report.agentCommissionPct) / 100) / 1000) * 1000;
    const totalCost = offerFee + agentCommission;
    if (totalCost > budget) return false;
    // If buyer cannot cover buyout and interest is very low, skip; if buyer covers buyout or interest >= 28, proceed!
    if (report.interestScore < 28 && offerFee < report.buyoutClause) return false;

    // If seller is a HUMAN club -> send a real interactive TransferOffer so the human manager can Accept / Counter / Reject!
    if (seller.isHuman) {
      this.world.transferOffers = this.world.transferOffers ?? [];
      const offer: TransferOffer = {
        id: uid('offer'),
        playerId: target.id,
        playerNickname: target.nickname,
        playerRole: target.role,
        playerOverall: target.overall,
        fromTeamId: buyer.id,
        fromTeamTag: buyer.tag,
        fromTeamName: buyer.name,
        toTeamId: seller.id,
        toTeamTag: seller.tag,
        toTeamName: seller.name,
        offeredFee: offerFee,
        buyoutClause: report.buyoutClause,
        agentCommission,
        agentProfile: report.agent.profile,
        agentName: report.agent.name,
        agentVerdict: report.agentVerdict,
        agentNote: report.agentQuote,
        isBiddingWar: hasBiddingWar,
        status: 'pending',
        createdAt: now,
        expiresAt: now + 6 * 60 * 60 * 1000,
      };
      this.world.transferOffers.unshift(offer);
      if (this.world.transferOffers.length > 60) {
        this.world.transferOffers = this.world.transferOffers.slice(0, 60);
      }
      this.pushTeamNotification(
        seller.id,
        {
          category: 'market',
          title: `SONDAGEM RECEBIDA: [${buyer.tag}] quer ${target.nickname} (${target.role})!`,
          body: `${buyer.name} ofereceu $${offerFee.toLocaleString('pt-BR')} (Multa: $${report.buyoutClause.toLocaleString('pt-BR')}). Agente ${report.agent.name}: ${report.agentVerdict}. Responda em Mercado → Sondagens.`,
          actionTab: 'market',
        },
        now
      );
      if (buyer.isHuman) {
        this.recordOfflineAutopilotAction(buyer, `Enviou sondagem por ${target.nickname} (${target.role} · ${target.overall} OVR) à ${seller.tag} por $${offerFee.toLocaleString('pt-BR')}`, now, 'market', 'market');
      }
      this.dirty = true;
      return true;
    }

    // Club-to-Club Negotiation respecting Buyout Clause & Agent verdict
    const sellerAccepts = offerFee >= report.buyoutClause || offerFee >= report.estimatedClubAsk * 0.94;
    if (!sellerAccepts) return false;

    buyer.cash -= totalCost;
    this.settleTransferWithSellOnAndAgency(buyer, seller, target, offerFee, offerFee >= report.buyoutClause, now);
    const lostRole = target.role;
    target.teamId = buyer.id;
    target.salary = report.suggestedSalary;
    target.contractSeasonsLeft = 3;
    target.buyoutClause = computeBuyoutClause(target);
    const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, target, now);

    if (buyer.isHuman) {
      this.recordOfflineAutopilotAction(
        buyer,
        `Contratou via sondagem ${target.nickname} (${target.role} · ${target.overall} OVR) da ${seller.tag} por $${totalCost.toLocaleString('pt-BR')}${releasedPlayer ? ` (dispensou ${releasedPlayer.nickname})` : ''}`,
        now,
        'market',
        'team'
      );
    }

    // Domino Effect: Seller immediately seeks a replacement for `lostRole`!
    this.ensureClubRoleReplacement(seller.id, lostRole, now, dominoDepth);

    if (offerFee >= 120_000 || target.overall >= 82) {
      const dominoTag = dominoDepth > 0 ? ' (Efeito Dominó)' : '';
      const releaseNote = releasedPlayer
        ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da posição e foi para o mercado livre.`
        : '';
      this.pushNews(
        'MERCADO',
        `SONDAGEM FECHADA${dominoTag}: ${buyer.name} tira ${target.nickname} (${target.role} · ${target.overall} OVR) da ${seller.tag}!`,
        `Negócio fechado por $${offerFee.toLocaleString('pt-BR')} (+$${agentCommission.toLocaleString('pt-BR')} ao agente ${report.agent.name} · ${report.agentVerdict}).${releaseNote}`,
        [buyer.id, seller.id],
        now
      );
    }
    this.dirty = true;
    return true;
  }

  private autoRotateTeamSquad(
    teamId: string,
    now: number,
    forceForHuman = false,
    matchContext?: { isBigStage: boolean }
  ): { swappedCount: number; swappedNames: string[] } {
    const team = this.world.teams[teamId];
    if (!team) return { swappedCount: 0, swappedNames: [] };
    if (team.isHuman && !forceForHuman) {
      const offline = this.isHumanTeamOffline(team, now);
      const ap = this.getEffectiveAutopilotSettings(team);
      const allowOnlineRotation = Boolean(matchContext && ap.autoRotateWhenOnline);
      if ((!offline || !ap.autoLineupAndTactics) && !allowOnlineRotation) {
        return { swappedCount: 0, swappedNames: [] };
      }
    }

    const roster = Object.values(this.world.players).filter((p) => p.teamId === teamId);
    if (roster.length <= 5) {
      roster.forEach((p) => {
        p.isStarter = true;
      });
      return { swappedCount: 0, swappedNames: [] };
    }

    const prevStarterIds = new Set(roster.filter((p) => p.isStarter).map((p) => p.id));
    const isInjured = (p: Player) => Boolean(p.injury && p.injury.recoveryAt > now);
    const readiness = (p: Player) =>
      p.overall - (isInjured(p) ? 24 : 0) - Math.max(0, p.fatigue - 42) * 0.52 + (p.morale - 70) * 0.04;

    // Position-Aware & Star-Promotion selection:
    // 1) Pick the best ready player for each of the 5 core CS roles present in the roster (guarantees 1 per role whenever available!)
    const chosen: Player[] = [];
    const chosenIds = new Set<string>();
    const coreRoles: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

    for (const role of coreRoles) {
      const rolePool = roster
        .filter((p) => p.role === role && !chosenIds.has(p.id))
        .sort((a, b) => readiness(b) - readiness(a) || b.overall - a.overall);
      if (rolePool.length === 0) continue;

      // Prefer a healthy non-exhausted (< 56% fatigue) player in this role; top OVR starts by default!
      const freshInRole = rolePool.find((p) => !isInjured(p) && p.fatigue < 56);
      const picked = freshInRole ?? rolePool[0];
      chosen.push(picked);
      chosenIds.add(picked.id);
    }

    // 2) Only if the roster itself lacks one of the 5 core roles, fill remaining slots up to 5 with best ready players
    if (chosen.length < 5) {
      const remaining = roster
        .filter((p) => !chosenIds.has(p.id))
        .sort((a, b) => readiness(b) - readiness(a) || b.overall - a.overall);
      for (const pl of remaining) {
        if (chosen.length >= 5) break;
        chosen.push(pl);
        chosenIds.add(pl.id);
      }
    }

    // 3) Safety: if any chosen starter is injured or heavily fatigued (>= 46%), swap ONLY with a fresher bench player of the EXACT SAME ROLE!
    let benchPool = roster.filter((p) => !chosenIds.has(p.id));
    for (let i = 0; i < chosen.length; i++) {
      const st = chosen[i];
      if (!isInjured(st) && st.fatigue < 46) continue;
      const sameRoleFresh = benchPool
        .filter((b) => b.role === st.role && !isInjured(b) && b.fatigue <= st.fatigue - 10)
        .sort((a, b) => readiness(b) - readiness(a))[0];
      if (sameRoleFresh) {
        chosenIds.delete(st.id);
        chosenIds.add(sameRoleFresh.id);
        chosen[i] = sameRoleFresh;
        benchPool = benchPool.filter((b) => b.id !== sameRoleFresh.id).concat(st);
      }
    }

    // 4) Active Match-Time Rotation on regular Division / opening matches (AI & Human clubs):
    // STRICTLY SAME-ROLE ONLY — never breaks the 5-role balance by swapping cross-position!
    const isRegularMatch = matchContext && !matchContext.isBigStage;
    if (isRegularMatch && benchPool.length > 0) {
      let rotationsApplied = 0;
      const waitingBench = [...benchPool]
        .filter((b) => !isInjured(b) && b.fatigue < 45 && (b.benchMatchesStreak ?? 0) >= 2)
        .sort((a, b) => (b.benchMatchesStreak ?? 0) - (a.benchMatchesStreak ?? 0) || b.overall - a.overall);

      for (const b of waitingBench) {
        if (rotationsApplied >= 2) break;
        const streak = b.benchMatchesStreak ?? 0;
        const sameRoleIdx = chosen.findIndex(
          (st) =>
            st.role === b.role &&
            (st.benchMatchesStreak ?? 0) === 0 &&
            (b.overall >= st.overall - 6 || (b.overall >= 82 && streak >= 3) || st.fatigue >= 28)
        );
        if (sameRoleIdx !== -1) {
          const st = chosen[sameRoleIdx];
          chosenIds.delete(st.id);
          chosenIds.add(b.id);
          chosen[sameRoleIdx] = b;
          benchPool = benchPool.filter((x) => x.id !== b.id).concat(st);
          rotationsApplied++;
        }
      }
    }

    // Apply starter flags & track swaps
    const swappedIn: Player[] = [];
    const swappedOut: Player[] = [];
    for (const p of roster) {
      const shouldStart = chosenIds.has(p.id);
      if (shouldStart && !prevStarterIds.has(p.id)) swappedIn.push(p);
      if (!shouldStart && prevStarterIds.has(p.id)) swappedOut.push(p);
      p.isStarter = shouldStart;
    }

    const swappedNames = swappedIn.map((pIn, idx) => {
      const pOut = swappedOut[idx];
      return pOut ? `${pIn.nickname} (${pIn.overall}) ↔ ${pOut.nickname} (${pOut.overall})` : `${pIn.nickname} → Titular`;
    });

    if (swappedIn.length > 0) {
      this.dirty = true;
    }
    return { swappedCount: swappedIn.length, swappedNames };
  }

  private kickoffScheduledMatch(match: Match, now: number) {
    // Big Stage (Masters, Regional, Relegation, RMR, Major, Finals/Playoffs) fields strongest 5;
    // Regular Division / opening matches actively rotate bench players (for both AI and Human clubs)!
    const isBigStage =
      match.tournamentTier === 'Major' ||
      match.tournamentTier === 'RMR' ||
      match.tournamentTier === 'Masters' ||
      match.tournamentTier === 'Regional' ||
      match.tournamentTier === 'Relegation' ||
      /final|semi|playoff|ouro|decis/i.test(match.stageLabel ?? '');
    this.autoRotateTeamSquad(match.teamAId, now, false, { isBigStage });
    this.autoRotateTeamSquad(match.teamBId, now, false, { isBigStage });
    this.syncMatchPlayerStats(match);
    match.status = 'live';
    match.startedAt = now;
    match.lastRoundAt = now - this.getRoundDurationMs() + 4000; // First round pops in 4s

    // Initialize 3 Tactical Timeouts per map for both teams
    for (const m of match.maps) {
      m.timeoutsLeftA = 3;
      m.timeoutsLeftB = 3;
      m.timeoutBoostRoundsA = 0;
      m.timeoutBoostRoundsB = 0;
      m.consecutiveLossesA = 0;
      m.consecutiveLossesB = 0;
      m.lastTimeoutNote = null;
    }
    if (match.maps[0]) match.maps[0].status = 'live';

    const teamA = this.world.teams[match.teamAId];
    const teamB = this.world.teams[match.teamBId];
    if (teamA && teamB) {
      match.stanceA = teamA.tactics.preMatchStance ?? 'Padrão';
      match.stanceB = teamB.tactics.preMatchStance ?? 'Padrão';
      // Check active Opponent Anti-Strat prep
      match.antiStratActiveA = Boolean(
        teamA.activeAntiStrat &&
          teamA.activeAntiStrat.targetTeamId === teamB.id &&
          teamA.activeAntiStrat.expiresAt > now
      );
      match.antiStratActiveB = Boolean(
        teamB.activeAntiStrat &&
          teamB.activeAntiStrat.targetTeamId === teamA.id &&
          teamB.activeAntiStrat.expiresAt > now
      );
    }
    if (teamA?.isHuman && teamB) {
      this.pushTeamNotification(
        teamA.id,
        {
          category: 'match',
          title: `Sua partida começou ao vivo!`,
          body: `[${teamA.tag}] vs [${teamB.tag}] ${teamB.name} · ${match.tournamentName} (${match.format}).`,
          actionTab: 'live',
          actionMatchId: match.id,
        },
        now
      );
    }
    if (teamB?.isHuman && teamA) {
      this.pushTeamNotification(
        teamB.id,
        {
          category: 'match',
          title: `Sua partida começou ao vivo!`,
          body: `[${teamB.tag}] vs [${teamA.tag}] ${teamA.name} · ${match.tournamentName} (${match.format}).`,
          actionTab: 'live',
          actionMatchId: match.id,
        },
        now
      );
    }
  }

  private startLiveVeto(match: Match, now: number) {
    const teamA = this.world.teams[match.teamAId];
    const teamB = this.world.teams[match.teamBId];
    if (!teamA || !teamB) return;

    const turnDurationMs = 15_000;
    const sequence: LiveVetoTurn[] =
      match.format === 'MD3'
        ? [
            { step: 1, teamId: teamA.id, action: 'ban' },
            { step: 2, teamId: teamB.id, action: 'ban' },
            { step: 3, teamId: teamA.id, action: 'pick' },
            { step: 4, teamId: teamB.id, action: 'pick' },
            { step: 5, teamId: teamA.id, action: 'ban' },
            { step: 6, teamId: teamB.id, action: 'ban' },
          ]
        : [
            { step: 1, teamId: teamA.id, action: 'ban' },
            { step: 2, teamId: teamB.id, action: 'ban' },
            { step: 3, teamId: teamA.id, action: 'ban' },
            { step: 4, teamId: teamB.id, action: 'ban' },
            { step: 5, teamId: teamA.id, action: 'ban' },
            { step: 6, teamId: teamB.id, action: 'ban' },
          ];

    match.vetoLog = [];
    match.liveVeto = {
      status: 'active',
      startedAt: now,
      turnStartedAt: now,
      turnDeadlineAt: now + turnDurationMs,
      turnDurationMs,
      currentStepIndex: 0,
      sequence,
      remainingMaps: [...OFFICIAL_MAPS],
      bannedMaps: [],
      pickedMaps: [],
      deciderMap: null,
    };

    for (const [mine, opp] of [
      [teamA, teamB],
      [teamB, teamA],
    ] as const) {
      if (mine.isHuman) {
        this.pushTeamNotification(
          mine.id,
          {
            category: 'match',
            title: `MAP VETO AO VIVO vs [${opp.tag}]!`,
            body: `Entre agora para banir e escolher mapas contra ${opp.name} (${match.format} · 15s por turno).`,
            actionTab: 'live',
            actionMatchId: match.id,
          },
          now
        );
        realtimeHub.sendToTeam(mine.id, {
          type: 'veto:update',
          matchId: match.id,
          liveVeto: match.liveVeto,
          vetoLog: match.vetoLog,
          maps: match.maps,
          status: match.status,
        });
      }
    }
  }

  private autoPlayCurrentVetoTurn(match: Match, now: number) {
    const lv = match.liveVeto;
    if (!lv || lv.status !== 'active') return;
    const turn = lv.sequence[lv.currentStepIndex];
    if (!turn) return;
    const actor = this.world.teams[turn.teamId];
    if (!actor || lv.remainingMaps.length === 0) return;

    const remSet = new Set(lv.remainingMaps);
    const sortedByMastery = [...lv.remainingMaps].sort(
      (a, b) => (actor.mapMastery[b] ?? 65) - (actor.mapMastery[a] ?? 65)
    );
    let chosen: CSMap;
    if (turn.action === 'ban') {
      if (actor.tactics.vetoBanPriority && remSet.has(actor.tactics.vetoBanPriority)) {
        chosen = actor.tactics.vetoBanPriority;
      } else {
        chosen = sortedByMastery[sortedByMastery.length - 1];
      }
    } else {
      if (actor.tactics.vetoPickPriority && remSet.has(actor.tactics.vetoPickPriority)) {
        chosen = actor.tactics.vetoPickPriority;
      } else if (actor.tactics.mapFocus && remSet.has(actor.tactics.mapFocus)) {
        chosen = actor.tactics.mapFocus;
      } else {
        chosen = sortedByMastery[0];
      }
    }
    this.applyLiveVetoStep(match, chosen, now);
  }

  private applyLiveVetoStep(match: Match, mapName: CSMap, now: number) {
    const lv = match.liveVeto;
    if (!lv || lv.status !== 'active') return;
    const turn = lv.sequence[lv.currentStepIndex];
    if (!turn) return;
    const actor = this.world.teams[turn.teamId];
    if (!actor) return;

    lv.remainingMaps = lv.remainingMaps.filter((m) => m !== mapName);
    if (turn.action === 'ban') {
      lv.bannedMaps.push(mapName);
    } else {
      lv.pickedMaps.push({ map: mapName, pickedByTeamId: actor.id });
    }
    match.vetoLog.push({
      step: turn.step,
      teamId: actor.id,
      teamTag: actor.tag,
      action: turn.action,
      map: mapName,
    });

    lv.currentStepIndex += 1;

    if (lv.currentStepIndex >= lv.sequence.length || lv.remainingMaps.length <= 1) {
      const decider = lv.remainingMaps[0] ?? OFFICIAL_MAPS[0];
      lv.deciderMap = decider;
      lv.remainingMaps = [];
      lv.status = 'completed';
      match.vetoLog.push({
        step: 7,
        teamId: 'SERVER',
        teamTag: 'DEC',
        action: 'decider',
        map: decider,
      });

      const finalMapsList: { mapName: CSMap; pickedBy: string | 'Decider' }[] =
        match.format === 'MD3'
          ? [
              ...lv.pickedMaps.map((p) => ({ mapName: p.map, pickedBy: p.pickedByTeamId })),
              { mapName: decider, pickedBy: 'Decider' },
            ]
          : [{ mapName: decider, pickedBy: 'Decider' }];

      match.maps = finalMapsList.map((pm, idx) => ({
        mapName: pm.mapName,
        pickedByTeamId: pm.pickedBy,
        scoreA: 0,
        scoreB: 0,
        currentRound: 0,
        sideA: idx % 2 === 0 ? 'CT' : 'TR',
        economyA: 800,
        economyB: 800,
        lossStreakA: 0,
        lossStreakB: 0,
        overtimeCount: 0,
        status: 'pending',
        winnerId: null,
      }));
      this.kickoffScheduledMatch(match, now);
    } else {
      lv.turnStartedAt = now;
      lv.turnDeadlineAt = now + lv.turnDurationMs;
    }

    for (const tid of [match.teamAId, match.teamBId]) {
      realtimeHub.sendToTeam(tid, {
        type: 'veto:update',
        matchId: match.id,
        liveVeto: lv,
        vetoLog: match.vetoLog,
        maps: match.maps,
        status: match.status,
      });
    }
  }

  private ensureLiveAuctions(now: number) {
    if (!this.world.auctions) this.world.auctions = [];
    const active = this.world.auctions.filter((a) => a.status === 'active' && a.endsAt > now);
    while (active.length < 3) {
      const hasSuperstar = active.some((a) => a.player.overall >= 88 || a.player.isWonderkid);
      const isSuperstarSlot = !hasSuperstar;
      const isWonderkidAuction = isSuperstarSlot && Math.random() < 0.35;
      const star = createPlayer({
        baseOvr: isWonderkidAuction ? randInt(85, 90) : isSuperstarSlot ? randInt(88, 94) : randInt(80, 87),
        role: pick(ROLES),
        teamId: null,
        isStarter: false,
        isWonderkid: isWonderkidAuction,
        age: isWonderkidAuction ? randInt(17, 19) : isSuperstarSlot ? randInt(19, 24) : randInt(19, 26),
      });
      star.gear = createDefaultGear(isSuperstarSlot ? 92 : 86);
      const isMillionaireStar = isSuperstarSlot || star.overall >= 88 || Boolean(star.isWonderkid);
      const startBid = isMillionaireStar
        ? Math.round((star.marketValue * 0.72) / 10000) * 10000
        : Math.round((star.marketValue * 0.74) / 1000) * 1000;
      const auc: PlayerAuction = {
        id: uid('auc'),
        player: star,
        currentBid: startBid,
        minNextBid: startBid,
        highestBidderTeamId: null,
        highestBidderTag: null,
        startedAt: now,
        endsAt: now + randInt(14, 24) * 60 * 1000,
        status: 'active',
        bidCount: 0,
      };
      this.world.auctions.push(auc);
      active.push(auc);
      if (isSuperstarSlot) {
        this.pushNews(
          'MERCADO',
          isWonderkidAuction
            ? `JOIA NO LEILÃO MILIONÁRIO: ${star.nickname} (${star.age} anos · ${star.overall} OVR · 5★)!`
            : `LEILÃO MILIONÁRIO ABERTO: ${star.nickname} (${star.overall} OVR · ${star.role}) vai a martelo!`,
          `Lance inicial de $${startBid.toLocaleString('pt-BR')} (valor estimado $${star.marketValue.toLocaleString('pt-BR')}). Gigantes da elite e clubes com aporte milionário já entram na briga!`,
          [],
          now
        );
      }
      this.dirty = true;
    }
  }

  private processAuctions(now: number) {
    if (!this.world.auctions) this.world.auctions = [];
    let changed = false;

    for (const auc of this.world.auctions) {
      if (auc.status === 'active' && now >= auc.endsAt) {
        auc.status = 'closed';
        changed = true;
        if (auc.highestBidderTeamId) {
          const winnerTeam = this.world.teams[auc.highestBidderTeamId];
          const roster = winnerTeam
            ? Object.values(this.world.players).filter((p) => p.teamId === winnerTeam.id)
            : [];
          const sameRoleOnWinner = roster.filter((p) => p.role === auc.player.role && !p.isStandIn);
          const canAutoMakeRoom =
            sameRoleOnWinner.some((p) => !p.loanedFromTeamId && p.overall < auc.player.overall) ||
            roster.some((p) => !p.isStarter && !p.loanedFromTeamId && !p.isStandIn);
          if (
            winnerTeam &&
            winnerTeam.cash >= auc.currentBid &&
            (roster.length < MAX_ROSTER_SIZE || canAutoMakeRoom)
          ) {
            winnerTeam.cash -= auc.currentBid;
            auc.player.teamId = winnerTeam.id;
            auc.player.acquisitionSource = 'auction';
            auc.player.protectedTeamId = winnerTeam.id;
            auc.player.morale = clamp(auc.player.morale + 10, 0, 100);
            this.world.players[auc.player.id] = auc.player;
            this.integrateNewSigningIntoSquad(winnerTeam.id, auc.player, now);
            this.pushNews(
              'MERCADO',
              `MARTELO BATIDO: ${winnerTeam.name} vence leilão por ${auc.player.nickname}!`,
              `Após ${auc.bidCount} lances, a ${winnerTeam.tag} arremata o ${auc.player.role} (${auc.player.overall} OVR) por $${auc.currentBid.toLocaleString('pt-BR')}.`,
              [winnerTeam.id],
              now
            );
            if (winnerTeam.isHuman) {
              this.pushTeamNotification(
                winnerTeam.id,
                {
                  category: 'market',
                  title: `Leilão vencido: ${auc.player.nickname} (${auc.player.overall} OVR)`,
                  body: `O ${auc.player.role} foi integrado ao seu elenco por $${auc.currentBid.toLocaleString('pt-BR')}.`,
                  actionTab: 'team',
                },
                now
              );
              this.pushSystemMail(
                winnerTeam.id,
                `Contrato Confirmado · ${auc.player.nickname}`,
                `Parabéns! Seu clube arrematou ${auc.player.nickname} (${auc.player.role}, ${auc.player.overall} OVR) no leilão oficial por $${auc.currentBid.toLocaleString('pt-BR')}. O atleta já está disponível na aba Meu Time.`,
                now
              );
            }
          }
        }
      }
    }

    const closed = this.world.auctions
      .filter((a) => a.status === 'closed')
      .sort((a, b) => b.endsAt - a.endsAt)
      .slice(0, 6);
    const active = this.world.auctions.filter((a) => a.status === 'active');
    if (changed || active.length < 3) {
      this.world.auctions = [...active, ...closed];
      this.ensureLiveAuctions(now);
      this.dirty = true;
    }
  }

  private getRosterLockStatus(teamId?: string | null, now = Date.now()): { locked: boolean; reason: string | null } {
    if (this.world.manualRosterLock === true) {
      return {
        locked: true,
        reason: 'Roster Lock ativado manualmente pela Administração Global.',
      };
    }
    if (this.world.manualRosterLock === false) {
      return { locked: false, reason: null };
    }
    if (now >= this.world.seasonEndsAt - 6 * 60 * 60 * 1000) {
      return {
        locked: true,
        reason: 'Roster Lock ativo nas últimas 6 horas antes do fechamento da temporada semanal.',
      };
    }
    const majorTour = this.world.majorDirector.tournamentId
      ? this.world.tournaments[this.world.majorDirector.tournamentId]
      : null;
    if (majorTour && majorTour.status === 'live') {
      if (!teamId || majorTour.participantIds.includes(teamId)) {
        return {
          locked: true,
          reason: `Roster Lock do ${majorTour.name}: elencos bloqueados durante a disputa do Major.`,
        };
      }
    }
    return { locked: false, reason: null };
  }

  private launchMajorAfterRmr(rmrQualifiers: string[], now: number) {
    const lockedDirect =
      Array.isArray(this.world.majorDirector.invitedTeamIds) &&
      this.world.majorDirector.invitedTeamIds.length === 12
        ? this.world.majorDirector.invitedTeamIds
        : this.computeRegionalMajorAndRmrSlots().directMajorIds;

    const invitedSet = new Set<string>(lockedDirect);
    for (const qId of rmrQualifiers) {
      if (invitedSet.size < 16) invitedSet.add(qId);
    }
    // Fill any remaining slot by VRS if duplicate occurred
    if (invitedSet.size < 16) {
      const rest = Object.values(this.world.teams)
        .sort((a, b) => a.vrsRank - b.vrsRank)
        .map((t) => t.id);
      for (const id of rest) {
        if (invitedSet.size >= 16) break;
        invitedSet.add(id);
      }
    }

    const invited = Array.from(invitedSet);
    const plannedMajor = this.world.majorDirector.scheduledAt;
    const majorStart =
      typeof plannedMajor === 'number' && plannedMajor > now + 5 * 60 * 1000
        ? plannedMajor
        : now + 10 * 60 * 1000;
    const tourId = uid('major');

    const majorTour: Tournament = {
      id: tourId,
      name: `ApexCS Major Championship — Temp. ${this.world.seasonNumber}`,
      tier: 'Major',
      format: 'SwissKnockout',
      matchFormat: 'MD3',
      status: 'upcoming',
      maxTeams: 16,
      prizePool: 3200000,
      scheduledAt: majorStart,
      startedAt: null,
      finishedAt: null,
      participantIds: invited,
      swissTable: invited.map((teamId) => ({
        teamId,
        wins: 0,
        losses: 0,
        roundDiff: 0,
        eliminated: false,
        qualified: false,
      })),
      swissRound: 0,
      winsToQualify: 3,
      lossesToEliminate: 3,
      hasDoubleElim: true,
      bracketSlots: this.initDoubleElimSlots('Suíça'),
      brackets: [],
      winnerId: null,
      description:
        'O maior campeonato da temporada (6 Américas · 4 Europa · 2 APAC + 4 classificados do RMR Play-In): Fase Suíça (3V/3D) + Playoffs Winner & Lower MD3 em Palco LAN.',
    };

    this.world.tournaments[tourId] = majorTour;
    this.world.majorDirector = {
      ...this.world.majorDirector,
      status: 'scheduled',
      scheduledAt: majorStart,
      tournamentId: tourId,
      rationale: `RMR Play-In encerrado! 12 classificados regionais (6 AM · 4 EU · 2 APAC) + 4 vencedores do RMR confirmados no Major Championship (${getBrtParts(majorStart).label}).`,
      invitedTeamIds: invited,
    };

    const qTags = rmrQualifiers.map((id) => this.world.teams[id]?.tag ?? id).join(', ');
    const rmrSet = new Set(rmrQualifiers);
    let totalStickersDistributed = 0;

    for (const tid of invited) {
      const team = this.world.teams[tid];
      if (!team) continue;

      // Award Major Sticker Capsule & Million-Dollar Sticker Royalties
      const fanbaseNow = team.fanbase ?? createDefaultFanbase(team.division, team.titlesWon);
      const royalty = Math.round(450_000 + Math.min(450_000, fanbaseNow * 4.5));
      const capsuleTier: MajorStickerCapsule['tier'] = rmrSet.has(tid) ? 'Contenders' : 'Challengers';
      const capsule: MajorStickerCapsule = {
        id: uid('stk'),
        seasonNumber: this.world.seasonNumber,
        tournamentId: tourId,
        tournamentName: majorTour.name,
        tier: capsuleTier,
        royaltyEarned: royalty,
        awardedAt: now,
      };
      if (!Array.isArray(team.stickerCapsules)) team.stickerCapsules = [];
      team.stickerCapsules.unshift(capsule);
      team.cash += royalty;
      team.fanbase = Math.min(2_500_000, fanbaseNow + 3_500);
      totalStickersDistributed += royalty;

      if (team.isHuman) {
        this.pushTeamNotification(
          tid,
          {
            category: 'tournament',
            title: `Major + Cápsula de Stickers (+$${royalty.toLocaleString('pt-BR')})!`,
            body: `Confirmado entre os 16 do Major! Sua Cápsula ${capsuleTier} já rendeu $${royalty.toLocaleString('pt-BR')} em royalties e +3.500 torcedores.`,
            actionTab: 'team',
          },
          now
        );
        this.pushSystemMail(
          tid,
          `Convocação Major + Royalties de Stickers (Temp. ${this.world.seasonNumber})`,
          `${team.managerName}, [${team.tag}] ${team.name} está oficialmente confirmado no ApexCS Major Championship ($1.000.000)!\n\nSua Cápsula Oficial de Stickers (${capsuleTier}) foi lançada na loja global e rendeu imediatamente $${royalty.toLocaleString('pt-BR')} em royalties ao caixa do clube (além de +3.500 novos torcedores). Chegar aos Playoffs (Legends) ou vencer o Major libera royalties extras!`,
          now
        );
      }
    }
    this.pushNews(
      'MAJOR',
      `MAJOR & STICKERS CONFIRMADOS: 16 clubes faturam $${(totalStickersDistributed / 1_000_000).toFixed(1)}M em Cápsulas!`,
      `12 Regionais (6 AM · 4 EU · 2 APAC) + [${qTags}] fecham o elenco da Temp. ${this.world.seasonNumber} (${getBrtParts(majorStart).label}). Cada classificado recebeu royalties da Cápsula Oficial de Stickers do Major!`,
      invited.slice(0, 6),
      now
    );
    this.dirty = true;
  }

  private getDivisionDailyRelegationStandings(div: number, now: number): Team[] {
    const divTeams = Object.values(this.world.teams).filter((t) => t.division === div);
    const cutoff = now - 24 * 60 * 60 * 1000;
    const stats = new Map<string, { wins: number; losses: number; rd: number }>();
    for (const t of divTeams) {
      stats.set(t.id, { wins: 0, losses: 0, rd: 0 });
    }

    for (const m of Object.values(this.world.matches)) {
      if (m.status !== 'finished' || m.tournamentTier === 'Scrim') continue;
      if ((m.finishedAt ?? 0) < cutoff) continue;
      const sA = stats.get(m.teamAId);
      const sB = stats.get(m.teamBId);
      if (!sA && !sB) continue;
      const rDiffA = m.maps.reduce((sum, mp) => sum + (mp.scoreA - mp.scoreB), 0);
      if (sA) {
        if (m.winnerId === m.teamAId) sA.wins += 1;
        else if (m.winnerId === m.teamBId) sA.losses += 1;
        sA.rd += rDiffA;
      }
      if (sB) {
        if (m.winnerId === m.teamBId) sB.wins += 1;
        else if (m.winnerId === m.teamAId) sB.losses += 1;
        sB.rd -= rDiffA;
      }
    }

    return [...divTeams].sort((a, b) => {
      const sa = stats.get(a.id)!;
      const sb = stats.get(b.id)!;
      const netA = sa.wins - sa.losses;
      const netB = sb.wins - sb.losses;
      if (netB !== netA) return netB - netA;
      if (sb.wins !== sa.wins) return sb.wins - sa.wins;
      if (sb.rd !== sa.rd) return sb.rd - sa.rd;
      if (b.divisionPoints !== a.divisionPoints) return b.divisionPoints - a.divisionPoints;
      const regA = a.divisionRegWins ?? a.divisionWins;
      const regB = b.divisionRegWins ?? b.divisionWins;
      if (regB !== regA) return regB - regA;
      const divRdA = a.divisionRoundsWon - a.divisionRoundsLost;
      const divRdB = b.divisionRoundsWon - b.divisionRoundsLost;
      if (divRdB !== divRdA) return divRdB - divRdA;
      return b.vrsPoints - a.vrsPoints;
    });
  }

  private spawnDailyRelegationPlayoffs(scheduledAt: number, startNow: boolean, now: number): Tournament[] {
    const standingsByDiv: Record<number, Team[]> = {
      1: this.getDivisionDailyRelegationStandings(1, now),
      2: this.getDivisionDailyRelegationStandings(2, now),
      3: this.getDivisionDailyRelegationStandings(3, now),
      4: this.getDivisionDailyRelegationStandings(4, now),
      5: this.getDivisionDailyRelegationStandings(5, now),
    };

    const dateTag = getBrtParts(now).dateKey.slice(5).split('-').reverse().join('/');
    const spawned: Tournament[] = [];

    for (let upperDiv = 1; upperDiv <= 4; upperDiv++) {
      const lowerDiv = upperDiv + 1;
      const upperList = standingsByDiv[upperDiv];
      const lowerList = standingsByDiv[lowerDiv];
      if (upperList.length < 6 || lowerList.length < 6) continue;

      const bottom3Upper = upperList.slice(-3); // 14th, 15th, 16th of upperDiv
      const top3Lower = lowerList.slice(0, 3); // 1st, 2nd, 3rd of lowerDiv
      // Seed Round 1 as Upper #14 vs Lower #3, Upper #15 vs Lower #2, Upper #16 vs Lower #1
      const ordered = [
        bottom3Upper[0],
        bottom3Upper[1],
        bottom3Upper[2],
        top3Lower[2],
        top3Lower[1],
        top3Lower[0],
      ];

      const cfg = RELEGATION_TIER_CONFIG[upperDiv];
      const tourId = uid(`relegation_d${upperDiv}d${lowerDiv}`);
      const tour: Tournament = {
        id: tourId,
        name: `Relegation Div ${upperDiv} ↔ Div ${lowerDiv} (${dateTag})`,
        tier: 'Relegation',
        format: 'SwissKnockout',
        matchFormat: 'MD3',
        status: startNow ? 'live' : 'upcoming',
        relegationUpperDiv: upperDiv,
        relegationSpots: 3,
        maxTeams: 6,
        prizePool: cfg.prizePool,
        scheduledAt,
        startedAt: startNow ? scheduledAt : null,
        finishedAt: null,
        participantIds: ordered.map((t) => t.id),
        swissTable: ordered.map((t) => ({
          teamId: t.id,
          wins: 0,
          losses: 0,
          roundDiff: 0,
          eliminated: false,
          qualified: false,
        })),
        swissRound: 0,
        winsToQualify: 2,
        lossesToEliminate: 2,
        hasDoubleElim: false,
        bracketSlots: [],
        brackets: [],
        winnerId: null,
        isFixedDaily: true,
        dailyHourBrt: 19,
        description: `Torneio diário de Acesso & Rebaixamento (19:30 BRT): 3 piores do dia na Divisão ${upperDiv} vs 3 melhores da Divisão ${lowerDiv}. Fase Suíça (2V garante Div. ${upperDiv} com bônus de acesso de $${cfg.promoCashBonus.toLocaleString('pt-BR')} / 2D cai para Div. ${lowerDiv}).`,
      };

      if (startNow) {
        this.spawnNextSwissRound(tour, scheduledAt);
      }
      this.world.tournaments[tourId] = tour;
      spawned.push(tour);
    }

    if (spawned.length > 0) {
      this.pushNews(
        'TEMPORADA',
        `Relegation Diário convocado nas 4 fronteiras (19:30 BRT)!`,
        `Os 3 melhores do dia de cada divisão desafiam os 3 piores da divisão acima (Div 5↔4, 4↔3, 3↔2 e 2↔1) em Fase Suíça 2V/2D valendo acesso imediato e bônus em caixa.`,
        spawned.flatMap((t) => t.participantIds.slice(0, 2)).slice(0, 6),
        now
      );
      for (const tour of spawned) {
        for (const tid of tour.participantIds) {
          const team = this.world.teams[tid];
          if (team?.isHuman) {
            const isChallenger = team.division > (tour.relegationUpperDiv ?? 1);
            this.pushTeamNotification(
              tid,
              {
                category: 'tournament',
                title: isChallenger
                  ? `Convocado para disputar o Acesso (Div ${tour.relegationUpperDiv})!`
                  : `Alerta de Relegation (Div ${tour.relegationUpperDiv})`,
                body: isChallenger
                  ? `Seu desempenho no dia classificou [${team.tag}] para o ${tour.name}. Vença 2 séries para subir!`
                  : `[${team.tag}] disputa o ${tour.name} às 19:30 BRT para defender sua vaga na Divisão ${tour.relegationUpperDiv}.`,
                actionTab: 'tournaments',
              },
              now
            );
          }
        }
      }
    }
    return spawned;
  }

  private swapTeamsInActiveDivisionLeagues(upperDiv: number, lowerDiv: number, promoTeamId: string, relTeamId: string) {
    const upperLeague = Object.values(this.world.tournaments).find(
      (t) => t.tier === 'Divisão' && t.divisionFilter === upperDiv && t.status !== 'finished'
    );
    const lowerLeague = Object.values(this.world.tournaments).find(
      (t) => t.tier === 'Divisão' && t.divisionFilter === lowerDiv && t.status !== 'finished'
    );

    if (upperLeague) {
      upperLeague.participantIds = upperLeague.participantIds.map((id) =>
        id === relTeamId ? promoTeamId : id
      );
      for (const br of upperLeague.brackets) {
        for (const mid of br.matchIds) {
          const m = this.world.matches[mid];
          if (!m || m.status !== 'scheduled') continue;
          if (m.teamAId === relTeamId && m.teamBId !== promoTeamId) m.teamAId = promoTeamId;
          else if (m.teamBId === relTeamId && m.teamAId !== promoTeamId) m.teamBId = promoTeamId;
        }
      }
    }

    if (lowerLeague) {
      lowerLeague.participantIds = lowerLeague.participantIds.map((id) =>
        id === promoTeamId ? relTeamId : id
      );
      for (const br of lowerLeague.brackets) {
        for (const mid of br.matchIds) {
          const m = this.world.matches[mid];
          if (!m || m.status !== 'scheduled') continue;
          if (m.teamAId === promoTeamId && m.teamBId !== relTeamId) m.teamAId = relTeamId;
          else if (m.teamBId === promoTeamId && m.teamAId !== relTeamId) m.teamBId = relTeamId;
        }
      }
    }
  }

  private triggerAiPromotionInvestments(team: Team, now: number) {
    if (team.isHuman) return;
    const cfg = RELEGATION_TIER_CONFIG[team.division] ?? RELEGATION_TIER_CONFIG[4];
    const upgradesSummary: string[] = [];

    // 1. Upgrade lowest-level HQ building if affordable
    team.hq = team.hq ?? createDefaultHQ(team.division, false);
    const hqCandidates = [...HQ_BUILDINGS_CATALOG]
      .map((spec) => {
        const lvl = team.hq![spec.key] ?? 0;
        const cost = Math.round(spec.baseCost * Math.pow(spec.costMultiplier, lvl));
        return { spec, lvl, cost };
      })
      .filter((c) => c.lvl < c.spec.maxLevel && team.cash >= c.cost * 1.15)
      .sort((a, b) => a.lvl - b.lvl || a.cost - b.cost);

    if (hqCandidates.length > 0) {
      const chosen = hqCandidates[0];
      team.cash -= chosen.cost;
      team.hq[chosen.spec.key] = chosen.lvl + 1;
      upgradesSummary.push(`${chosen.spec.name} Nv.${chosen.lvl + 1}`);
    }

    // 2. Upgrade coaching/analyst/psychologist staff if below division ambition
    team.staff = team.staff ?? createDefaultStaff(team.division, false);
    const staffTarget = team.division <= 2 ? 3 : 2;
    const staffRoles: { key: keyof TeamStaff; label: string }[] = [
      { key: 'coachLevel', label: 'Head Coach' },
      { key: 'analystLevel', label: 'Analista' },
      { key: 'psychologistLevel', label: 'Psicólogo' },
    ];
    const staffCand = staffRoles
      .map((r) => ({ ...r, lvl: team.staff![r.key], cost: STAFF_LEVEL_COSTS[team.staff![r.key]] ?? STAFF_LEVEL_COSTS[2] }))
      .filter((r) => r.lvl < staffTarget && team.cash >= r.cost * 1.2)
      .sort((a, b) => a.lvl - b.lvl);

    if (staffCand.length > 0) {
      const s = staffCand[0];
      team.cash -= s.cost;
      team.staff[s.key] += 1;
      upgradesSummary.push(`${s.label} Nv.${team.staff[s.key]}`);
    }

    // 3. Sign a stronger free agent starter if not roster-locked
    if (!this.getRosterLockStatus(team.id, now).locked) {
      const teamPlayers = Object.values(this.world.players).filter((p) => p.teamId === team.id);
      const starters = teamPlayers.filter((p) => p.isStarter).sort((a, b) => a.overall - b.overall);
      const weakestStarter = starters[0];
      const minWantedOvr = Math.max(cfg.minTargetOvr, (weakestStarter?.overall ?? 64) + 2);

      const freeAgents = Object.values(this.world.players)
        .filter(
          (p) =>
            p.teamId === null &&
            !p.isAcademy &&
            p.overall >= minWantedOvr &&
            p.marketValue <= team.cash * 0.72
        )
        .sort((a, b) => b.overall - a.overall);

      const target = freeAgents[0];
      if (target) {
        team.cash -= target.marketValue;
        target.teamId = team.id;
        this.integrateNewSigningIntoSquad(team.id, target, now);
        // Release excess bench if roster grew > MAX_ROSTER_SIZE
        const updatedRoster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
        if (updatedRoster.length > MAX_ROSTER_SIZE) {
          const excessBench = updatedRoster
            .filter((p) => !p.isStarter)
            .sort((a, b) => a.overall - b.overall)[0];
          if (excessBench) {
            excessBench.teamId = null;
            excessBench.listedForTransfer = false;
          }
        }
        upgradesSummary.push(`reforço ${target.nickname} (${target.overall} OVR)`);
      }
    }

    if (upgradesSummary.length > 0 && team.division <= 2) {
      this.pushNews(
        'MERCADO',
        `Recém-promovida à Divisão ${team.division}, ${team.name} investe pesado`,
        `Para segurar a vaga contra a elite, o clube anunciou: ${upgradesSummary.join(' · ')}.`,
        [team.id],
        now
      );
    }
  }

  private applyDailyRelegationResults(tour: Tournament, qualifiers: string[], now: number) {
    const upperDiv = tour.relegationUpperDiv;
    if (!upperDiv || upperDiv < 1 || upperDiv > 4) return;
    const lowerDiv = upperDiv + 1;
    const cfg = RELEGATION_TIER_CONFIG[upperDiv];
    const qualifierSet = new Set(qualifiers);

    const newlyPromoted = qualifiers
      .map((id) => this.world.teams[id])
      .filter((t): t is Team => Boolean(t && t.division === lowerDiv));

    const newlyRelegated = tour.participantIds
      .filter((id) => !qualifierSet.has(id))
      .map((id) => this.world.teams[id])
      .filter((t): t is Team => Boolean(t && t.division === upperDiv));

    const swapCount = Math.min(newlyPromoted.length, newlyRelegated.length);
    const promotedTags: string[] = [];
    const relegatedTags: string[] = [];

    for (let i = 0; i < swapCount; i++) {
      const promo = newlyPromoted[i];
      const rel = newlyRelegated[i];

      promo.division = upperDiv;
      promo.promotedAt = now;
      promo.cash += cfg.promoCashBonus;
      promo.vrsPoints += cfg.promoVrsBonus;
      promo.vrsDelta = cfg.promoVrsBonus;
      promo.chemistry = clamp(promo.chemistry + 3, 25, 100);
      // Both promoted and relegated clubs enter their new division starting fresh with 0 division points
      promo.divisionPoints = 0;
      promo.divisionPlayed = 0;
      promo.divisionWins = 0;
      promo.divisionLosses = 0;
      promo.divisionRegWins = 0;
      promo.divisionOtWins = 0;
      promo.divisionOtLosses = 0;
      promo.divisionRoundsWon = 0;
      promo.divisionRoundsLost = 0;
      for (const p of Object.values(this.world.players)) {
        if (p.teamId === promo.id) {
          p.morale = clamp(p.morale + 6, 20, 100);
        }
      }

      rel.division = lowerDiv;
      rel.divisionPoints = 0;
      rel.divisionPlayed = 0;
      rel.divisionWins = 0;
      rel.divisionLosses = 0;
      rel.divisionRegWins = 0;
      rel.divisionOtWins = 0;
      rel.divisionOtLosses = 0;
      rel.divisionRoundsWon = 0;
      rel.divisionRoundsLost = 0;
      for (const p of Object.values(this.world.players)) {
        if (p.teamId === rel.id) {
          p.morale = clamp(p.morale - 4, 20, 100);
        }
      }

      this.swapTeamsInActiveDivisionLeagues(upperDiv, lowerDiv, promo.id, rel.id);
      this.triggerAiPromotionInvestments(promo, now);

      if (promo.isHuman) {
        this.pushTeamNotification(
          promo.id,
          {
            category: 'club',
            title: `ACESSO CONFIRMADO! Bem-vindo à Divisão ${upperDiv}`,
            body: `Você subiu para a Divisão ${upperDiv} com 0 pontos na nova divisão, +$${cfg.promoCashBonus.toLocaleString('pt-BR')} e +${cfg.promoVrsBonus} VRS de bônus.`,
            actionTab: 'tournaments',
          },
          now
        );
        this.pushSystemMail(
          promo.id,
          `Promoção Oficial · Divisão ${upperDiv}`,
          `Parabéns, ${promo.managerName}! [${promo.tag}] ${promo.name} subiu para a Divisão ${upperDiv} pelo Relegation Diário e inicia a disputa na nova divisão zerado (0 pts), mantendo seu Ranking VRS (+${cfg.promoVrsBonus} pts) e +$${cfg.promoCashBonus.toLocaleString('pt-BR')} em caixa.`,
          now
        );
      }
      if (rel.isHuman) {
        this.pushTeamNotification(
          rel.id,
          {
            category: 'club',
            title: `Rebaixamento para a Divisão ${lowerDiv}`,
            body: `Após o ${tour.name}, [${rel.tag}] inicia os próximos ciclos na Divisão ${lowerDiv} com 0 pontos. Reforce o elenco para buscar o retorno amanhã às 19:30 BRT.`,
            actionTab: 'team',
          },
          now
        );
      }

      promotedTags.push(promo.tag);
      relegatedTags.push(rel.tag);
    }

    this.recomputeVrsRanks();

    if (swapCount > 0) {
      this.pushNews(
        'TEMPORADA',
        `Acesso definido (Div ${upperDiv} ↔ Div ${lowerDiv}): [${promotedTags.join(', ')}] sobem!`,
        `[${promotedTags.join(', ')}] garantiram vaga na Divisão ${upperDiv} (+$${cfg.promoCashBonus.toLocaleString('pt-BR')} de bônus de acesso), enquanto [${relegatedTags.join(', ')}] caem para a Divisão ${lowerDiv}.`,
        [...newlyPromoted.slice(0, swapCount).map((t) => t.id), ...newlyRelegated.slice(0, swapCount).map((t) => t.id)],
        now
      );
    } else {
      this.pushNews(
        'TEMPORADA',
        `Divisão ${upperDiv} defende todas as vagas no Relegation Diário`,
        `Os 3 clubes da Divisão ${upperDiv} venceram a Fase Suíça e mantiveram suas posições diante dos desafiantes da Divisão ${lowerDiv}.`,
        qualifiers.slice(0, 3),
        now
      );
    }
    this.dirty = true;
  }

  private runTournamentSchedulerAndDirector(now: number) {
    const brt = getBrtParts(now);

    // Daily schedule: ONLY Daily Masters (21:00 BRT) and Daily Regional Cups (22:15 BRT) — NO daily Relegation!
    // Promotion & Relegation happen at the end of each 7-day season; RMR (Day 5) & Major (Day 6) remain on their fixed days.
    const isRmrOrMajorDay = isRmrOrMajorDayKey(
      brt.dateKey,
      this.world.majorDirector.rmrScheduledAt,
      this.world.majorDirector.scheduledAt
    );
    const rmrOrMajorLiveOrSoon = Object.values(this.world.tournaments).some(
      (t) =>
        (t.tier === 'Major' || t.tier === 'RMR') &&
        (t.status === 'live' || (t.status === 'upcoming' && t.scheduledAt - now <= 2 * 60 * 60 * 1000))
    );

    const seasonRolloverImminent = now >= this.world.seasonEndsAt - 30 * 60 * 1000;

    // 1b. Daily ApexCS Masters — 21:00 BRT every day (skipped on RMR & Major days or right before rollover)
    const mastersKey = `Masters:${brt.dateKey}`;
    if (
      brt.hour === 21 &&
      !seasonRolloverImminent &&
      !isRmrOrMajorDay &&
      !rmrOrMajorLiveOrSoon &&
      this.world.lastDailyCupDateKey[mastersKey] !== brt.dateKey &&
      this.world.lastDailyCupDateKey['22:Masters'] !== brt.dateKey
    ) {
      this.world.lastDailyCupDateKey[mastersKey] = brt.dateKey;
      this.world.lastDailyCupDateKey['22:Masters'] = brt.dateKey;
      this.spawnShowdownOrMasters('Masters', now + 3 * 60 * 1000, false, 21);
      this.dirty = true;
    }

    // 1c. Daily Simultaneous Regional Cups — 22:15 BRT right after Masters (skipped on RMR & Major days or right before rollover)
    const regionalDayKey = `RegionalCups:${brt.dateKey}`;
    if (
      brt.hour === 22 &&
      brt.minute >= 15 &&
      !seasonRolloverImminent &&
      !isRmrOrMajorDay &&
      !rmrOrMajorLiveOrSoon &&
      this.world.lastDailyCupDateKey[regionalDayKey] !== brt.dateKey
    ) {
      this.world.lastDailyCupDateKey[regionalDayKey] = brt.dateKey;
      this.spawnSeasonRegionalCups(now + 2 * 60 * 1000, false, now);
      this.dirty = true;
    }

    // 2. Per-Division Synchronized Circuit Cycles
    // Each division (1..5) runs 2 simultaneous 8-team tournaments covering all 16 teams.
    // The 2 tournaments of the SAME division always wait for each other to finish, then trigger
    // a 10-minute draw interval and reshuffle all 16 teams independently of other divisions.
    this.ensureDivisionCyclesInitialized();
    const majorOrMastersBusy = this.isMajorOrMastersBusy(now);

    for (let div = 1; div <= 5; div++) {
      const divState = this.world.divisionCycles![div];
      const activeDivTours = Object.values(this.world.tournaments).filter(
        (t) =>
          t.divisionFilter === div &&
          t.cycleNumber === divState.cycleNumber &&
          t.status !== 'finished'
      );

      if (activeDivTours.length > 0) {
        if (divState.nextCycleAt !== null) {
          divState.nextCycleAt = null;
          this.dirty = true;
        }
        continue;
      }

      // Both tournaments of this division have finished!
      if (div === 1 && majorOrMastersBusy) {
        // Hold Division 1 next cycle while Masters or Major is live/imminent without stalling Divs 2-5
        continue;
      }

      if (!divState.nextCycleAt) {
        divState.nextCycleAt = now + 10 * 60 * 1000; // 10-minute break & fresh draw for this division
        this.dirty = true;
      } else if (now >= divState.nextCycleAt) {
        divState.cycleNumber += 1;
        divState.nextCycleAt = null;
        const spawned = this.spawnSingleDivisionCycle(div, now, false);
        if (spawned.length === 0) {
          // Safety rollback if spawning was deferred (e.g. Masters started right at boundary)
          divState.cycleNumber -= 1;
        }
        this.dirty = true;
      }
    }
    this.syncLegacyCircuitSummary();

    // 3. Fixed-Schedule RMR Play-In (Day 5 at 20:00 BRT) -> Major Championship (Day 6 at 20:00 BRT)
    const totalSpan = Math.max(1, this.world.seasonEndsAt - this.world.seasonStartedAt);
    const progress = clamp((now - this.world.seasonStartedAt) / totalSpan, 0, 1);
    const progressPct = Math.round(progress * 100);

    const top16 = Object.values(this.world.teams)
      .sort((a, b) => a.vrsRank - b.vrsRank)
      .slice(0, 16);
    const recentFinished = Object.values(this.world.matches).filter(
      (m) => m.status === 'finished' && now - (m.finishedAt ?? 0) < 24 * 60 * 60 * 1000
    ).length;
    const avgVolatility =
      top16.reduce((s, t) => s + Math.abs(t.vrsDelta), 0) / Math.max(1, top16.length);
    const stability = clamp(Math.round(62 + Math.min(25, recentFinished * 0.5) - avgVolatility * 0.4), 35, 98);

    this.world.majorDirector.seasonProgressPct = progressPct;
    this.world.majorDirector.stabilityScore = stability;

    if (
      !this.world.majorDirector.regionalCupsScheduledAt ||
      !this.world.majorDirector.rmrScheduledAt ||
      !this.world.majorDirector.scheduledAt
    ) {
      const dates = computeSeasonMajorDates(this.world.seasonStartedAt, this.world.seasonEndsAt, now);
      this.world.majorDirector.regionalCupsScheduledAt =
        this.world.majorDirector.regionalCupsScheduledAt ?? dates.regionalCupsScheduledAt;
      this.world.majorDirector.rmrScheduledAt =
        this.world.majorDirector.rmrScheduledAt ?? dates.rmrScheduledAt;
      this.world.majorDirector.scheduledAt =
        this.world.majorDirector.scheduledAt ?? dates.majorScheduledAt;
    }

    // Keep next daily Regional Cups timestamp synced (always 22:15 BRT on non-RMR / non-Major days)
    this.world.majorDirector.regionalCupsScheduledAt = getNextRegionalCupsTimestamp(
      now,
      this.world.majorDirector.rmrScheduledAt,
      this.world.majorDirector.scheduledAt
    );

    // 3b. Fixed-Schedule RMR Play-In (Day 5 at 20:00 BRT) -> Major Championship (Day 6 at 20:00 BRT)
    if (this.world.majorDirector.status === 'evaluating') {
      const rmrAt = this.world.majorDirector.rmrScheduledAt!;
      if (now >= rmrAt - 3 * 60 * 1000) {
        this.spawnRmrPlayInSwiss(Math.max(now + 60 * 1000, rmrAt), false, now);
        this.dirty = true;
      }
    } else if (
      this.world.majorDirector.status === 'scheduled' &&
      this.world.majorDirector.tournamentId
    ) {
      const majorTour = this.world.tournaments[this.world.majorDirector.tournamentId];
      if (majorTour && majorTour.status === 'live') {
        this.world.majorDirector.status = 'live';
        this.dirty = true;
      }
    }
  }

  private runClubMarketAndAcademyUpgrade(
    buyer: Team,
    freeAgents: Player[],
    now: number
  ): string | null {
    if (this.getRosterLockStatus(buyer.id, now).locked) return null;
    const buyerPlayers = Object.values(this.world.players).filter((p) => p.teamId === buyer.id && !p.isStandIn);
    const spendable = Math.max(0, buyer.cash - 15_000);
    const coreRoles: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

    // Determine best OVR per role to strongly reward upgrading starters under 85 OVR (especially to 85+!)
    const bestByRole: Record<string, number> = {};
    for (const r of coreRoles) {
      bestByRole[r] =
        buyerPlayers
          .filter((p) => p.role === r)
          .sort((a, b) => b.overall - a.overall)[0]?.overall ?? 0;
    }

    const priorityWeakRole =
      buyer.lastTournamentReview &&
      (buyer.lastTournamentReview.grade === 'Crítico' || buyer.lastTournamentReview.grade === 'Abaixo')
        ? buyer.lastTournamentReview.weakestRole
        : null;

    // A. Free Agents + Transfer-Listed Players (works equally for <10 AND 10/10 squads, NO % spending cap, NO division barrier!)
    if (spendable >= 20_000) {
      const listedPlayers = Object.values(this.world.players).filter(
        (p) =>
          p.listedForTransfer &&
          p.teamId !== null &&
          p.teamId !== buyer.id &&
          !p.loanedFromTeamId &&
          !p.isStandIn &&
          !this.isPlayerShieldedFromPoaching(p) &&
          !this.getRosterLockStatus(p.teamId, now).locked
      );
      const marketPool = [...freeAgents, ...listedPlayers];
      const target = marketPool
        .filter((p) => {
          if (p.teamId === buyer.id || p.isAcademy || p.isStandIn || p.loanedFromTeamId) return false;
          const price = p.teamId ? p.askingPrice : p.marketValue;
          if (price > spendable) return false;
          if (p.teamId) {
            const sellerCount = Object.values(this.world.players).filter((x) => x.teamId === p.teamId).length;
            if (sellerCount <= 5) return false;
          }
          return this.doesTeamNeedPlayerRole(buyer.id, p, 2);
        })
        .sort((a, b) => {
          const gainA = a.overall - (bestByRole[a.role] ?? 0);
          const gainB = b.overall - (bestByRole[b.role] ?? 0);
          const under85BoostA = (bestByRole[a.role] ?? 0) < 85 ? (a.overall >= 85 ? 14 : 8) : 0;
          const under85BoostB = (bestByRole[b.role] ?? 0) < 85 ? (b.overall >= 85 ? 14 : 8) : 0;
          const scoreA =
            a.overall +
            gainA * 2 +
            under85BoostA +
            Number(Boolean(a.isWonderkid)) * 4 +
            (priorityWeakRole === a.role ? 6 : 0);
          const scoreB =
            b.overall +
            gainB * 2 +
            under85BoostB +
            Number(Boolean(b.isWonderkid)) * 4 +
            (priorityWeakRole === b.role ? 6 : 0);
          return scoreB - scoreA;
        })[0];

      if (target) {
        const price = target.teamId ? target.askingPrice : target.marketValue;
        const prevTeam = target.teamId ? this.world.teams[target.teamId] : null;
        buyer.cash -= price;
        if (prevTeam) {
          const settlement = this.settleTransferWithSellOnAndAgency(buyer, prevTeam, target, price, false, now);
          if (prevTeam.isHuman) {
            const extraNote =
              settlement.agencyBonus > 0 ? ` (+$${settlement.agencyBonus.toLocaleString('pt-BR')} bônus de Agência)` : '';
            this.pushTeamNotification(
              prevTeam.id,
              {
                category: 'market',
                title: `Venda concluída: ${target.nickname} → [${buyer.tag}]`,
                body: `${buyer.name} comprou seu jogador listado por $${price.toLocaleString('pt-BR')}! Líquido recebido: $${settlement.sellerNet.toLocaleString('pt-BR')}${extraNote}.`,
                actionTab: 'market',
              },
              now
            );
          }
        }
        target.teamId = buyer.id;
        target.acquisitionSource = prevTeam ? 'transfer' : 'free_agent';
        target.protectedTeamId = buyer.id;
        target.contractSeasonsLeft = randInt(2, 4);
        target.buyoutClause = computeBuyoutClause(target);
        const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, target, now);
        if (prevTeam) {
          this.ensureClubRoleReplacement(prevTeam.id, target.role, now, 0);
        }
        const summary = `Contratou ${target.nickname} (${target.role} · ${target.overall} OVR · $${price.toLocaleString('pt-BR')})${releasedPlayer ? ` dispensando ${releasedPlayer.nickname}` : ''}`;
        if (buyer.isHuman) {
          this.recordOfflineAutopilotAction(buyer, summary, now, 'market', 'team');
        }
        if (price >= 100_000 || target.isWonderkid || target.overall >= 84) {
          this.pushNews(
            'MERCADO',
            `${buyer.name} fecha com ${target.isWonderkid ? 'a joia ' : ''}${target.nickname} (${target.role} · ${target.overall} OVR) por $${price.toLocaleString('pt-BR')}`,
            `O clube (#${buyer.vrsRank} VRS · Div. ${buyer.division}) reforçou a posição de ${target.role}${releasedPlayer ? ` e dispensou ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR)` : ''}.`,
            prevTeam ? [buyer.id, prevTeam.id] : [buyer.id],
            now
          );
        }
        this.dirty = true;
        return summary;
      }
    }

    // B. Club-to-Club Scouting & Inquiries (Sondagens) — ANY club with cash (including Div 3-5 & 10/10 squads upgrading <85 roles!)
    const missingBackupRole = coreRoles.find((r) => buyerPlayers.filter((p) => p.role === r).length < 2);
    const weakestUnder85Role = coreRoles
      .filter((r) => (bestByRole[r] ?? 0) < 85)
      .sort((a, b) => (bestByRole[a] ?? 0) - (bestByRole[b] ?? 0))[0];
    if (spendable >= 50_000 && Math.random() < 0.55) {
      if (this.tryAiClubInquiry(buyer, weakestUnder85Role ?? missingBackupRole ?? null, now, 0)) {
        return `Sondagem de mercado em ${weakestUnder85Role ?? missingBackupRole ?? 'posição prioritária'}`;
      }
    }

    // C. Direct Buyout Clause Activation — ANY club (Div 1-5 or offline human, no % cap!) with enough cash for an upgrade!
    if (spendable >= 180_000 && Math.random() < 0.28) {
      const buyoutTargets = Object.values(this.world.players)
        .filter((p) => {
          if (!p.teamId || p.teamId === buyer.id || p.loanedFromTeamId || p.isStandIn) return false;
          if (this.isPlayerShieldedFromPoaching(p)) return false;
          const owner = this.world.teams[p.teamId];
          if (!owner || owner.isHuman) return false;
          if (this.getRosterLockStatus(owner.id, now).locked) return false;
          const ownerRoster = Object.values(this.world.players).filter((x) => x.teamId === owner.id);
          if (ownerRoster.length <= 6) return false;
          if (!this.doesTeamNeedPlayerRole(buyer.id, p, 2)) return false;
          const fee = p.buyoutClause ?? computeBuyoutClause(p);
          return fee <= spendable;
        })
        .sort((a, b) => {
          const under85A = (bestByRole[a.role] ?? 0) < 85 ? 10 : 0;
          const under85B = (bestByRole[b.role] ?? 0) < 85 ? 10 : 0;
          return (b.overall + under85B) - (a.overall + under85A);
        });
      const gem = buyoutTargets[0];
      if (gem && gem.teamId) {
        const seller = this.world.teams[gem.teamId];
        const fee = gem.buyoutClause ?? computeBuyoutClause(gem);
        if (seller && buyer.cash >= fee + 15_000) {
          buyer.cash -= fee;
          this.settleTransferWithSellOnAndAgency(buyer, seller, gem, fee, true, now);
          const lostRole = gem.role;
          gem.teamId = buyer.id;
          gem.contractSeasonsLeft = 3;
          gem.buyoutClause = computeBuyoutClause(gem);
          const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, gem, now);
          this.ensureClubRoleReplacement(seller.id, lostRole, now, 0);
          const summary = `Pagou multa ($${fee.toLocaleString('pt-BR')}) por ${gem.nickname} (${gem.role} · ${gem.overall} OVR) da ${seller.tag}`;
          if (buyer.isHuman) {
            this.recordOfflineAutopilotAction(buyer, summary, now, 'market', 'team');
          }
          this.pushNews(
            'MERCADO',
            `BOMBA! ${buyer.name} (Div. ${buyer.division}) paga multa de $${(fee / 1_000_000).toFixed(2)}M por ${gem.nickname}!`,
            `[${buyer.tag}] ativou a cláusula rescisória junto à [${seller.tag}] e contratou o ${gem.role} (${gem.overall} OVR${gem.isWonderkid ? ' · JOIA DA BASE' : ''}).${releasedPlayer ? ` ${releasedPlayer.nickname} foi dispensado da posição.` : ''}`,
            [buyer.id, seller.id],
            now
          );
          this.dirty = true;
          return summary;
        }
      }
    }

    // D. Fill missing role backup (< 2 in role, if under 10 players)
    if (buyerPlayers.length < MAX_ROSTER_SIZE && missingBackupRole) {
      if (this.ensureClubRoleReplacement(buyer.id, missingBackupRole, now, 0)) {
        return `Repôs reserva de ${missingBackupRole}`;
      }
    }

    // E. Fallback to Academy Gem Promotion when market/clubs didn't yield an upgrade (especially when Academy Hub is 10/10!)
    const academyPromoted = this.tryPromoteAcademyGemForClub(buyer, now);
    if (academyPromoted) {
      return academyPromoted;
    }

    return null;
  }

  private runAutonomousMarketActivity(now: number) {
    const aiTeams = Object.values(this.world.teams).filter((t) => !t.isHuman);
    const transferClubs = this.getAutonomousTransferClubs(now);
    const upgradeClubs = this.getAutonomousUpgradeClubs(now);
    const freeAgents = Object.values(this.world.players).filter(
      (p) => p.teamId === null && !p.isAcademy
    );
    if (aiTeams.length === 0 && transferClubs.length === 0) return;

    const recentlyPromotedClubs = upgradeClubs.filter(
      (t) => t.promotedAt && now - t.promotedAt < 24 * 60 * 60 * 1000
    );
    const investorBackedClubs = upgradeClubs.filter((t) => Boolean(t.investorBacking));

    // 1. Equal-Footing Competitive Bidding Wars on Active Auctions (ALL divisions + offline human clubs + 10/10 upgrades!)
    const activeAuctions = (this.world.auctions ?? []).filter(
      (a) => a.status === 'active' && a.endsAt > now
    );
    if (activeAuctions.length > 0 && Math.random() < 0.88) {
      const rounds = Math.random() < 0.55 ? 2 : 1;
      for (let r = 0; r < rounds; r++) {
        const auc = pick(activeAuctions);
        const isSuperstar = auc.player.overall >= 88 || Boolean(auc.player.isWonderkid);
        const maxWillingCap = isSuperstar
          ? Math.max(3_500_000, Math.round(auc.player.marketValue * 2.05))
          : Math.max(850_000, Math.round(auc.player.marketValue * 1.75));
        if (auc.minNextBid > maxWillingCap) continue;

        // Every eligible club (Div 1–5 & offline humans, even at 10/10!) competes head-to-head with NO % cash cap!
        const eligibleBidders = transferClubs.filter((t) => {
          if (t.id === auc.highestBidderTeamId) return false;
          if (this.getRosterLockStatus(t.id, now).locked) return false;
          if (!this.doesTeamNeedPlayerRole(t.id, auc.player, 2)) return false;
          return t.cash >= auc.minNextBid + 15_000;
        });

        // Slight urgency weight for clubs whose starter in this role is < 85 OVR (regardless of division — Div 5 competes equally with Div 1!)
        const urgentNeedBidders = eligibleBidders.filter((t) => {
          const bestInRole = Object.values(this.world.players)
            .filter((p) => p.teamId === t.id && !p.isStandIn && p.role === auc.player.role)
            .sort((a, b) => b.overall - a.overall)[0];
          return !bestInRole || bestInRole.overall < 85;
        });
        const bidder =
          urgentNeedBidders.length > 0 && Math.random() < 0.65
            ? pick(urgentNeedBidders)
            : eligibleBidders.length > 0
            ? pick(eligibleBidders)
            : undefined;

        if (bidder) {
          const pctBump = isSuperstar ? 0.08 + Math.random() * 0.07 : 0.06 + Math.random() * 0.05;
          const increment = Math.max(5000, Math.round((auc.currentBid * pctBump) / 1000) * 1000);
          const bidAmount = auc.bidCount === 0 ? auc.minNextBid : Math.max(auc.minNextBid, auc.currentBid + increment);
          if (bidder.cash >= bidAmount + 15_000 && bidAmount <= maxWillingCap) {
            const prevBidderId = auc.highestBidderTeamId;
            auc.currentBid = bidAmount;
            auc.minNextBid = bidAmount + Math.max(5000, Math.round((bidAmount * 0.06) / 1000) * 1000);
            auc.highestBidderTeamId = bidder.id;
            auc.highestBidderTag = bidder.tag;
            auc.bidCount += 1;
            if (auc.endsAt - now < 50000) auc.endsAt += 30000;
            if (bidder.isHuman) {
              this.recordOfflineAutopilotAction(
                bidder,
                `Deu lance de $${bidAmount.toLocaleString('pt-BR')} no leilão por ${auc.player.nickname} (${auc.player.role} · ${auc.player.overall} OVR)`,
                now,
                'market',
                'market'
              );
            }
            if (prevBidderId && prevBidderId !== bidder.id && this.world.teams[prevBidderId]?.isHuman) {
              this.pushTeamNotification(
                prevBidderId,
                {
                  category: 'market',
                  title: `Seu lance em ${auc.player.nickname} foi superado!`,
                  body: `[${bidder.tag}] ${bidder.name} (Div. ${bidder.division}) cobriu sua oferta com $${bidAmount.toLocaleString('pt-BR')}. Próximo lance mínimo: $${auc.minNextBid.toLocaleString('pt-BR')}.`,
                  actionTab: 'market',
                },
                now
              );
            }
            if (bidAmount >= 1_500_000 && auc.bidCount % 4 === 0) {
              this.pushNews(
                'MERCADO',
                `DISPUTA MILIONÁRIA: ${bidder.tag} (Div. ${bidder.division}) sobe lance por ${auc.player.nickname} para $${(bidAmount / 1_000_000).toFixed(2)}M!`,
                `Leilão acirrado já soma ${auc.bidCount} lances pelo ${auc.player.role} (${auc.player.overall} OVR).`,
                [bidder.id],
                now
              );
            }
            this.dirty = true;
          }
        }
      }
    }

    // 1b. Millionaire Sponsors & Agents Investing in Smaller Clubs (Div 3-5)
    const activeBackedThisSeason = aiTeams.filter(
      (t) => t.investorBacking && t.investorBacking.seasonNumber === this.world.seasonNumber
    );
    if (activeBackedThisSeason.length < 7 && Math.random() < 0.16) {
      const underdogCandidates = aiTeams.filter(
        (t) => t.division >= 3 && !t.investorBacking
      );
      if (underdogCandidates.length > 0) {
        const chosen = pick(underdogCandidates);
        const inv = pick(INVESTOR_GROUPS);
        const investment = Math.round(randInt(1_600_000, 4_200_000) / 50_000) * 50_000;
        chosen.cash += investment;
        chosen.fanbase = Math.min(2_500_000, (chosen.fanbase ?? 2000) + randInt(1800, 4200));
        chosen.investorBacking = {
          investorName: inv.name,
          sector: inv.sector,
          amountInvested: investment,
          investedAt: now,
          seasonNumber: this.world.seasonNumber,
        };
        // Immediately invest part of the takeover into HQ infrastructure
        chosen.hq = chosen.hq ?? createDefaultHQ(chosen.division, false);
        for (const bKey of ['bootcamp', 'warRoom', 'mediaHouse'] as HQBuildingKey[]) {
          if (chosen.hq[bKey] < 3 && Math.random() < 0.7) {
            chosen.hq[bKey] += 1;
          }
        }
        this.pushNews(
          'MERCADO',
          `APORTE MILIONÁRIO! ${inv.name} injeta $${(investment / 1_000_000).toFixed(2)}M na ${chosen.name} [${chosen.tag}]`,
          `Agentes e patrocinadores apostam no projeto da Divisão ${chosen.division}: o clube já modernizou seu QG e entra com força total nos leilões e buyouts!`,
          [chosen.id],
          now
        );
        this.dirty = true;
      }
    }

    // 1c. AI Crisis Engine: Firing Coach & Roster Shakeups after consecutive bad tournaments / losing streaks
    const crisisTeams = aiTeams.filter((t) => {
      const form = t.recentForm ?? [];
      const recentLosses = form.slice(-6).filter((r) => r === 'L').length;
      return (t.poorTournamentsStreak ?? 0) >= 2 || (form.length >= 6 && recentLosses >= 5);
    });
    if (crisisTeams.length > 0 && Math.random() < 0.55) {
      const crisisClub = pick(crisisTeams);
      const oldCoach = crisisClub.coachName ?? pickCoachName();
      const newCoach = pickCoachName(oldCoach);
      crisisClub.coachName = newCoach;
      crisisClub.coachChangesCount = (crisisClub.coachChangesCount ?? 0) + 1;
      crisisClub.poorTournamentsStreak = 0;
      crisisClub.recentForm = (crisisClub.recentForm ?? []).slice(-2);
      crisisClub.tactics.style = pick([
        'Equilibrado',
        'Execute Rápido',
        'Default Controlado',
        'Retake Coordenado',
        'Double AWP',
      ]);
      crisisClub.tactics.preMatchStance = pick(PRE_MATCH_STANCES);
      crisisClub.tactics.ctFocus = pick(CT_FOCUSES);
      crisisClub.tactics.trFocus = pick(TR_FOCUSES);
      crisisClub.staff = crisisClub.staff ?? createDefaultStaff(crisisClub.division, false);
      if (crisisClub.staff.coachLevel < STAFF_LEVEL_COSTS.length) {
        const nextCoachCost = STAFF_LEVEL_COSTS[crisisClub.staff.coachLevel] ?? 120_000;
        if (crisisClub.cash >= nextCoachCost + 15_000) {
          crisisClub.cash -= nextCoachCost;
          crisisClub.staff.coachLevel += 1;
        }
      }
      const clubPlayers = Object.values(this.world.players).filter((p) => p.teamId === crisisClub.id);
      clubPlayers.forEach((p) => {
        p.morale = clamp(p.morale + 10, 45, 95);
      });

      // Roster shakeup: upgrade weakest starter with NO % spending cap!
      let shakeupDetail = '';
      if (!this.getRosterLockStatus(crisisClub.id, now).locked) {
        const starters = clubPlayers.filter((p) => p.isStarter).sort((a, b) => a.overall - b.overall);
        const weakest = starters[0];
        if (weakest) {
          const upgrade = [...freeAgents]
            .sort((a, b) => b.overall - a.overall)
            .find((fa) => fa.overall >= weakest.overall + 2 && fa.marketValue <= Math.max(0, crisisClub.cash - 15_000));
          if (upgrade) {
            crisisClub.cash -= upgrade.marketValue;
            upgrade.teamId = crisisClub.id;
            upgrade.acquisitionSource = 'free_agent';
            upgrade.protectedTeamId = crisisClub.id;
            upgrade.contractSeasonsLeft = 3;
            upgrade.buyoutClause = computeBuyoutClause(upgrade);
            this.integrateNewSigningIntoSquad(crisisClub.id, upgrade, now);
            shakeupDetail = ` A diretoria também reformulou a lineup contratando ${upgrade.nickname} (${upgrade.overall} OVR) para assumir a titularidade.`;
          } else if (!this.isPlayerShieldedFromPoaching(weakest)) {
            weakest.listedForTransfer = true;
            weakest.askingPrice = Math.round(weakest.marketValue * 0.92);
            shakeupDetail = ` ${weakest.nickname} foi colocado na lista de transferências após baixo rendimento.`;
          }
        }
      }

      this.pushNews(
        'TEMPORADA',
        `CRISE NA ${crisisClub.tag}: ${crisisClub.name} demite o técnico ${oldCoach} e contrata ${newCoach}!`,
        `Após sequência negativa nos campeonatos da Divisão ${crisisClub.division}, o clube mudou o comando técnico e a filosofia tática (${crisisClub.tactics.style}).${shakeupDetail}`,
        [crisisClub.id],
        now
      );
      this.dirty = true;
    }

    // 1d. Periodic Backstage Manager Dilemmas for Human Clubs (every ~3h if none active)
    for (const hTeam of Object.values(this.world.teams)) {
      if (!hTeam.isHuman) continue;
      if (hTeam.activeDilemma && now >= hTeam.activeDilemma.expiresAt) {
        hTeam.activeDilemma = null;
        this.dirty = true;
      }
      const lastDil = hTeam.lastDilemmaAt ?? 0;
      if (!hTeam.activeDilemma && now - lastDil >= 3 * 60 * 60 * 1000) {
        const dil = generateManagerDilemma(hTeam, now);
        hTeam.activeDilemma = dil;
        hTeam.lastDilemmaAt = now;
        this.pushTeamNotification(
          hTeam.id,
          {
            category: 'club',
            title: `Dilema de Bastidores: ${dil.title}`,
            body: `Uma decisão importante aguarda sua escolha na gestão do [${hTeam.tag}].`,
            actionTab: 'team',
          },
          now
        );
        realtimeHub.sendToTeam(hTeam.id, {
          type: 'dilemma:new',
          dilemma: dil,
        });
        this.dirty = true;
      }
    }

    // 1e. Guaranteed Direct Cycle for Offline Human Clubs (exact same AI power & zero caps!)
    this.runOfflineHumanAutopilot(now, freeAgents);

    // 2. Continuous Simultaneous Tactics & HQ/Staff/Gear Upgrades for ALL divisions + offline human clubs!
    const wealthyUpgradePool = upgradeClubs.filter((t) => t.cash >= 60_000);
    const lowerDivWealthyPool = upgradeClubs.filter((t) => t.division >= 3 && t.cash >= 60_000);
    const upgradeActors: Team[] = [];
    for (let u = 0; u < 4; u++) {
      const candidate =
        u === 0 && lowerDivWealthyPool.length > 0
          ? pick(lowerDivWealthyPool)
          : u === 1 && wealthyUpgradePool.length > 0
          ? pick(wealthyUpgradePool)
          : investorBackedClubs.length > 0 && Math.random() < 0.3
          ? pick(investorBackedClubs)
          : recentlyPromotedClubs.length > 0 && Math.random() < 0.3
          ? pick(recentlyPromotedClubs)
          : upgradeClubs.length > 0
          ? pick(upgradeClubs)
          : undefined;
      if (candidate && !upgradeActors.some((x) => x.id === candidate.id)) {
        upgradeActors.push(candidate);
      }
    }

    for (const actor of upgradeActors) {
      const actorActions: string[] = [];
      // Keep every autonomous roster properly rotated with highest OVR & balanced roles all day
      if (!actor.isHuman || this.getEffectiveAutopilotSettings(actor).autoLineupAndTactics) {
        this.autoRotateTeamSquad(actor.id, now);
        if (Math.random() < 0.5) {
          actor.tactics.preMatchStance = pick(PRE_MATCH_STANCES);
          actor.tactics.ctFocus = pick(CT_FOCUSES);
          actor.tactics.trFocus = pick(TR_FOCUSES);
          const bestMaps = [...OFFICIAL_MAPS].sort(
            (a, b) => (actor.mapMastery[b] ?? 65) - (actor.mapMastery[a] ?? 65)
          );
          actor.tactics.vetoPickPriority = bestMaps[0];
          actor.tactics.vetoBanPriority = bestMaps[bestMaps.length - 1];
          this.dirty = true;
        }
      }

      // Proactive HQ Building Upgrades (push all the way to Nv. 10 with minimal $15k buffer!)
      const hqBudgetSteps = actor.cash >= 500_000 ? 2 : 1;
      if (Math.random() < 0.85) {
        const upgradedHq = this.upgradeTeamHqTowardsMax(actor, 15_000, hqBudgetSteps);
        if (upgradedHq.length > 0) {
          actorActions.push(...upgradedHq);
          this.dirty = true;
        }
      }

      // Proactive Staff Upgrade (up to Nv. 10!)
      if (Math.random() < 0.65) {
        actor.staff = actor.staff ?? createDefaultStaff(actor.division, actor.isHuman);
        const maxStaffLvl = STAFF_LEVEL_COSTS.length;
        const roles: (keyof TeamStaff)[] = ['coachLevel', 'analystLevel', 'psychologistLevel'];
        const roleKey = roles
          .filter((rk) => (actor.staff?.[rk] ?? 0) < maxStaffLvl)
          .sort((a, b) => (actor.staff?.[a] ?? 0) - (actor.staff?.[b] ?? 0))[0];
        if (roleKey && actor.staff[roleKey] < maxStaffLvl) {
          const cost = STAFF_LEVEL_COSTS[actor.staff[roleKey]] ?? STAFF_LEVEL_COSTS[maxStaffLvl - 1];
          if (actor.cash >= cost + 15_000) {
            actor.cash -= cost;
            actor.staff[roleKey] += 1;
            actorActions.push(`Staff ${roleKey} Nv.${actor.staff[roleKey]}`);
            this.dirty = true;
          }
        }
      }

      // Proactive Starter & Rotation Peripheral Upgrades (simultaneous with everything else!)
      if (Math.random() < 0.82) {
        const gearSteps = actor.cash >= 350_000 ? 2 : 1;
        const upgradedGear = this.upgradeTeamPeripheralsSmart(actor, 15_000, gearSteps);
        if (upgradedGear.length > 0) {
          actorActions.push(...upgradedGear);
          this.dirty = true;
        }
      }

      if (actor.isHuman && actorActions.length > 0) {
        this.recordOfflineAutopilotAction(actor, actorActions.join(' · '), now, 'club', 'hq');
      }
    }

    // 3. Equal-Footing Multi-Club Market & Academy Cycle (Div 1–5 + Struggling Clubs + Offline Human Clubs — NO crisis wait, NO 10/10 block!)
    const lowerDivCashBuyers = transferClubs.filter((t) => t.division >= 3 && t.cash >= 40_000);
    const upperDivCashBuyers = transferClubs.filter((t) => t.division <= 2 && t.cash >= 40_000);
    const marketBuyers: Team[] = [];

    // Guarantee at least 1 lower-division (Div 3-5) club with cash AND 1 upper-division club AND 1 any-division club each tick!
    const pickSlots = [
      lowerDivCashBuyers.length > 0 ? pick(lowerDivCashBuyers) : undefined,
      upperDivCashBuyers.length > 0 ? pick(upperDivCashBuyers) : undefined,
      transferClubs.length > 0 ? pick(transferClubs) : undefined,
    ];
    for (const b of pickSlots) {
      if (b && !marketBuyers.some((x) => x.id === b.id)) {
        marketBuyers.push(b);
      }
    }

    for (const buyer of marketBuyers) {
      const actionDone = this.runClubMarketAndAcademyUpgrade(buyer, freeAgents, now);
      // Even when a club buys (or doesn't buy) a player, if it still has cash it can ALSO evolve gear/HQ right away!
      if (!actionDone && buyer.cash >= 45_000 && (!buyer.isHuman || this.getEffectiveAutopilotSettings(buyer).autoUpgradesAndSponsors)) {
        const gearUp = this.upgradeTeamPeripheralsSmart(buyer, 15_000, 1);
        const hqUp = this.upgradeTeamHqTowardsMax(buyer, 15_000, 1);
        if (gearUp.length > 0 || hqUp.length > 0) {
          if (buyer.isHuman) {
            this.recordOfflineAutopilotAction(buyer, [...hqUp, ...gearUp].join(' · '), now, 'club', 'hq');
          }
          this.dirty = true;
        }
      }

      // Div 1-2 clubs keep bench prospects available on the Loan Market for Div 3-5 clubs
      const buyerPlayers = Object.values(this.world.players).filter((p) => p.teamId === buyer.id && !p.isStandIn);
      if (!buyer.isHuman && buyer.division <= 2 && buyerPlayers.length >= 7) {
        const loanableBench = buyerPlayers
          .filter((p) => !p.isStarter && !p.loanAvailable && !p.loanedFromTeamId && p.overall >= 70)
          .sort((a, b) => a.age - b.age || b.overall - a.overall)[0];
        if (loanableBench && Math.random() < 0.3) {
          loanableBench.loanAvailable = true;
          this.dirty = true;
        }
      }

      // Keep bench transfer list healthy without needlessly shrinking AI squads
      if (!buyer.isHuman) {
        const bench = buyerPlayers.filter(
          (p) => !p.isStarter && !p.listedForTransfer && !p.loanedFromTeamId && !this.isPlayerShieldedFromPoaching(p)
        );
        if (bench.length >= 3 && Math.random() < 0.3) {
          const p = pick(bench);
          p.listedForTransfer = true;
          p.askingPrice = Math.round((p.marketValue * 1.1) / 1000) * 1000;
          this.dirty = true;
        }
      }
    }

    // 3d. Fan Store (Nv.10), Coaches Market, Pre-Contracts (ALL autonomous clubs) + AI Career Switching + Human Job Offers
    this.runCareerCoachPreContractAndStoreTick(now, {
      aiOnlyTeams: aiTeams,
      upgradeClubs,
      transferClubs,
    });

    // 3e. V10 Living World: Autonomous Companies, Club Arenas (up to 205k+ seats), Offices (Nv.10) & City Crises (ALL autonomous clubs!)
    this.runV10EcosystemTick(now, upgradeClubs);

    // 4. Live Multi-Sponsor Signing & Global International Office Expansion (ALL divisions + offline human clubs!)
    if (this.world.cities && upgradeClubs.length > 0 && Math.random() < 0.52) {
      const candidateClub = pick(upgradeClubs);
      candidateClub.sponsors = candidateClub.sponsors ?? {};
      const cityState = this.getCityStateOrDefault(candidateClub.hqCityId);
      const offers = buildDynamicSponsorOffersForTeam(
        candidateClub,
        cityState,
        this.countClubsInCity(cityState.cityId)
      );
      const emptySlots = (['main', 'peripherals', 'agency', 'local'] as SponsorSlot[]).filter(
        (sl) => !candidateClub.sponsors?.[sl]
      );
      if (emptySlots.length > 0) {
        const slot = pick(emptySlots);
        const slotOffers = offers.filter((o) => o.slot === slot);
        const chosen = candidateClub.isHuman
          ? slotOffers.find((o) => !o.isBet) ?? slotOffers[0]
          : slotOffers.length > 0
          ? pick(slotOffers)
          : undefined;
        if (chosen) {
          candidateClub.sponsors[slot] = {
            ...chosen,
            currentValue:
              chosen.objectiveType === 'wins'
                ? candidateClub.weeklyWins
                : chosen.objectiveType === 'top_vrs'
                ? candidateClub.vrsRank
                : candidateClub.weeklyMatchesPlayed,
            completed: false,
            signedAt: now,
          };
          const netBonus = candidateClub.isHuman
            ? this.applyEquityCut(candidateClub, chosen.signingBonus)
            : chosen.signingBonus;
          candidateClub.cash += netBonus;
          if (slot === 'main') {
            candidateClub.activeSponsor = candidateClub.sponsors.main ?? null;
            if (candidateClub.jersey) candidateClub.jersey.sponsorText = chosen.name.slice(0, 14).toUpperCase();
          }
          if (candidateClub.isHuman) {
            this.recordOfflineAutopilotAction(
              candidateClub,
              `Assinou patrocínio ${chosen.name} (+$${netBonus.toLocaleString('pt-BR')})`,
              now,
              'club',
              'team'
            );
          }
          this.dirty = true;
        }
      }
    }

    // ANY club (Div 1–5 or offline human!) with cash can open International Offices (up to MAX_INTERNATIONAL_OFFICES)!
    if (this.world.cities && upgradeClubs.length > 0 && Math.random() < 0.2) {
      const expandingCandidates = upgradeClubs.filter(
        (t) =>
          (t.offices?.length ?? 0) < MAX_INTERNATIONAL_OFFICES &&
          t.cash >= 160_000
      );
      if (expandingCandidates.length > 0) {
        const expClub = pick(expandingCandidates);
        const ownedCityIds = new Set<string>([
          ...(expClub.hqCityId ? [expClub.hqCityId] : []),
          ...(expClub.offices ?? []).map((o) => o.cityId),
        ]);
        const targetCity = pick(
          GLOBAL_CITIES.filter((c) => !ownedCityIds.has(c.id))
        );
        if (targetCity && this.world.cities[targetCity.id]) {
          const officeCost = getOfficeOpeningCost(targetCity, expClub.offices?.length ?? 0);
          const usePresident =
            expClub.cash < officeCost + 25_000 &&
            (expClub.president?.personalWealth ?? 0) >= officeCost &&
            ((expClub.president?.seasonalCap ?? 0) - (expClub.president?.injectedThisSeason ?? 0)) >= officeCost;
          try {
            const funding: ExpansionFundingSource = usePresident ? 'president' : 'cash';
            if (funding === 'cash' && expClub.cash < officeCost + 25_000) {
              // Skip if too tight on cash
            } else {
              const fundingNote = this.applyExpansionFunding(
                expClub,
                officeCost,
                funding,
                `Filial ${targetCity.name}`,
                now
              );
              expClub.offices = expClub.offices ?? [];
              expClub.offices.push({
                cityId: targetCity.id,
                countryCode: targetCity.countryCode,
                level: 1,
                openedAt: now,
                fundedBy: funding,
                weeklyUpkeep: getOfficeWeeklyUpkeep(targetCity),
              });
              this.world.cities[targetCity.id].hypeIndex = clamp(this.world.cities[targetCity.id].hypeIndex + 3, 30, 100);
              if (expClub.isHuman) {
                this.recordOfflineAutopilotAction(
                  expClub,
                  `Abriu escritório internacional em ${targetCity.name} ($${officeCost.toLocaleString('pt-BR')})`,
                  now,
                  'club',
                  'cities'
                );
              }
              this.pushNews(
                'MERCADO',
                `EXPANSÃO GLOBAL: ${expClub.name} (Div. ${expClub.division}) abre escritório internacional em ${targetCity.name}!`,
                `Financiado via ${fundingNote}, a nova base libera olheiros em ${targetCity.countryCode}, Watch Parties internacionais e reduz fadiga em viagens.`,
                [expClub.id],
                now
              );
              this.dirty = true;
            }
          } catch {
            // Skip silently if club cannot afford funding
          }
        }
      }
    }
  }

  private runOfflineHumanAutopilot(now: number, freeAgents: Player[]) {
    const humanTeams = Object.values(this.world.teams).filter((t) => t.isHuman);
    for (const team of humanTeams) {
      if (!this.isHumanTeamOffline(team, now)) continue;
      const ap = this.getEffectiveAutopilotSettings(team);
      team.offlineAutopilot = { ...ap };
      if (ap.lastRunAt && now - ap.lastRunAt < 2 * 60 * 1000) continue;

      const actions: string[] = [];

      // 1. Lineup Rotation & Tactical Alignment
      if (ap.autoLineupAndTactics) {
        const rot = this.autoRotateTeamSquad(team.id, now);
        if (rot.swappedCount > 0) {
          actions.push(`Rotação (${rot.swappedNames.join(', ')})`);
        }
        const bestMaps = [...OFFICIAL_MAPS].sort(
          (a, b) => (team.mapMastery[b] ?? 65) - (team.mapMastery[a] ?? 65)
        );
        if (team.tactics.vetoPickPriority !== bestMaps[0] || team.tactics.vetoBanPriority !== bestMaps[bestMaps.length - 1]) {
          team.tactics.vetoPickPriority = bestMaps[0];
          team.tactics.vetoBanPriority = bestMaps[bestMaps.length - 1];
        }
      }

      // 2. Full-Parity Market, Auctions, Club Inquiries, Buyouts & Academy Gems (works at 10/10, NO % cap!)
      if (ap.autoTransfers && !this.getRosterLockStatus(team.id, now).locked) {
        // Check live auctions first if team has cash and needs an upgrade
        const activeAuctions = (this.world.auctions ?? []).filter((a) => a.status === 'active' && a.endsAt > now);
        const bidTarget = activeAuctions.find(
          (a) =>
            a.highestBidderTeamId !== team.id &&
            team.cash >= a.minNextBid + 15_000 &&
            this.doesTeamNeedPlayerRole(team.id, a.player, 2)
        );
        if (bidTarget) {
          const bidAmount = bidTarget.minNextBid;
          bidTarget.currentBid = bidAmount;
          bidTarget.minNextBid = bidAmount + Math.max(5000, Math.round((bidAmount * 0.06) / 1000) * 1000);
          bidTarget.highestBidderTeamId = team.id;
          bidTarget.highestBidderTag = team.tag;
          bidTarget.bidCount += 1;
          if (bidTarget.endsAt - now < 50000) bidTarget.endsAt += 30000;
          actions.push(`Lance de $${bidAmount.toLocaleString('pt-BR')} em ${bidTarget.player.nickname} (${bidTarget.player.role} ${bidTarget.player.overall} OVR)`);
          this.dirty = true;
        } else {
          const marketResult = this.runClubMarketAndAcademyUpgrade(team, freeAgents, now);
          if (marketResult) {
            actions.push(marketResult);
          }
        }
      }

      // 3. Full-Parity Club Evolution: Sponsors, HQ (Nv.10), Staff (Nv.10), Peripherals, Fan Store (Nv.10), Arena (205k+ seats) & Offices (Nv.10)
      if (ap.autoUpgradesAndSponsors) {
        if (this.world.cities) {
          team.sponsors = team.sponsors ?? {};
          const emptySlots = (['main', 'peripherals', 'agency', 'local'] as SponsorSlot[]).filter(
            (sl) => !team.sponsors?.[sl]
          );
          if (emptySlots.length > 0) {
            const citySt = this.getCityStateOrDefault(team.hqCityId);
            const offers = buildDynamicSponsorOffersForTeam(team, citySt, this.countClubsInCity(citySt.cityId));
            const slot = emptySlots[0];
            const offer = offers.find((o) => o.slot === slot && !o.isBet) ?? offers.find((o) => o.slot === slot);
            if (offer) {
              team.sponsors[slot] = {
                ...offer,
                currentValue:
                  offer.objectiveType === 'wins'
                    ? team.weeklyWins
                    : offer.objectiveType === 'top_vrs'
                    ? team.vrsRank
                    : team.weeklyMatchesPlayed,
                completed: false,
                signedAt: now,
              };
              const netBonus = this.applyEquityCut(team, offer.signingBonus);
              team.cash += netBonus;
              if (slot === 'main') {
                team.activeSponsor = team.sponsors.main ?? null;
                if (team.jersey) team.jersey.sponsorText = offer.name.slice(0, 14).toUpperCase();
              }
              actions.push(`Patrocínio ${offer.name} (+$${netBonus.toLocaleString('pt-BR')})`);
            }
          }
        }

        // HQ Buildings (Nv. 10)
        const hqSteps = team.cash >= 500_000 ? 2 : 1;
        const upgradedHq = this.upgradeTeamHqTowardsMax(team, 15_000, hqSteps);
        if (upgradedHq.length > 0) {
          actions.push(upgradedHq.join(', '));
        }

        // Staff (Nv. 10)
        team.staff = team.staff ?? createDefaultStaff(team.division, true);
        const maxStaffLvl = STAFF_LEVEL_COSTS.length;
        const staffRoles: (keyof TeamStaff)[] = ['coachLevel', 'analystLevel', 'psychologistLevel'];
        const staffRole = staffRoles
          .filter((rk) => (team.staff?.[rk] ?? 0) < maxStaffLvl)
          .sort((a, b) => (team.staff?.[a] ?? 0) - (team.staff?.[b] ?? 0))
          .find((rk) => {
            const lvl = team.staff?.[rk] ?? 0;
            const cost = STAFF_LEVEL_COSTS[lvl] ?? STAFF_LEVEL_COSTS[maxStaffLvl - 1];
            return team.cash >= cost + 15_000;
          });
        if (staffRole) {
          const lvl = team.staff[staffRole] ?? 0;
          const cost = STAFF_LEVEL_COSTS[lvl] ?? STAFF_LEVEL_COSTS[maxStaffLvl - 1];
          team.cash -= cost;
          team.staff[staffRole] = lvl + 1;
          actions.push(`Staff (${staffRole}) Nv.${lvl + 1}`);
        }

        // Fan Store (Nv. 10)
        team.fanStore = team.fanStore ?? createDefaultFanStore(team, now);
        const nextProd = FAN_STORE_CATALOG.filter((spec) => {
          const lvl = team.fanStore!.productLevels[spec.key] ?? 0;
          if (lvl >= spec.maxLevel) return false;
          return team.cash >= getFanStoreProductUpgradeCost(spec.key, lvl) + 15_000;
        }).sort((a, b) => (team.fanStore!.productLevels[a.key] ?? 0) - (team.fanStore!.productLevels[b.key] ?? 0))[0];
        if (nextProd) {
          const curLvl = team.fanStore.productLevels[nextProd.key] ?? 0;
          const cost = getFanStoreProductUpgradeCost(nextProd.key, curLvl);
          team.cash -= cost;
          team.fanStore.productLevels[nextProd.key] = curLvl + 1;
          actions.push(`Loja ${nextProd.name} Nv.${curLvl + 1}`);
        }

        // Pro Peripherals
        const gearSteps = team.cash >= 300_000 ? 2 : 1;
        const upgradedGear = this.upgradeTeamPeripheralsSmart(team, 15_000, gearSteps);
        if (upgradedGear.length > 0) {
          actions.push(`Periféricos: ${upgradedGear.join(', ')}`);
        }

        // Arena (Rent / Buy / Build / Upgrade towards 205k+ seats)
        this.ensureV10SystemsInitialized(now);
        if (!team.arena) {
          const freeListing = (this.world.arenaListings ?? []).find(
            (l) => !l.ownerTeamId && (l.cityId === team.hqCityId || true)
          );
          const scratchCost = getArenaBuildFromScratchCost(1);
          if (freeListing && team.cash >= freeListing.buyPrice + 25_000) {
            team.cash -= freeListing.buyPrice;
            freeListing.ownerTeamId = team.id;
            team.arena = createArenaFromListing(freeListing, 'owned', uid('arena'), now);
            actions.push(`Comprou Estádio ${freeListing.name} (${team.arena.capacity.toLocaleString('pt-BR')} lugares)`);
          } else if (team.cash >= scratchCost + 25_000) {
            team.cash -= scratchCost;
            team.arena = createOwnedArenaFromScratch({
              id: uid('arena'),
              name: `${team.name} Stadium`,
              cityId: team.hqCityId || 'sao_paulo',
              seatingLevel: 1,
              now,
            });
            actions.push(`Construiu ${team.arena.name}`);
          } else if (freeListing && team.cash >= freeListing.rentPerSeason + 25_000) {
            team.cash -= freeListing.rentPerSeason;
            if (!freeListing.renterTeamIds.includes(team.id)) freeListing.renterTeamIds.push(team.id);
            team.arena = createArenaFromListing(freeListing, 'rented', uid('arena'), now);
            actions.push(`Alugou ${freeListing.name}`);
          }
        } else if (team.arena.mode === 'owned') {
          const mods: ArenaModuleKey[] = ['seating', 'stage', 'vip', 'merchMall', 'acoustics'];
          const targetMod = mods
            .filter((k) => {
              const spec = ARENA_MODULES_CATALOG.find((s) => s.key === k)!;
              return this.getArenaModLevel(team.arena!, k) < spec.maxLevel;
            })
            .sort((a, b) => this.getArenaModLevel(team.arena!, a) - this.getArenaModLevel(team.arena!, b))[0];
          if (targetMod) {
            const curLv = this.getArenaModLevel(team.arena, targetMod);
            const cost = getArenaModuleUpgradeCost(targetMod, curLv);
            if (team.cash >= cost + 25_000) {
              team.cash -= cost;
              this.setArenaModLevel(team.arena, targetMod, curLv + 1);
              actions.push(`Evoluiu Estádio (${targetMod} Nv.${curLv + 1})`);
            }
          }
        }
      }

      team.offlineAutopilot.lastRunAt = now;
      if (actions.length > 0) {
        const summary = actions.join(' · ');
        team.offlineAutopilot.lastSummary = summary;
        this.pushTeamNotification(
          team.id,
          {
            category: 'club',
            title: `Piloto Automático IA atuou enquanto você esteve offline`,
            body: summary,
            actionTab: 'team',
          },
          now
        );
        this.dirty = true;
      }
    }
  }

  private upgradeTeamHqTowardsMax(team: Team, reserveCash: number, maxUpgrades = 1): string[] {
    team.hq = team.hq ?? createDefaultHQ(team.division, team.isHuman);
    const logs: string[] = [];
    for (let step = 0; step < maxUpgrades; step++) {
      const affordable = HQ_BUILDINGS_CATALOG.filter((spec) => {
        const lvl = team.hq?.[spec.key] ?? 0;
        if (lvl >= spec.maxLevel) return false;
        const cost = Math.round(spec.baseCost * Math.pow(spec.costMultiplier, lvl));
        return team.cash >= cost + reserveCash;
      }).sort((a, b) => {
        const la = team.hq?.[a.key] ?? 0;
        const lb = team.hq?.[b.key] ?? 0;
        if (la !== lb) return la - lb;
        const ca = Math.round(a.baseCost * Math.pow(a.costMultiplier, la));
        const cb = Math.round(b.baseCost * Math.pow(b.costMultiplier, lb));
        return ca - cb;
      });
      const spec = affordable[0];
      if (!spec) break;
      const lvl = team.hq[spec.key] ?? 0;
      const cost = Math.round(spec.baseCost * Math.pow(spec.costMultiplier, lvl));
      team.cash -= cost;
      team.hq[spec.key] = lvl + 1;
      logs.push(`Evoluiu ${spec.name} para Nv.${lvl + 1}${lvl + 1 >= spec.maxLevel ? ' (MÁX)' : ''}`);
    }
    return logs;
  }

  private upgradeTeamPeripheralsSmart(team: Team, reserveCash: number, maxUpgrades = 1): string[] {
    const squad = Object.values(this.world.players)
      .filter((p) => p.teamId === team.id && !p.isStandIn)
      .sort((a, b) => {
        const weakRole = team.lastTournamentReview?.weakestRole;
        const aWeak = weakRole && a.role === weakRole ? 1 : 0;
        const bWeak = weakRole && b.role === weakRole ? 1 : 0;
        return Number(b.isStarter) - Number(a.isStarter) || bWeak - aWeak || b.overall - a.overall;
      });
    const directSpecs = PERIPHERAL_CATALOG.filter((s) => s.tier >= 2 && !s.crateOnly).sort(
      (a, b) => b.tier - a.tier
    );
    const logs: string[] = [];

    for (let step = 0; step < maxUpgrades; step++) {
      let bought = false;
      for (const pl of squad) {
        pl.gear = pl.gear ?? createDefaultGear(pl.overall);
        const slots: { slot: 'mouse' | 'keyboard' | 'headset' | 'monitor'; key: keyof PlayerGear }[] = [
          { slot: 'mouse', key: 'mouseId' },
          { slot: 'monitor', key: 'monitorId' },
          { slot: 'keyboard', key: 'keyboardId' },
          { slot: 'headset', key: 'headsetId' },
        ];
        // Pick the lowest-tier gear slot on this player first
        slots.sort((s1, s2) => {
          const t1 = PERIPHERAL_CATALOG.find((x) => x.id === pl.gear![s1.key])?.tier ?? 0;
          const t2 = PERIPHERAL_CATALOG.find((x) => x.id === pl.gear![s2.key])?.tier ?? 0;
          return t1 - t2;
        });

        for (const s of slots) {
          const curTier = PERIPHERAL_CATALOG.find((x) => x.id === pl.gear![s.key])?.tier ?? 0;
          const bestAffordable = directSpecs.find(
            (spec) => spec.slot === s.slot && spec.tier > curTier && team.cash >= spec.price + reserveCash
          );
          if (bestAffordable) {
            team.cash -= bestAffordable.price;
            pl.gear[s.key] = bestAffordable.id;
            logs.push(`Comprou ${bestAffordable.name} p/ ${pl.nickname}`);
            bought = true;
            break;
          }
        }
        if (bought) break;
      }
      if (!bought) break;
    }
    return logs;
  }

  private rolloverWeeklySeason(now: number) {
    const prevSeason = this.world.seasonNumber;
    const promotions: HallOfFameEntry['promotions'] = [];
    const relegations: HallOfFameEntry['relegations'] = [];

    // Sort each division & compute top-3 awards + top-2 / bottom-2 promotion/relegation
    const byDiv: Record<number, Team[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    for (let d = 1; d <= 5; d++) {
      byDiv[d] = Object.values(this.world.teams)
        .filter((t) => t.division === d)
        .sort(
          (a, b) =>
            b.divisionPoints - a.divisionPoints ||
            b.divisionRoundsWon - b.divisionRoundsLost - (a.divisionRoundsWon - a.divisionRoundsLost) ||
            b.vrsPoints - a.vrsPoints
        );
      // Top 3 bonuses
      const divBonusVrs = [90, 55, 35];
      const divBonusCash = [160000, 90000, 50000];
      byDiv[d].slice(0, 3).forEach((t, idx) => {
        t.vrsPoints += Math.round(divBonusVrs[idx] / d);
        t.cash += Math.round(divBonusCash[idx] / d);
      });
    }

    const relegatedTeamIds = new Set<string>();
    const promotedTeamIds = new Set<string>();
    for (let d = 1; d <= 4; d++) {
      const relegating = byDiv[d].slice(-2);
      const promoting = byDiv[d + 1].slice(0, 2);
      relegating.forEach((t) => {
        t.division = d + 1;
        relegatedTeamIds.add(t.id);
        relegations.push({ teamName: t.name, fromDiv: d, toDiv: d + 1 });
        const cSt = t.hqCityId && this.world.cities ? this.world.cities[t.hqCityId] : undefined;
        if (cSt) {
          cSt.hypeIndex = clamp(cSt.hypeIndex - 7, 30, 100);
          cSt.economyIndex = clamp(cSt.economyIndex - 2, 45, 100);
        }
      });
      promoting.forEach((t) => {
        t.division = d;
        promotedTeamIds.add(t.id);
        promotions.push({ teamName: t.name, fromDiv: d + 1, toDiv: d });
        const cSt = t.hqCityId && this.world.cities ? this.world.cities[t.hqCityId] : undefined;
        if (cSt) {
          cSt.hypeIndex = clamp(cSt.hypeIndex + 8, 30, 100);
          cSt.economyIndex = clamp(cSt.economyIndex + 3, 45, 100);
          cSt.titlesWonHere = (cSt.titlesWonHere ?? 0) + 1;
        }
      });
    }

    // Record exact final division placements (1º..16º) for all 5 divisions before season reset
    for (let d = 1; d <= 5; d++) {
      const divList = byDiv[d];
      const divTour = Object.values(this.world.tournaments).find(
        (tr) => tr.tier === 'Divisão' && tr.divisionFilter === d && tr.status !== 'finished'
      );
      const divTourId = divTour?.id ?? `season_${prevSeason}_div_${d}`;
      const divTourName = divTour?.name ?? `Liga Global — Divisão ${d} (Temp. ${prevSeason})`;
      const basePrize = Math.max(12000, (6 - d) * 18000);
      divList.forEach((team, idx) => {
        const place = idx + 1;
        const isChamp = place === 1;
        if (isChamp) {
          team.titlesWon += 1;
        }
        const prizeWon =
          place === 1 ? Math.round(basePrize * 0.5) : place === 2 ? Math.round(basePrize * 0.25) : place === 3 ? Math.round(basePrize * 0.15) : 0;
        this.appendTeamTournamentRecord(team, {
          tournamentId: divTourId,
          tournamentName: divTourName,
          tier: 'Divisão',
          seasonNumber: prevSeason,
          placement: place,
          placementLabel: isChamp ? `1º (Campeão Div. ${d})` : `${place}º lugar`,
          totalTeams: divList.length,
          isTitle: isChamp,
          prizeWon,
          finishedAt: now,
        });
      });
    }

    const div1Champ = byDiv[1][0];

    const majorTour = this.world.majorDirector.tournamentId
      ? this.world.tournaments[this.world.majorDirector.tournamentId]
      : null;
    const majorChamp = majorTour?.winnerId ? this.world.teams[majorTour.winnerId] : null;

    const bestPlayer = Object.values(this.world.players)
      .filter((p) => p.teamId)
      .sort((a, b) => {
        const ra = a.recentRatings.reduce((x, y) => x + y, 0) / Math.max(1, a.recentRatings.length);
        const rb = b.recentRatings.reduce((x, y) => x + y, 0) / Math.max(1, b.recentRatings.length);
        return rb - ra;
      })[0];

    this.world.hallOfFame.unshift({
      seasonNumber: prevSeason,
      endedAt: now,
      div1ChampionId: div1Champ?.id ?? '',
      div1ChampionName: div1Champ?.name ?? 'TBD',
      div1ChampionTag: div1Champ?.tag ?? 'TBD',
      majorChampionId: majorChamp?.id ?? null,
      majorChampionName: majorChamp?.name ?? null,
      majorChampionTag: majorChamp?.tag ?? null,
      mvpNickname: bestPlayer?.nickname ?? 'MVP',
      mvpTeamTag: bestPlayer?.teamId ? this.world.teams[bestPlayer.teamId]?.tag ?? 'CS' : 'FA',
      mvpRating: bestPlayer
        ? Number(
            (
              bestPlayer.recentRatings.reduce((x, y) => x + y, 0) /
              Math.max(1, bestPlayer.recentRatings.length)
            ).toFixed(2)
          )
        : 1.25,
      promotions,
      relegations,
    });

    // Generate Official Season Awards (Top 20 Players + Div 1-5 MVPs + Rookie + Best IGL/AWPer) before resetting!
    const awardsEntry = computeSeasonAwards(
      prevSeason,
      new Map(Object.entries(this.world.teams)),
      new Map(Object.entries(this.world.players)),
      now
    );
    this.world.seasonAwardsHistory = [awardsEntry, ...(this.world.seasonAwardsHistory ?? [])].slice(0, 12);
    // Prestige value boost (+12%) for Top 20 players of the season
    for (const topP of awardsEntry.top20) {
      const plObj = this.world.players[topP.playerId];
      if (plObj) {
        plObj.marketValue = Math.round((plObj.marketValue * 1.12) / 1000) * 1000;
      }
    }
    const top1 = awardsEntry.top20[0];
    if (top1) {
      this.pushNews(
        'TEMPORADA',
        `PRÊMIOS DA TEMPORADA ${prevSeason}: ${top1.nickname} [${top1.teamTag}] é eleito #1 do Mundo!`,
        `Top 20 oficial divulgado (+12% valor de mercado). Revelação: ${awardsEntry.rookieOfSeason?.nickname ?? '—'} · Melhor IGL: ${awardsEntry.bestIgl?.nickname ?? '—'} · Melhor AWPer: ${awardsEntry.bestAwper?.nickname ?? '—'}.`,
        top1.teamId ? [top1.teamId] : [],
        now
      );
    }

    // Return all loaned players to their parent clubs with gained XP/OVR intact!
    for (const pl of Object.values(this.world.players)) {
      if (pl.loanedFromTeamId) {
        const borrowerId = pl.teamId;
        const parentId = pl.loanedFromTeamId;
        const parentTeam = this.world.teams[parentId];
        const borrowerTeam = borrowerId ? this.world.teams[borrowerId] : undefined;
        pl.loanedFromTeamId = null;
        pl.loanFeePaid = undefined;
        pl.loanWageSharePct = undefined;
        pl.loanAvailable = false;
        if (parentTeam) {
          pl.teamId = parentTeam.id;
          pl.isStarter = false;
          this.autoRotateTeamSquad(parentTeam.id, now);
          if (parentTeam.isHuman) {
            this.pushTeamNotification(
              parentTeam.id,
              {
                category: 'market',
                title: `Retorno de empréstimo: ${pl.nickname} (${pl.overall} OVR)`,
                body: `${pl.nickname} retornou de [${borrowerTeam?.tag ?? '---'}] mais experiente para a nova temporada.`,
                actionTab: 'team',
              },
              now
            );
          }
        }
        if (borrowerTeam) {
          this.autoRotateTeamSquad(borrowerTeam.id, now);
          if (borrowerTeam.isHuman) {
            this.pushTeamNotification(
              borrowerTeam.id,
              {
                category: 'market',
                title: `Fim de empréstimo: ${pl.nickname}`,
                body: `${pl.nickname} retornou ao seu clube de origem [${parentTeam?.tag ?? '---'}] na virada da temporada.`,
                actionTab: 'market',
              },
              now
            );
          }
        }
      }
    }

    // Reset Regional King season counts for the new season
    if (this.world.grandSlam) {
      this.world.grandSlam.regionalKingSeasonCounts = {};
    }

    // Reset ALL seasonal points (Division + Ranking VRS) & settle weekly finances for the new season
    for (const t of Object.values(this.world.teams)) {
      t.divisionPoints = 0;
      t.divisionPlayed = 0;
      t.divisionWins = 0;
      t.divisionLosses = 0;
      t.divisionRegWins = 0;
      t.divisionOtWins = 0;
      t.divisionOtLosses = 0;
      t.divisionRoundsWon = 0;
      t.divisionRoundsLost = 0;
      t.weeklyMatchesPlayed = 0;
      t.weeklyWins = 0;
      t.vrsPoints = 0;
      t.vrsDelta = 0;
      t.vrsHistory = [0];

      const roster = Object.values(this.world.players).filter((p) => p.teamId === t.id);
      const citiesMap = this.world.cities ?? {};
      const allTeamsList = Object.values(this.world.teams);
      const fin = computeTeamFinancialSnapshot(t, roster, citiesMap, allTeamsList);

      // Collect Progressive Luxury Tax (Fair Play Financeiro) into Global Solidarity Fund
      if (fin.luxuryTax > 0) {
        const taxPaid = Math.min(Math.max(0, t.cash - 25_000), fin.luxuryTax);
        t.cash -= taxPaid;
        t.luxuryTaxPaidTotal = (t.luxuryTaxPaidTotal ?? 0) + taxPaid;
        this.world.solidarityFundPool = (this.world.solidarityFundPool ?? 0) + taxPaid;
        if (t.isHuman && taxPaid > 0) {
          this.pushTeamNotification(
            t.id,
            {
              category: 'club',
              title: `Imposto de Luxo (Fair Play): -$${taxPaid.toLocaleString('pt-BR')}`,
              body: `Sua folha salarial ($${fin.weeklyPayroll.toLocaleString('pt-BR')}) ultrapassou o teto de $${PAYROLL_LUXURY_THRESHOLD.toLocaleString('pt-BR')}. O valor foi revertido ao Fundo de Solidariedade das Divisões 3–5.`,
              actionTab: 'team',
            },
            now
          );
        }
      }

      // Deduct residual seasonal HQ/Arena upkeep + rent + ambassadors (Player & Coach salaries + 45% upkeep are deducted at the end of EVERY tournament!)
      const crisisInfo = getTeamCityCrisisUpkeepMultiplier(t, citiesMap);
      const citySensitiveUpkeep = Math.round((fin.hqUpkeep + fin.officesUpkeep) * crisisInfo.multiplier);
      const arenaUpkeep = t.arena ? Math.round(computeArenaWeeklyUpkeep(t.arena) * crisisInfo.multiplier) : 0;
      const arenaRentFee = t.arena && t.arena.mode === 'rented' ? t.arena.rentPerSeason ?? 0 : 0;
      const ambRetainers = (t.ambassadors ?? []).reduce((s, a) => s + a.weeklyRetainer, 0);
      const totalUpkeep = Math.round((citySensitiveUpkeep + arenaUpkeep) * 0.55) + arenaRentFee + ambRetainers;
      t.cash = Math.max(10_000, t.cash - totalUpkeep);

      // Arena Naming Rights seasonal payout & passive rent income from other clubs
      if (t.arena) {
        if ((t.arena.namingPayoutPerSeason ?? 0) > 0) {
          const arenaNrPay = this.applyEquityCut(t, t.arena.namingPayoutPerSeason ?? 0);
          t.cash += arenaNrPay;
        }
        if (t.arena.mode === 'owned' && t.arena.openForRental) {
          const rentalIncome = Math.round(t.arena.capacity * 0.42);
          const netRent = this.applyEquityCut(t, rentalIncome);
          t.cash += netRent;
          t.arena.totalRentalIncome = (t.arena.totalRentalIncome ?? 0) + netRent;
        }
      }

      if (Array.isArray(t.loans) && t.loans.length > 0) {
        const remainingLoans: ClubLoan[] = [];
        for (const loan of t.loans) {
          const pay = Math.min(loan.remainingBalance, loan.installmentPerSeason);
          t.cash = Math.max(5_000, t.cash - pay);
          loan.remainingBalance = Math.max(0, loan.remainingBalance - pay);
          if (loan.remainingBalance > 0) {
            remainingLoans.push(loan);
          }
        }
        t.loans = remainingLoans;
      }

      // Pay Naming Rights seasonal installment & advance duration
      if (t.namingRights) {
        const nrPay = this.applyEquityCut(t, t.namingRights.seasonalPayout);
        t.cash += nrPay;
        t.namingRights.seasonsLeft -= 1;
        if (t.namingRights.seasonsLeft <= 0) {
          t.namingRights = null;
        }
      }

      // Bet Relegation Exit Notice + Reset seasonal 4-slot sponsors
      if (relegatedTeamIds.has(t.id) && t.sponsors?.main?.isBet && t.isHuman) {
        this.pushTeamNotification(
          t.id,
          {
            category: 'club',
            title: `Cláusula de Rebaixamento acionada: ${t.sponsors.main.name}`,
            body: `A casa de apostas encerrou o patrocínio máster após o rebaixamento para a Divisão ${t.division}. Negocie novos parceiros na aba Finanças.`,
            actionTab: 'team',
          },
          now
        );
      }
      t.sponsors = {};
      t.activeSponsor = null;

      // Refresh President personal cap, gentle wealth recovery & pressure relief
      if (t.president) {
        t.president.injectedThisSeason = 0;
        t.president.personalWealth = Math.min(
          15_000_000,
          t.president.personalWealth + (promotedTeamIds.has(t.id) ? 140_000 : 45_000)
        );
        t.president.pressure = clamp(
          t.president.pressure + (relegatedTeamIds.has(t.id) ? 14 : promotedTeamIds.has(t.id) ? -12 : -5),
          0,
          100
        );
      }

      // Reset per-season Fan Store revenue counter
      if (t.fanStore) {
        t.fanStore.seasonRevenue = 0;
      }

      // Advance player contracts by 1 season (execute signed Pre-Contracts first!)
      for (const pl of roster) {
        const left = (pl.contractSeasonsLeft ?? 2) - 1;
        if (left <= 0) {
          if (pl.preContractTeamId && this.world.teams[pl.preContractTeamId] && pl.preContractTeamId !== t.id) {
            const destTeam = this.world.teams[pl.preContractTeamId];
            const prevRole = pl.role;
            pl.teamId = destTeam.id;
            pl.isStarter = false;
            pl.listedForTransfer = false;
            pl.loanAvailable = false;
            pl.loanedFromTeamId = null;
            pl.protectedTeamId = destTeam.id;
            pl.acquisitionSource = 'transfer';
            pl.contractSeasonsLeft = 3;
            if (pl.preContractSalary && pl.preContractSalary > 0) {
              pl.salary = pl.preContractSalary;
            }
            pl.buyoutClause = computeBuyoutClause(pl);
            pl.preContractTeamId = null;
            pl.preContractTeamTag = null;
            pl.preContractSignedAt = undefined;
            pl.preContractSalary = undefined;
            pl.preContractSigningBonus = undefined;
            this.integrateNewSigningIntoSquad(destTeam.id, pl, now);
            if (!t.isHuman) {
              this.ensureClubRoleReplacement(t.id, prevRole, now, 0);
            } else {
              this.pushTeamNotification(
                t.id,
                {
                  category: 'market',
                  title: `Pré-contrato concluído: ${pl.nickname} → [${destTeam.tag}]`,
                  body: `O contrato de ${pl.nickname} encerrou e o atleta se apresentou gratuitamente ao ${destTeam.name}.`,
                  actionTab: 'market',
                },
                now
              );
            }
            if (destTeam.isHuman) {
              this.pushTeamNotification(
                destTeam.id,
                {
                  category: 'market',
                  title: `Reforço chegou via Pré-Contrato: ${pl.nickname}!`,
                  body: `${pl.nickname} (${pl.role} · ${pl.overall} OVR) concluiu o contrato anterior e já integra seu elenco sem custo de transferência.`,
                  actionTab: 'team',
                },
                now
              );
            }
            this.pushNews(
              'MERCADO',
              `PRÉ-CONTRATO OFICIALIZADO: ${pl.nickname} (${pl.overall} OVR) deixa ${t.tag} e assume vaga na ${destTeam.tag}!`,
              `Na virada de temporada, o atleta cumpriu o pré-contrato assinado anteriormente e reforça ${destTeam.name} sem taxa de transferência.`,
              [destTeam.id, t.id],
              now
            );
            continue;
          }

          if (t.isHuman) {
            // Auto-extend by 1 season with 15% salary bump so human managers never lose a starter overnight, and notify them
            pl.contractSeasonsLeft = 1;
            pl.salary = Math.round(pl.salary * 1.15);
            if (!pl.customBuyoutLocked) {
              pl.buyoutClause = computeBuyoutClause(pl);
            }
            this.pushTeamNotification(
              t.id,
              {
                category: 'club',
                title: `Contrato de ${pl.nickname} renovado em emergência`,
                body: `O vínculo expirou na virada de temporada e foi estendido por 1 temporada (+15% salário). Renove na aba Meu Time para evitar pré-contratos rivais!`,
                actionTab: 'team',
              },
              now
            );
          } else if (pl.isStarter || roster.length <= 5) {
            pl.contractSeasonsLeft = randInt(2, 3);
            if (!pl.customBuyoutLocked) {
              pl.buyoutClause = computeBuyoutClause(pl);
            }
          } else {
            // AI releases expiring bench player to Free Agents
            pl.teamId = null;
            pl.isStarter = false;
            pl.listedForTransfer = false;
            pl.protectedTeamId = null;
            pl.contractSeasonsLeft = 2;
            if (!pl.customBuyoutLocked) {
              pl.buyoutClause = computeBuyoutClause(pl);
            }
          }
        } else {
          pl.contractSeasonsLeft = left;
          if (!pl.customBuyoutLocked) {
            pl.buyoutClause = computeBuyoutClause(pl);
          }
          if (t.isHuman && left === 1) {
            this.pushTeamNotification(
              t.id,
              {
                category: 'club',
                title: `Contrato próximo do fim: ${pl.nickname}`,
                body: `${pl.nickname} entra na última temporada de contrato e já pode assinar pré-contrato com rivais. Renove agora na aba Meu Time!`,
                actionTab: 'team',
              },
              now
            );
          }
        }
      }
    }

    // Advance coach contracts by 1 season
    for (const c of Object.values(this.world.coaches ?? {})) {
      if (!c.teamId) continue;
      c.contractSeasonsLeft = Math.max(0, c.contractSeasonsLeft - 1);
      if (c.contractSeasonsLeft <= 0) {
        const club = this.world.teams[c.teamId];
        if (club && club.isHuman) {
          c.contractSeasonsLeft = 1;
        } else if (club && Math.random() < 0.72) {
          c.contractSeasonsLeft = randInt(1, 3);
        } else if (club) {
          c.teamId = null;
          c.contractSeasonsLeft = 2;
          club.coachId = null;
          club.coachRating = undefined;
          club.coachSpecialty = null;
        }
      }
    }

    // Redistribute Global Solidarity Fund equally to Division 3, 4 & 5 clubs (Anti-Snowball Parity!)
    const beneficiaryClubs = Object.values(this.world.teams).filter((t) => t.division >= 3);
    const totalSolidarityPool = Math.max(
      this.world.solidarityFundPool ?? 0,
      beneficiaryClubs.length * 25_000
    );
    if (beneficiaryClubs.length > 0 && totalSolidarityPool > 0) {
      const sharePerClub = Math.round(totalSolidarityPool / beneficiaryClubs.length);
      for (const club of beneficiaryClubs) {
        club.cash += sharePerClub;
        club.solidarityReceivedTotal = (club.solidarityReceivedTotal ?? 0) + sharePerClub;
        if (club.isHuman) {
          this.pushTeamNotification(
            club.id,
            {
              category: 'club',
              title: `Fundo de Solidariedade: +$${sharePerClub.toLocaleString('pt-BR')}`,
              body: `A liga redistribuiu o Imposto de Luxo dos gigantes para os clubes das Divisões 3–5. Use para revelar joias, contratar ou expandir!`,
              actionTab: 'team',
            },
            now
          );
        }
      }
      this.pushNews(
        'TEMPORADA',
        `Fundo de Solidariedade distribui $${totalSolidarityPool.toLocaleString('pt-BR')} para clubes das Divisões 3–5!`,
        `Cada clube da base da pirâmide recebeu +$${sharePerClub.toLocaleString('pt-BR')} financiados pelo Imposto de Luxo das folhas milionárias.`,
        [],
        now
      );
      this.world.solidarityFundPool = 0;
    }

    // Finish old division tournaments cleanly
    for (const tour of Object.values(this.world.tournaments)) {
      if (tour.tier === 'Divisão' && tour.status !== 'finished') {
        tour.status = 'finished';
        tour.finishedAt = now;
      }
    }

    this.world.seasonNumber = prevSeason + 1;
    this.world.seasonStartedAt = now;
    this.world.seasonEndsAt = computeAlignedSeasonEndsAt(now);
    const nextDates = computeSeasonMajorDates(this.world.seasonStartedAt, this.world.seasonEndsAt, now);
    this.world.majorDirector = {
      status: 'evaluating',
      regionalCupsScheduledAt: nextDates.regionalCupsScheduledAt,
      regionalCupsSpawnedSeason: null,
      rmrScheduledAt: nextDates.rmrScheduledAt,
      scheduledAt: nextDates.majorScheduledAt,
      tournamentId: null,
      rmrTournamentId: null,
      stabilityScore: 70,
      seasonProgressPct: 0,
      rationale: `Temporada ${this.world.seasonNumber}: Masters às 21:00 BRT e Copas Regionais às 22:15 BRT todo dia (exceto RMR/Major). RMR em ${getBrtParts(nextDates.rmrScheduledAt).label} e Major em ${getBrtParts(nextDates.majorScheduledAt).label}.`,
      invitedTeamIds: [],
    };

    this.recomputeVrsRanks();
    this.pushNews(
      'TEMPORADA',
      `Temporada ${prevSeason} encerrada! ${div1Champ?.name ?? 'Campeão'} conquista a Divisão 1`,
      `Promoções e rebaixamentos aplicados nas 5 divisões. A Temporada ${this.world.seasonNumber} começou com todos os pontos de Divisão e o Ranking Mundial VRS zerados (encerramento previsto às 01:00 BRT após as finais).`,
      div1Champ ? [div1Champ.id] : [],
      now
    );
    this.saveNow();
  }

  private hasBlockingNobleTournament(): boolean {
    return Object.values(this.world.tournaments).some(
      (t) =>
        t.status !== 'finished' &&
        (t.tier === 'Masters' ||
          t.tier === 'Regional' ||
          t.tier === 'RMR' ||
          t.tier === 'Major')
    );
  }

  // ===================== PUBLIC READ & ACTION APIS =====================

  private buildPublicSnapshotBase(now: number) {
    const allMatches = Object.values(this.world.matches);
    const slimMatch = (m: Match, keepLatestRoundLog: boolean): Match => ({
      ...m,
      roundLogs: keepLatestRoundLog ? m.roundLogs.slice(0, 1) : [],
      vetoLog: [],
      playerStats: {},
    });

    const liveMatches = allMatches
      .filter((m) => m.status === 'live')
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
      .map((m) => slimMatch(m, true));

    // Include bracket matches for active non-division cups + cups finished within the last 12h
    const recentCupCutoff = now - 12 * 60 * 60 * 1000;
    const cupMatchIds = new Set<string>();
    for (const tour of Object.values(this.world.tournaments)) {
      if (tour.tier === 'Divisão') continue;
      if (tour.status === 'finished' && (tour.finishedAt ?? tour.scheduledAt) < recentCupCutoff) {
        continue;
      }
      tour.brackets.forEach((br) => br.matchIds.forEach((id) => cupMatchIds.add(id)));
      tour.bracketSlots?.forEach((sl) => {
        if (sl.matchId) cupMatchIds.add(sl.matchId);
      });
    }

    const recentTop = allMatches
      .filter((m) => m.status === 'finished')
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
      .slice(0, 60);
    const recentTopIds = new Set(recentTop.map((r) => r.id));
    const recentExtraCup = allMatches.filter(
      (m) => m.status === 'finished' && cupMatchIds.has(m.id) && !recentTopIds.has(m.id)
    );
    const recentMatches = [...recentTop, ...recentExtraCup].map((m) => slimMatch(m, false));

    const upcomingTop = allMatches
      .filter((m) => m.status === 'scheduled')
      .sort((a, b) => a.scheduledAt - b.scheduledAt)
      .slice(0, 60);
    const upcomingTopIds = new Set(upcomingTop.map((u) => u.id));
    const upcomingExtraCup = allMatches.filter(
      (m) => m.status === 'scheduled' && cupMatchIds.has(m.id) && !upcomingTopIds.has(m.id)
    );
    const upcomingMatches = [...upcomingTop, ...upcomingExtraCup].map((m) => slimMatch(m, false));

    const allPlayers = Object.values(this.world.players);
    const freeAgents = allPlayers.filter((p) => p.teamId === null && !p.isAcademy).slice(0, 40);
    const transferListed = allPlayers
      .filter((p) => p.teamId !== null && p.listedForTransfer && !this.isPlayerShieldedFromPoaching(p))
      .slice(0, 40);
    const loanMarket = allPlayers
      .filter((p) => p.loanAvailable && p.teamId !== null && !p.loanedFromTeamId && !p.isStandIn)
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 36);

    const tournaments = Object.values(this.world.tournaments).sort(
      (a, b) => b.scheduledAt - a.scheduledAt
    );

    const auctions = [...(this.world.auctions ?? [])].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return a.endsAt - b.endsAt;
    });

    // Slim non-owner teams for /api/world (full Team details are always sent for myTeam and GET /api/teams/:id)
    const teamsSlim = Object.values(this.world.teams)
      .sort((a, b) => a.vrsRank - b.vrsRank)
      .map((t) => ({
        ...t,
        duos: [],
        gearInventory: [],
        sponsors: undefined,
        tournamentHistory: (t.tournamentHistory ?? []).slice(0, 1),
      }));

    return {
      serverTime: now,
      brtClockLabel: getBrtParts(now).label,
      seasonNumber: this.world.seasonNumber,
      seasonStartedAt: this.world.seasonStartedAt,
      seasonEndsAt: this.world.seasonEndsAt,
      roundDurationMs: this.getRoundDurationMs(),
      circuitCycleNumber: this.world.circuitCycleNumber ?? 1,
      nextCircuitCycleAt: this.world.nextCircuitCycleAt ?? null,
      divisionCycles: this.getPublicDivisionCycles(),
      nextRelegationAt: undefined,
      nextMastersAt: getNextMastersTimestamp(
        now,
        this.world.majorDirector.rmrScheduledAt,
        this.world.majorDirector.scheduledAt
      ),
      majorDirector: {
        ...this.world.majorDirector,
        regionalCupsScheduledAt: getNextRegionalCupsTimestamp(
          now,
          this.world.majorDirector.rmrScheduledAt,
          this.world.majorDirector.scheduledAt
        ),
      },
      teams: teamsSlim,
      freeAgents,
      transferListed,
      allPlayersCount: allPlayers.length,
      tournaments,
      liveMatches,
      recentMatches,
      upcomingMatches,
      auctions,
      news: this.world.news.slice(0, 24),
      hallOfFame: this.world.hallOfFame.slice(0, 10),
      onlineTeamIds: realtimeHub.getOnlineTeamIds(),
      cities: Object.values(this.world.cities ?? {}),
      solidarityFundPool: this.world.solidarityFundPool ?? 0,
      payrollLuxuryThreshold: PAYROLL_LUXURY_THRESHOLD,
      activeGlobalEvent: this.world.activeGlobalEvent ?? null,
      grandSlam: this.world.grandSlam,
      seasonAwardsHistory: (this.world.seasonAwardsHistory ?? []).slice(0, 6),
      loanMarket,
      activeWeaponMeta: this.world.activeWeaponMeta ?? null,
      coaches: Object.values(this.world.coaches ?? {})
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 120),
      preContractPool: allPlayers
        .filter(
          (p) =>
            p.teamId !== null &&
            !p.isStandIn &&
            !p.loanedFromTeamId &&
            (p.contractSeasonsLeft ?? 2) <= 1
        )
        .sort((a, b) => b.overall - a.overall)
        .slice(0, 56),
      salesRanking: buildSalesRankingRows(Object.values(this.world.teams)),
      managersTop: Object.values(this.world.managers ?? {})
        .sort((a, b) => b.reputation - a.reputation || b.level - a.level || b.titlesWon - a.titlesWon)
        .slice(0, 30),
      companies: Object.values(this.world.companies ?? {}).sort((a, b) => b.cash - a.cash),
      arenaListings: this.world.arenaListings ?? [],
      manualRosterLock: this.world.manualRosterLock ?? null,
    };
  }

  public getSnapshot(ownerUid: string | null, isAdmin = false) {
    const now = Date.now();
    const myTeam = ownerUid
      ? Object.values(this.world.teams).find((t) => t.ownerUid === ownerUid) ?? null
      : null;
    if (myTeam) {
      myTeam.lastSeenOnlineAt = now;
    }

    let base: ReturnType<CSWorldEngine['buildPublicSnapshotBase']>;
    if (this.publicSnapshotCache && now - this.publicSnapshotCache.ts < 2000) {
      base = this.publicSnapshotCache.data as ReturnType<CSWorldEngine['buildPublicSnapshotBase']>;
    } else {
      base = this.buildPublicSnapshotBase(now);
      this.publicSnapshotCache = { ts: now, data: base };
    }

    const teams = myTeam
      ? base.teams.map((t) => (t.id === myTeam.id ? myTeam : t))
      : base.teams;

    const myPlayers = myTeam
      ? Object.values(this.world.players).filter((p) => p.teamId === myTeam.id)
      : [];
    const lock = this.getRosterLockStatus(myTeam?.id ?? null, now);

    const activeVetoMatchIds = myTeam
      ? Object.values(this.world.matches)
          .filter(
            (m) =>
              m.status === 'scheduled' &&
              m.liveVeto?.status === 'active' &&
              (m.teamAId === myTeam.id || m.teamBId === myTeam.id)
          )
          .map((m) => m.id)
      : [];

    const myTransferOffers = myTeam
      ? (this.world.transferOffers ?? [])
          .map((o) =>
            (o.status === 'pending' || o.status === 'countered') && o.expiresAt <= now
              ? { ...o, status: 'expired' as const }
              : o
          )
          .filter((o) => o.fromTeamId === myTeam.id || o.toTeamId === myTeam.id)
          .slice(0, 24)
      : [];

    const myManagerCareer = myTeam?.managerId
      ? this.world.managers?.[myTeam.managerId] ?? null
      : null;
    const myJobOffers = myManagerCareer
      ? (this.world.managerJobOffers ?? [])
          .filter((o) => o.targetManagerId === myManagerCareer.id && o.status === 'pending' && o.expiresAt > now)
          .slice(0, 6)
      : [];

    return {
      ...base,
      serverTime: now,
      teams,
      rosterLockActive: lock.locked,
      rosterLockReason: lock.reason,
      myTeamId: myTeam?.id ?? null,
      myPlayers,
      unreadNotificationsCount: myTeam ? this.getUnreadNotificationsCount(myTeam.id) : 0,
      unreadMessagesCount: myTeam ? this.getUnreadMessagesCount(myTeam.id) : 0,
      claimableMissionsCount: myTeam ? this.getClaimableMissionsCount(myTeam.id, now) : 0,
      hasActiveDilemma: Boolean(myTeam?.activeDilemma && myTeam.activeDilemma.expiresAt > now),
      activeVetoMatchIds,
      myTransferOffers,
      myManagerCareer,
      myJobOffers,
      isAdmin,
      adminLogs: isAdmin ? (this.world.adminLogs ?? []).slice(0, 25) : undefined,
    };
  }

  public getMatchDetail(matchId: string) {
    return this.world.matches[matchId] ?? null;
  }

  public getHeadToHead(teamAId: string, teamBId: string): HeadToHeadRecord | null {
    if (!teamAId || !teamBId || teamAId === teamBId) return null;
    const { key } = canonicalH2HKey(teamAId, teamBId);
    return this.world.headToHead?.[key] ?? null;
  }

  public getTeamByOwnerUid(uid: string): Team | null {
    if (!uid) return null;
    return Object.values(this.world.teams).find((t) => t.ownerUid === uid) ?? null;
  }

  public getTeamDetail(teamId: string, viewerTeamId?: string | null) {
    const team = this.world.teams[teamId];
    if (!team) return null;
    const players = Object.values(this.world.players).filter((p) => p.teamId === teamId);
    const allMatches = Object.values(this.world.matches).filter(
      (m) => m.teamAId === teamId || m.teamBId === teamId
    );
    const recentMatches = allMatches
      .filter((m) => m.status === 'finished')
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
      .slice(0, 10);
    const upcomingMatches = allMatches
      .filter((m) => m.status !== 'finished')
      .sort((a, b) => a.scheduledAt - b.scheduledAt)
      .slice(0, 10);
    const coach = team.coachId ? this.world.coaches?.[team.coachId] ?? null : null;
    const managerCareer = team.managerId ? this.world.managers?.[team.managerId] ?? null : null;
    const h2hVsMyTeam =
      viewerTeamId && viewerTeamId !== teamId ? this.getHeadToHead(viewerTeamId, teamId) : null;
    const topRivalH2H = Object.values(this.world.headToHead ?? {})
      .filter((rec) => rec.teamAId === teamId || rec.teamBId === teamId)
      .map((rec) => {
        const isA = rec.teamAId === teamId;
        const opponentId = isA ? rec.teamBId : rec.teamAId;
        const opp = this.world.teams[opponentId];
        return {
          opponentId,
          opponentName: opp?.name ?? opponentId,
          opponentTag: opp?.tag ?? '???',
          winsFor: isA ? rec.winsA : rec.winsB,
          winsAgainst: isA ? rec.winsB : rec.winsA,
          totalMatches: rec.winsA + rec.winsB,
        };
      })
      .sort((a, b) => b.totalMatches - a.totalMatches)
      .slice(0, 6);
    return {
      team,
      players,
      recentMatches,
      upcomingMatches,
      coach,
      managerCareer,
      h2hVsMyTeam,
      topRivalH2H,
    };
  }

  public registerHumanTeam(params: {
    ownerUid: string;
    managerName: string;
    teamName: string;
    teamTag: string;
    primaryColor: string;
    emblemStyle: number;
    countryCode?: string;
    hqCityId?: string;
  }): Team {
    const existing = Object.values(this.world.teams).find((t) => t.ownerUid === params.ownerUid);
    if (existing) return existing;

    const now = Date.now();
    const countryCode = normalizeCountryCode(params.countryCode, 'BR');
    const uidSeed = params.ownerUid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const chosenCity =
      (params.hqCityId && CITIES_BY_ID[params.hqCityId] ? CITIES_BY_ID[params.hqCityId] : undefined) ??
      pickDefaultCityForCountry(countryCode, uidSeed);
    // Replace the lowest-ranked AI team in Division 5 so Div 5 remains exactly 16 teams
    const div5Bots = Object.values(this.world.teams)
      .filter((t) => t.division === 5 && !t.isHuman)
      .sort((a, b) => a.vrsPoints - b.vrsPoints);
    const replacedBot = div5Bots[0];

    const cleanTag = params.teamTag
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || 'CLUB';

    if (replacedBot) {
      replacedBot.name = params.teamName.trim().slice(0, 40);
      replacedBot.tag = cleanTag;
      replacedBot.region = countryCode;
      replacedBot.hqCityId = chosenCity.id;
      replacedBot.primaryColor = params.primaryColor || '#F59E0B';
      replacedBot.secondaryColor = '#0F172A';
      replacedBot.emblemStyle = clamp(params.emblemStyle, 0, 11);
      replacedBot.isHuman = true;
      replacedBot.ownerUid = params.ownerUid;
      replacedBot.managerName = params.managerName.trim().slice(0, 40);
      replacedBot.cash = 185000;
      replacedBot.chemistry = 78;
      replacedBot.titlesWon = 0;
      replacedBot.tournamentHistory = [];
      replacedBot.gearInventory = [];
      replacedBot.hq = createDefaultHQ(5, true);
      replacedBot.staff = createDefaultStaff(5, true);
      replacedBot.rivalries = {};
      replacedBot.fanbase = 1800;
      replacedBot.jersey = createDefaultJersey(replacedBot.primaryColor, replacedBot.secondaryColor);
      replacedBot.merchRevenueTotal = 0;
      replacedBot.lastMerchPayout = 0;
      replacedBot.watchPartyRevenueTotal = 0;
      replacedBot.luxuryTaxPaidTotal = 0;
      replacedBot.solidarityReceivedTotal = 0;
      replacedBot.stickerCapsules = [];
      replacedBot.coachName = pickCoachName();
      replacedBot.coachChangesCount = 0;
      replacedBot.recentForm = [];
      replacedBot.poorTournamentsStreak = 0;
      replacedBot.investorBacking = null;
      replacedBot.activeSponsor = null;
      replacedBot.sponsors = {};
      replacedBot.offices = [];
      replacedBot.president = createPresidentProfile(5, true, replacedBot.managerName);
      replacedBot.equityInvestors = [];
      replacedBot.loans = [];
      replacedBot.namingRights = null;
      replacedBot.activeDilemma = generateManagerDilemma(replacedBot, now);
      replacedBot.lastDilemmaAt = now;
      replacedBot.fanStore = createDefaultFanStore(replacedBot, now);
      // Create fresh human Manager Career & Coach profile
      this.world.managers = this.world.managers ?? {};
      const oldBotMgr = replacedBot.managerId ? this.world.managers[replacedBot.managerId] : null;
      if (oldBotMgr && !oldBotMgr.isHuman) {
        oldBotMgr.currentTeamId = null;
      }
      const humanCareer = createManagerCareerForTeam(
        { ...replacedBot, managerId: `mgr_h_${params.ownerUid}` },
        now,
        uid
      );
      humanCareer.level = 1;
      humanCareer.xp = 0;
      humanCareer.reputation = 35;
      humanCareer.matchesManaged = 0;
      humanCareer.wins = 0;
      humanCareer.losses = 0;
      humanCareer.titlesWon = 0;
      humanCareer.clubsHistory = [
        {
          teamId: replacedBot.id,
          teamName: replacedBot.name,
          teamTag: replacedBot.tag,
          division: replacedBot.division,
          joinedAt: now,
          leftAt: null,
          wins: 0,
          titles: 0,
        },
      ];
      this.world.managers[humanCareer.id] = humanCareer;
      replacedBot.managerId = humanCareer.id;
      replacedBot.managerLevel = humanCareer.level;
      replacedBot.managerReputation = humanCareer.reputation;
      replacedBot.managerStyle = humanCareer.styleBonus;

      this.world.coaches = this.world.coaches ?? {};
      const existingCoach = replacedBot.coachId ? this.world.coaches[replacedBot.coachId] : null;
      if (existingCoach) {
        existingCoach.teamId = null;
      }
      const starterCoach = generateCoachProfile({
        id: uid('coach'),
        teamId: replacedBot.id,
        divisionHint: 5,
        existingName: replacedBot.coachName,
      });
      this.world.coaches[starterCoach.id] = starterCoach;
      replacedBot.coachId = starterCoach.id;
      replacedBot.coachName = starterCoach.name;
      replacedBot.coachRating = starterCoach.rating;
      replacedBot.coachSpecialty = starterCoach.specialty;

      replacedBot.tactics = {
        ...replacedBot.tactics,
        lastTrainedAt: 0,
        preMatchStance: 'Padrão',
        ctFocus: 'Equilibrado',
        trFocus: 'Default & Pickoff',
        vetoPickPriority: 'Mirage',
        vetoBanPriority: 'Nuke',
      };

      for (const pl of Object.values(this.world.players)) {
        if (pl.teamId === replacedBot.id) {
          pl.teamId = null;
          pl.isStarter = false;
        }
      }
      ROLES.forEach((role) => {
        const starter = createPlayer({
          baseOvr: 67,
          role,
          teamId: replacedBot.id,
          isStarter: true,
        });
        starter.nationality = countryCode;
        this.world.players[starter.id] = starter;
      });
      for (let b = 0; b < 2; b++) {
        const bench = createPlayer({
          baseOvr: 63,
          role: pick(ROLES),
          teamId: replacedBot.id,
          isStarter: false,
        });
        bench.nationality = countryCode;
        this.world.players[bench.id] = bench;
      }

      for (const m of Object.values(this.world.matches)) {
        if (m.status === 'scheduled' && (m.teamAId === replacedBot.id || m.teamBId === replacedBot.id)) {
          this.syncMatchPlayerStats(m);
        }
      }

      this.pushNews(
        'TEMPORADA',
        `Nova organização estreia na Divisão 5: ${replacedBot.name} [${replacedBot.tag}] (${chosenCity.name})`,
        `Sob comando do manager ${replacedBot.managerName} com sede em ${chosenCity.name} (${chosenCity.countryCode}), o clube assume vaga oficial na Liga Global 24/7 com orçamento de $185.000.`,
        [replacedBot.id],
        now
      );
      realtimeHub.bindTeamForOwner(params.ownerUid, replacedBot.id);
      this.sendWelcomeMessagesForHumanClub(replacedBot, now);
      this.saveNow();
      return replacedBot;
    }

    const teamId = uid('club');
    const newTeam: Team = {
      id: teamId,
      name: params.teamName.trim().slice(0, 40),
      tag: cleanTag,
      region: countryCode,
      hqCityId: chosenCity.id,
      primaryColor: params.primaryColor || '#F59E0B',
      secondaryColor: '#0F172A',
      emblemStyle: clamp(params.emblemStyle, 0, 11),
      isHuman: true,
      ownerUid: params.ownerUid,
      managerName: params.managerName.trim().slice(0, 40),
      division: 5,
      divisionPoints: 0,
      divisionPlayed: 0,
      divisionWins: 0,
      divisionLosses: 0,
      divisionRoundsWon: 0,
      divisionRoundsLost: 0,
      vrsPoints: 840,
      vrsRank: Object.keys(this.world.teams).length + 1,
      vrsDelta: 0,
      vrsHistory: [840],
      cash: 185000,
      chemistry: 78,
      mapMastery: createMapMastery(65),
      tactics: {
        style: 'Equilibrado',
        aggression: 55,
        mapFocus: 'Mirage',
        trainingFocus: 'Mira & Reflexo',
        lastTrainedAt: now,
        preMatchStance: 'Padrão',
        ctFocus: 'Equilibrado',
        trFocus: 'Default & Pickoff',
        vetoPickPriority: 'Mirage',
        vetoBanPriority: 'Nuke',
      },
      academyPipeline: [],
      activeSponsor: null,
      sponsors: {},
      offices: [],
      president: createPresidentProfile(5, true, params.managerName.trim().slice(0, 40)),
      equityInvestors: [],
      loans: [],
      namingRights: null,
      watchPartyRevenueTotal: 0,
      luxuryTaxPaidTotal: 0,
      solidarityReceivedTotal: 0,
      weeklyMatchesPlayed: 0,
      weeklyWins: 0,
      titlesWon: 0,
      tournamentHistory: [],
      gearInventory: [],
      createdAt: now,
      hq: createDefaultHQ(5, true),
      staff: createDefaultStaff(5, true),
      rivalries: {},
    };
    this.world.teams[teamId] = newTeam;
    ROLES.forEach((role) => {
      const p = createPlayer({ baseOvr: 67, role, teamId, isStarter: true });
      p.nationality = countryCode;
      this.world.players[p.id] = p;
    });
    for (let b = 0; b < 2; b++) {
      const p = createPlayer({ baseOvr: 63, role: pick(ROLES), teamId, isStarter: false });
      p.nationality = countryCode;
      this.world.players[p.id] = p;
    }
    this.recomputeVrsRanks();
    realtimeHub.bindTeamForOwner(params.ownerUid, newTeam.id);
    this.sendWelcomeMessagesForHumanClub(newTeam, now);
    this.saveNow();
    return newTeam;
  }

  public getHumanTeam(ownerUid: string): Team {
    const t = Object.values(this.world.teams).find((team) => team.ownerUid === ownerUid);
    if (!t) throw new Error('Equipe do manager não encontrada.');
    t.lastSeenOnlineAt = Date.now();
    return t;
  }

  public toggleStarter(ownerUid: string, playerId: string) {
    const team = this.getHumanTeam(ownerUid);
    const pl = this.world.players[playerId];
    if (!pl || pl.teamId !== team.id) throw new Error('Jogador não pertence ao elenco.');

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const starters = roster.filter((p) => p.isStarter);

    if (pl.isStarter) {
      if (starters.length <= 5) {
        throw new Error('Coloque um reserva no time titular antes ou selecione um substituto.');
      }
      pl.isStarter = false;
    } else {
      if (starters.length >= 5) {
        // Strictly prefer swapping with a starter of the EXACT SAME ROLE first!
        const sameRoleStarters = starters
          .filter((s) => s.role === pl.role)
          .sort((a, b) => b.fatigue - a.fatigue || a.overall - b.overall);
        let swapOut = sameRoleStarters[0];
        if (!swapOut) {
          // If pl.role was missing from the starting 5, replace a starter from a duplicated role first!
          const roleCounts: Record<string, number> = {};
          for (const s of starters) roleCounts[s.role] = (roleCounts[s.role] ?? 0) + 1;
          swapOut =
            starters
              .filter((s) => (roleCounts[s.role] ?? 0) > 1)
              .sort((a, b) => b.fatigue - a.fatigue || a.overall - b.overall)[0] ??
            [...starters].sort((a, b) => b.fatigue - a.fatigue || a.overall - b.overall)[0];
        }
        if (swapOut) swapOut.isStarter = false;
      }
      pl.isStarter = true;
    }
    this.dirty = true;
    return { team, players: Object.values(this.world.players).filter((p) => p.teamId === team.id) };
  }

  public autoRotateHumanLineup(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (roster.length <= 5) {
      throw new Error('Contrate reservas (até 10 jogadores no elenco) para usar a rotatividade automática.');
    }
    const { swappedCount, swappedNames } = this.autoRotateTeamSquad(team.id, now, true);
    this.saveNow();
    return {
      team,
      players: Object.values(this.world.players).filter((p) => p.teamId === team.id),
      swappedCount,
      summary:
        swappedCount > 0
          ? `Rotatividade inteligente aplicada (${swappedCount} troca${swappedCount > 1 ? 's' : ''}): ${swappedNames.join(', ')}.`
          : 'Seus 5 titulares já estão equilibrados por função, descansados e com os maiores OVR em campo.',
    };
  }

  private syncMatchPlayerStats(match: Match) {
    if (match.status !== 'scheduled') return;
    const playerStats: Record<string, PlayerMatchStat> = {};
    [...this.getTeamStarters(match.teamAId), ...this.getTeamStarters(match.teamBId)].forEach((pl) => {
      playerStats[pl.id] = {
        playerId: pl.id,
        nickname: pl.nickname,
        teamId: pl.teamId!,
        role: pl.role,
        kills: 0,
        deaths: 0,
        assists: 0,
        damage: 0,
        adr: 0,
        hsCount: 0,
        firstKills: 0,
        clutchesWon: 0,
        rating: 1.0,
      };
    });
    match.playerStats = playerStats;
  }

  public updateTactics(
    ownerUid: string,
    payload: {
      style: TacticalStyle;
      aggression: number;
      mapFocus: CSMap;
      trainingFocus: TrainingFocus;
      preMatchStance?: PreMatchStance;
      ctFocus?: CTFocus;
      trFocus?: TRFocus;
      vetoBanPriority?: CSMap;
      vetoPickPriority?: CSMap;
    }
  ) {
    const team = this.getHumanTeam(ownerUid);
    if (!TACTICAL_STYLES.includes(payload.style)) {
      throw new Error('Estilo de jogo tático inválido.');
    }
    if (!TRAINING_FOCUSES.includes(payload.trainingFocus)) {
      throw new Error('Foco de treinamento inválido.');
    }
    if (!OFFICIAL_MAPS.includes(payload.mapFocus)) {
      throw new Error('Mapa de foco inválido.');
    }
    team.tactics.style = payload.style;
    team.tactics.aggression = clamp(Number(payload.aggression) || 50, 15, 95);
    team.tactics.mapFocus = payload.mapFocus;
    team.tactics.trainingFocus = payload.trainingFocus;
    if (payload.preMatchStance !== undefined) {
      if (!PRE_MATCH_STANCES.includes(payload.preMatchStance)) {
        throw new Error('Postura pré-partida inválida.');
      }
      team.tactics.preMatchStance = payload.preMatchStance;
    }
    if (payload.ctFocus !== undefined) {
      if (!CT_FOCUSES.includes(payload.ctFocus)) {
        throw new Error('Foco CT inválido.');
      }
      team.tactics.ctFocus = payload.ctFocus;
    }
    if (payload.trFocus !== undefined) {
      if (!TR_FOCUSES.includes(payload.trFocus)) {
        throw new Error('Foco TR inválido.');
      }
      team.tactics.trFocus = payload.trFocus;
    }
    if (payload.vetoBanPriority !== undefined) {
      if (!OFFICIAL_MAPS.includes(payload.vetoBanPriority)) {
        throw new Error('Prioridade de ban inválida.');
      }
      team.tactics.vetoBanPriority = payload.vetoBanPriority;
    }
    if (payload.vetoPickPriority !== undefined) {
      if (!OFFICIAL_MAPS.includes(payload.vetoPickPriority)) {
        throw new Error('Prioridade de pick inválida.');
      }
      team.tactics.vetoPickPriority = payload.vetoPickPriority;
    }
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return team;
  }

  public runTrainingSession(ownerUid: string, mode: 'standard' | 'bootcamp') {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const cooldownMs = 60 * 1000;
    if (now - team.tactics.lastTrainedAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - team.tactics.lastTrainedAt)) / 1000);
      throw new Error(`Equipe descansando da sessão anterior. Aguarde ${waitSec}s.`);
    }
    const bootcampLvl = team.hq?.bootcamp ?? 0;
    const rawCost = mode === 'bootcamp' ? TRAINING_BASE_COSTS.bootcamp : TRAINING_BASE_COSTS.standard;
    const discount = mode === 'bootcamp' ? Math.max(0.4, 1 - bootcampLvl * 0.15) : 1;
    const cost = Math.round(rawCost * discount);
    if (team.cash < cost) throw new Error('Saldo insuficiente para custear esta sessão.');
    team.cash -= cost;
    team.tactics.lastTrainedAt = now;

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const focus = team.tactics.trainingFocus;
    const bioLvl = team.hq?.bioLab ?? 0;

    roster.forEach((pl) => {
      if (focus === 'Recuperação & Descanso') {
        pl.fatigue = clamp(pl.fatigue - (mode === 'bootcamp' ? 35 : 22) - bioLvl * 3, 0, 100);
        pl.morale = clamp(pl.morale + 7 + (team.staff?.psychologistLevel ?? 0) * 2, 0, 100);
        if (pl.injury && (mode === 'bootcamp' || bioLvl >= 1 || Math.random() < 0.6)) {
          pl.injury = null;
        }
      } else {
        const extraBootcamp = bootcampLvl >= 2 ? 1 : 0;
        const prodigyBonus = (pl.perks ?? []).includes('prodigy') ? 1 : 0;
        const sponsorAimBonus =
          focus === 'Mira & Reflexo'
            ? computeTeamActiveSponsorEffects(team).trainingAimBonus
            : 0;
        const gain = (mode === 'bootcamp' ? 2 : 1) + extraBootcamp + prodigyBonus;
        if (focus === 'Mira & Reflexo') {
          pl.attributes.aim = clamp(pl.attributes.aim + gain + sponsorAimBonus, 45, 99);
          pl.attributes.reflex = clamp(pl.attributes.reflex + (Math.random() < 0.6 || bootcampLvl >= 4 ? 1 : 0), 45, 99);
        } else if (focus === 'Utilitários & Execuções') {
          pl.attributes.utility = clamp(pl.attributes.utility + gain, 45, 99);
          team.chemistry = clamp(team.chemistry + 2, 0, 100);
        } else {
          pl.attributes.gameSense = clamp(pl.attributes.gameSense + gain, 45, 99);
          pl.attributes.clutch = clamp(pl.attributes.clutch + (Math.random() < 0.5 || bootcampLvl >= 4 ? 1 : 0), 45, 99);
        }
        refreshPlayerValuation(pl);
        const fatigueGain = Math.max(2, Math.round((mode === 'bootcamp' ? 10 : 5) * (1 - bioLvl * 0.1)));
        pl.fatigue = clamp(pl.fatigue + fatigueGain, 0, 100);
      }
    });

    if (focus !== 'Recuperação & Descanso') {
      team.mapMastery[team.tactics.mapFocus] = clamp(
        team.mapMastery[team.tactics.mapFocus] + (mode === 'bootcamp' ? 3 : 1) + (bootcampLvl >= 3 ? 1 : 0),
        50,
        99
      );
    }
    this.recordDailyMissionProgress(team.id, 'train_once', 1, now);
    this.saveNow();
    return { team, players: roster };
  }

  public buyPlayer(ownerUid: string, playerId: string) {
    const team = this.getHumanTeam(ownerUid);
    const lock = this.getRosterLockStatus(team.id);
    if (lock.locked) throw new Error(lock.reason ?? 'Roster Lock ativo no momento.');

    const pl = this.world.players[playerId];
    if (!pl) throw new Error('Jogador não encontrado.');
    if (pl.teamId === team.id) throw new Error('Este atleta já pertence ao seu time.');
    if (pl.teamId && this.isPlayerShieldedFromPoaching(pl)) {
      const ownerClub = this.world.teams[pl.teamId];
      throw new Error(
        `${pl.nickname} está BLINDADO na [${ownerClub?.tag ?? 'equipe atual'}] (contratado via Leilão, Agente Livre ou Transferência) e não pode ser comprado novamente por nenhum outro time.`
      );
    }

    const currentRoster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const sameRoleCurrent = currentRoster.filter((p) => p.role === pl.role && !p.isStandIn);
    const willAutoReleaseWeaker = sameRoleCurrent.some((x) => !x.loanedFromTeamId && x.overall < pl.overall);
    if (currentRoster.length >= MAX_ROSTER_SIZE && !willAutoReleaseWeaker) {
      throw new Error(
        `Limite máximo de ${MAX_ROSTER_SIZE} jogadores atingido e não há jogador de menor OVR na função ${pl.role} para substituição automática.`
      );
    }

    const price = pl.teamId ? pl.askingPrice : pl.marketValue;
    if (team.cash < price) throw new Error('Caixa insuficiente para fechar a transferência.');

    const now = Date.now();
    const previousTeam = pl.teamId ? this.world.teams[pl.teamId] : null;
    if (previousTeam) {
      const prevRoster = Object.values(this.world.players).filter((p) => p.teamId === previousTeam.id);
      if (prevRoster.length <= 5) {
        throw new Error(`${previousTeam.tag} não pode vender pois ficaria com menos de 5 jogadores.`);
      }
      this.settleTransferWithSellOnAndAgency(team, previousTeam, pl, price, false, now);
    }

    team.cash -= price;
    pl.teamId = team.id;
    pl.acquisitionSource = previousTeam ? 'transfer' : 'free_agent';
    pl.protectedTeamId = team.id;
    const { releasedPlayer } = this.integrateNewSigningIntoSquad(team.id, pl, now);
    pl.morale = clamp(pl.morale + 10, 0, 100);
    if (previousTeam && !previousTeam.isHuman) {
      this.autoRotateTeamSquad(previousTeam.id, now, true, { isBigStage: true });
      this.ensureClubRoleReplacement(previousTeam.id, pl.role, now, 0);
    }

    if (price >= 35000) {
      this.pushNews(
        'MERCADO',
        `${team.name} fecha contratação de ${pl.nickname} por $${price.toLocaleString('pt-BR')}`,
        `O manager ${team.managerName} acertou a chegada do ${pl.role} (${pl.overall} OVR)${previousTeam ? ` ex-${previousTeam.tag}` : ' como agente livre'}.${
          releasedPlayer ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da posição.` : ''
        }`,
        previousTeam ? [team.id, previousTeam.id] : [team.id]
      );
    }
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return { team, player: pl, releasedPlayer };
  }

  public sellOrReleasePlayer(ownerUid: string, playerId: string, mode: 'sell' | 'release') {
    const team = this.getHumanTeam(ownerUid);
    const lock = this.getRosterLockStatus(team.id);
    if (lock.locked) throw new Error(lock.reason ?? 'Roster Lock ativo no momento.');

    const pl = this.world.players[playerId];
    if (!pl || pl.teamId !== team.id) throw new Error('Jogador não pertence ao seu elenco.');

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (roster.length <= 5) {
      throw new Error('Você precisa manter pelo menos 5 jogadores titulares no elenco.');
    }

    if (mode === 'sell') {
      const saleValue = Math.round(pl.marketValue * 0.85);
      team.cash += saleValue;
      pl.teamId = null;
      pl.isStarter = false;
      pl.listedForTransfer = false;
      pl.protectedTeamId = null;
      this.saveNow();
      return { team, saleValue };
    } else {
      pl.teamId = null;
      pl.isStarter = false;
      pl.listedForTransfer = false;
      pl.protectedTeamId = null;
      this.saveNow();
      return { team, saleValue: 0 };
    }
  }

  public scoutAcademy(ownerUid: string, tier: 'standard' | 'elite') {
    const team = this.getHumanTeam(ownerUid);
    const acadLvl = team.hq?.academyHub ?? 0;
    const hqCity = team.hqCityId ? getCityById(team.hqCityId) : undefined;
    // Anti-snowball Youth Factory bonus: Div 3-5 clubs & emerging passionate cities pay less and reveal more Wonderkids!
    const divDiscount = team.division >= 4 ? 0.22 : team.division === 3 ? 0.12 : 0;
    const cityDiscount = hqCity && hqCity.youthTalentBonus >= 18 ? 0.13 : 0;
    const academyWeekActive = this.world.activeGlobalEvent?.id === 'event_academy_week';
    const eventDiscount = academyWeekActive ? 0.2 : 0;
    const rawCost = tier === 'elite' ? ACADEMY_SCOUT_BASE_COSTS.elite : ACADEMY_SCOUT_BASE_COSTS.standard;
    const cost = Math.round(rawCost * Math.max(0.35, 1 - acadLvl * 0.08 - divDiscount - cityDiscount - eventDiscount));
    if (team.cash < cost) throw new Error(`Caixa insuficiente para o programa de olheiros ($${cost.toLocaleString('pt-BR')}).`);
    team.cash -= cost;

    const divWonderkidBonus = team.division >= 4 ? 0.16 : team.division === 3 ? 0.09 : 0;
    const cityYouthMult = hqCity ? 1 + hqCity.youthTalentBonus / 100 : 1.0;
    const eventYouthMult = academyWeekActive ? 1.25 : 1.0;
    const baseOvr = (tier === 'elite' ? 68 : 60) + acadLvl * 2 + (team.division >= 4 ? 2 : 0);
    const wonderkidChance =
      tier === 'elite'
        ? Math.min(0.95, (0.42 + acadLvl * 0.08 + divWonderkidBonus) * cityYouthMult * eventYouthMult)
        : Math.min(0.68, (0.12 + acadLvl * 0.04 + divWonderkidBonus) * cityYouthMult * eventYouthMult);
    let wonderkidSpawned = false;

    // International offices unlock youth scouting from those office countries!
    const officeCountries = (team.offices ?? [])
      .map((o) => getCityById(o.cityId)?.countryCode)
      .filter((c): c is string => Boolean(c));

    const prospects: Player[] = Array.from({ length: 3 }, (_, idx) => {
      const makeWonderkid = !wonderkidSpawned && idx === 0 && Math.random() < wonderkidChance;
      if (makeWonderkid) wonderkidSpawned = true;
      const p = createPlayer({
        baseOvr: makeWonderkid ? clamp(76 + acadLvl * 2 + randInt(0, 4), 76, 86) : baseOvr + randInt(-2, 4),
        role: pick(ROLES),
        teamId: null,
        isStarter: false,
        isAcademy: true,
        isWonderkid: makeWonderkid,
        potentialOverride: makeWonderkid ? 5 : tier === 'elite' ? randInt(4, 5) : randInt(3, 5),
        age: makeWonderkid ? randInt(16, 17) : randInt(16, 18),
      });
      if (idx === 1 && officeCountries.length > 0) {
        p.nationality = pick(officeCountries);
      } else if (idx === 0 && hqCity) {
        p.nationality = hqCity.countryCode;
      }
      refreshPlayerValuation(p);
      return p;
    });

    team.academyPipeline = prospects;
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return team;
  }

  public promoteAcademyProspect(ownerUid: string, prospectId: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const idx = team.academyPipeline.findIndex((p) => p.id === prospectId);
    if (idx === -1) throw new Error('Jovem promessa não encontrada na categoria de base.');
    const prospectPreview = team.academyPipeline[idx];
    const currentRoster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const sameRoleCurrent = currentRoster.filter((p) => p.role === prospectPreview.role && !p.isStandIn);
    const willAutoReleaseWeaker = sameRoleCurrent.some(
      (x) => !x.loanedFromTeamId && x.overall < prospectPreview.overall
    );
    if (currentRoster.length >= MAX_ROSTER_SIZE && !willAutoReleaseWeaker) {
      throw new Error(
        `Elenco cheio (${MAX_ROSTER_SIZE}/${MAX_ROSTER_SIZE}) e não há jogador de menor OVR na função ${prospectPreview.role} para substituição automática.`
      );
    }
    const [prospect] = team.academyPipeline.splice(idx, 1);
    prospect.teamId = team.id;
    prospect.originTeamId = team.id;
    prospect.homegrownClubId = team.id;
    prospect.homegrownClubTag = team.tag;
    prospect.acquisitionSource = 'academy';
    prospect.protectedTeamId = null;
    prospect.isAcademy = false;
    prospect.contractSeasonsLeft = 4;
    refreshPlayerValuation(prospect);
    this.world.players[prospect.id] = prospect;
    const { releasedPlayer } = this.integrateNewSigningIntoSquad(team.id, prospect, now);
    if (prospect.isWonderkid) {
      this.pushNews(
        'MERCADO',
        `JOIA DA BASE REVELADA! ${team.name} promove ${prospect.nickname} (${prospect.age} anos · ${prospect.overall} OVR · 5★)`,
        `Avaliado em $${prospect.marketValue.toLocaleString('pt-BR')} (multa $${(prospect.buyoutClause ?? 0).toLocaleString('pt-BR')}), o jovem ${prospect.role} garante direitos de clube formador (${team.division >= 3 ? '20%' : '15%'}) em futuras vendas!${releasedPlayer ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da posição.` : ''}`,
        [team.id]
      );
    }
    this.saveNow();
    return { team, player: prospect, releasedPlayer };
  }

  public signSponsor(ownerUid: string, sponsorId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.sponsors = team.sponsors ?? {};
    const hqState = this.getCityStateOrDefault(team.hqCityId);
    const dynamicOffers = buildDynamicSponsorOffersForTeam(
      team,
      hqState,
      this.countClubsInCity(hqState.cityId)
    );
    const tpl =
      dynamicOffers.find((s) => s.id === sponsorId) ??
      SPONSOR_CATALOG.find((s) => s.id === sponsorId);
    if (!tpl) throw new Error('Patrocinador não encontrado.');

    const slot: SponsorSlot = tpl.slot ?? 'main';
    if (team.sponsors[slot]) {
      throw new Error(`O slot de patrocínio (${slot}) já está ocupado nesta temporada. Encerre o contrato atual primeiro se desejar trocar.`);
    }

    const sponsor: TeamSponsor = {
      ...tpl,
      slot,
      currentValue:
        tpl.objectiveType === 'matches_played'
          ? team.weeklyMatchesPlayed
          : tpl.objectiveType === 'wins'
          ? team.weeklyWins
          : team.vrsRank,
      completed: false,
      signedAt: Date.now(),
    };
    const netBonus = this.applyEquityCut(team, sponsor.signingBonus);
    team.cash += netBonus;
    team.sponsors[slot] = sponsor;
    if (slot === 'main') {
      team.activeSponsor = sponsor;
      if (team.jersey) {
        team.jersey.sponsorText = sponsor.name.slice(0, 14).toUpperCase();
      }
      if (sponsor.isBet) {
        team.fanbase = Math.max(500, Math.round((team.fanbase ?? 1800) * 0.98));
      }
    } else if (!team.activeSponsor) {
      team.activeSponsor = sponsor;
    }
    this.updateSponsorProgress(team);
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return team;
  }

  public joinUpcomingTournament(ownerUid: string, tournamentId: string) {
    const team = this.getHumanTeam(ownerUid);
    const tour = this.world.tournaments[tournamentId];
    if (!tour) throw new Error('Torneio não encontrado.');
    if (tour.status !== 'upcoming') throw new Error('As inscrições para este torneio já encerraram.');
    if (tour.participantIds.includes(team.id)) throw new Error('Seu time já está inscrito neste torneio.');
    if (tour.tier === 'Major' || tour.tier === 'Masters' || tour.tier === 'RMR') {
      throw new Error('Este torneio é exclusivo por convite direto do Ranking Mundial VRS.');
    }
    if (tour.divisionFilter && team.division !== tour.divisionFilter) {
      throw new Error(`Este campeonato é exclusivo da Divisão ${tour.divisionFilter}. Seu clube está na Divisão ${team.division}.`);
    }
    if (tour.participantIds.length >= tour.maxTeams) {
      const aiIdx = tour.participantIds.findIndex((id) => !this.world.teams[id]?.isHuman);
      if (aiIdx === -1) throw new Error('Torneio lotado com outros managers.');
      const replacedId = tour.participantIds[aiIdx];
      tour.participantIds[aiIdx] = team.id;
      const swissRow = tour.swissTable.find((s) => s.teamId === replacedId);
      if (swissRow) swissRow.teamId = team.id;
    } else {
      tour.participantIds.push(team.id);
      if (tour.format === 'SwissKnockout') {
        tour.swissTable.push({
          teamId: team.id,
          wins: 0,
          losses: 0,
          roundDiff: 0,
          eliminated: false,
          qualified: false,
        });
      }
    }
    this.saveNow();
    return tour;
  }

  public upgradeHQBuilding(ownerUid: string, key: HQBuildingKey) {
    const team = this.getHumanTeam(ownerUid);
    const spec = HQ_BUILDINGS_CATALOG.find((b) => b.key === key);
    if (!spec) throw new Error('Edifício não encontrado no catálogo do QG.');
    team.hq = team.hq ?? createDefaultHQ(team.division, true);
    const currentLevel = team.hq[key] ?? 0;
    if (currentLevel >= spec.maxLevel) {
      throw new Error(`${spec.name} já atingiu o nível máximo (${spec.maxLevel}).`);
    }
    const cost = Math.round(spec.baseCost * Math.pow(spec.costMultiplier, currentLevel));
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente. Necessário $${cost.toLocaleString('pt-BR')}.`);
    }
    team.cash -= cost;
    team.hq[key] = currentLevel + 1;
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return team;
  }

  public hireStaff(ownerUid: string, role: keyof TeamStaff) {
    const team = this.getHumanTeam(ownerUid);
    team.staff = team.staff ?? createDefaultStaff(team.division, true);
    const maxStaffLvl = STAFF_LEVEL_COSTS.length;
    const currentLevel = team.staff[role] ?? 0;
    if (currentLevel >= maxStaffLvl) {
      throw new Error(`Este cargo da comissão técnica já está no nível máximo (Nível ${maxStaffLvl}).`);
    }
    const cost = STAFF_LEVEL_COSTS[currentLevel] ?? STAFF_LEVEL_COSTS[maxStaffLvl - 1];
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente. Contratação custa $${cost.toLocaleString('pt-BR')}.`);
    }
    team.cash -= cost;
    team.staff[role] = currentLevel + 1;
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return team;
  }

  public buyPlayerGear(ownerUid: string, playerId: string, specId: string) {
    const team = this.getHumanTeam(ownerUid);
    const pl = this.world.players[playerId];
    if (!pl || pl.teamId !== team.id) throw new Error('Jogador não pertence ao seu elenco.');
    const spec = PERIPHERAL_CATALOG.find((p) => p.id === specId);
    if (!spec) throw new Error('Periférico não encontrado.');
    if (spec.crateOnly) {
      throw new Error('Este periférico é exclusivo das Caixas de Equipamentos na Loja do Clube.');
    }
    pl.gear = pl.gear ?? createDefaultGear(pl.overall);
    const slotKey =
      spec.slot === 'mouse'
        ? 'mouseId'
        : spec.slot === 'keyboard'
        ? 'keyboardId'
        : spec.slot === 'headset'
        ? 'headsetId'
        : 'monitorId';
    if (pl.gear[slotKey] === spec.id) {
      throw new Error(`${pl.nickname} já utiliza este periférico.`);
    }
    const currentSpec = PERIPHERAL_CATALOG.find((p) => p.id === pl.gear![slotKey]);
    if (currentSpec && spec.tier <= currentSpec.tier) {
      throw new Error(`${pl.nickname} já possui um periférico de nível ${currentSpec.rarity} ou superior neste slot.`);
    }
    const sponsorEffects = computeTeamActiveSponsorEffects(team);
    const expoDiscount = this.world.activeGlobalEvent?.id === 'event_hardware_expo' ? 15 : 0;
    const totalDiscount = Math.min(45, sponsorEffects.gearDiscountPct + expoDiscount);
    const finalPrice = Math.max(
      1000,
      Math.round(spec.price * (1 - totalDiscount / 100))
    );
    if (team.cash < finalPrice) {
      throw new Error(`Saldo insuficiente. Necessário $${finalPrice.toLocaleString('pt-BR')}.`);
    }
    team.cash -= finalPrice;
    pl.gear[slotKey] = spec.id;
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return { team, player: pl, pricePaid: finalPrice, discountPct: totalDiscount };
  }

  public openGearCrate(ownerUid: string, crateId: GearCrateSpec['id']) {
    const team = this.getHumanTeam(ownerUid);
    const crate = GEAR_CRATE_CATALOG.find((c) => c.id === crateId);
    if (!crate) {
      throw new Error('Caixa de equipamentos não encontrada.');
    }
    if (!Array.isArray(team.gearInventory)) {
      team.gearInventory = [];
    }
    if (team.gearInventory.length >= 60) {
      throw new Error('Inventário de periféricos lotado (60/60). Equipe ou venda itens antes de abrir novas caixas.');
    }
    const sponsorEffects = computeTeamActiveSponsorEffects(team);
    const expoDiscount = this.world.activeGlobalEvent?.id === 'event_hardware_expo' ? 15 : 0;
    const totalDiscount = Math.min(45, sponsorEffects.gearDiscountPct + expoDiscount);
    const finalCratePrice = Math.max(
      2000,
      Math.round(crate.price * (1 - totalDiscount / 100))
    );
    if (team.cash < finalCratePrice) {
      throw new Error(`Caixa insuficiente. Esta caixa custa $${finalCratePrice.toLocaleString('pt-BR')}.`);
    }

    // Server-authoritative cryptographically random roll
    const roll = crypto.randomInt(0, 100);
    let cumulative = 0;
    let rolledTier: 1 | 2 | 3 | 4 | 5 = crate.level;
    for (const tier of [1, 2, 3, 4, 5] as const) {
      cumulative += crate.odds[tier] ?? 0;
      if (roll < cumulative) {
        rolledTier = tier;
        break;
      }
    }

    const candidates = PERIPHERAL_CATALOG.filter((p) => p.tier === rolledTier);
    if (candidates.length === 0) {
      throw new Error('Catálogo de periféricos indisponível para o nível sorteado.');
    }
    const wonSpec = candidates[crypto.randomInt(0, candidates.length)];

    team.cash -= finalCratePrice;
    const item: GearInventoryItem = {
      uid: uid('gear'),
      specId: wonSpec.id,
      acquiredAt: Date.now(),
      sourceCrateLevel: crate.level,
    };
    team.gearInventory.unshift(item);

    if (wonSpec.tier === 5) {
      this.pushNews(
        'MERCADO',
        `${team.name} conquista equipamento LENDÁRIO: ${wonSpec.name}!`,
        `A organização [${team.tag}] abriu uma ${crate.name} e garantiu um periférico Lendário (${wonSpec.bonusSummary}) para fortalecer seu elenco.`,
        [team.id],
        Date.now()
      );
    }

    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return { team, crate, item, spec: wonSpec };
  }

  public equipInventoryGear(ownerUid: string, itemUid: string, playerId: string) {
    const team = this.getHumanTeam(ownerUid);
    if (!Array.isArray(team.gearInventory)) {
      team.gearInventory = [];
    }
    const idx = team.gearInventory.findIndex((i) => i.uid === itemUid);
    if (idx === -1) {
      throw new Error('Equipamento não encontrado no inventário do clube.');
    }
    const pl = this.world.players[playerId];
    if (!pl || pl.teamId !== team.id) {
      throw new Error('Jogador não pertence ao seu elenco.');
    }
    const invItem = team.gearInventory[idx];
    const spec = PERIPHERAL_CATALOG.find((p) => p.id === invItem.specId);
    if (!spec) {
      throw new Error('Especificação de periférico inválida.');
    }

    pl.gear = pl.gear ?? createDefaultGear(pl.overall);
    const slotKey =
      spec.slot === 'mouse'
        ? 'mouseId'
        : spec.slot === 'keyboard'
        ? 'keyboardId'
        : spec.slot === 'headset'
        ? 'headsetId'
        : 'monitorId';

    const previousId = pl.gear[slotKey];
    const previousSpec: PeripheralSpec | null =
      PERIPHERAL_CATALOG.find((p) => p.id === previousId) ?? null;

    // Remove equipped item from inventory and return previous non-Base item to inventory
    team.gearInventory.splice(idx, 1);
    if (previousSpec && previousSpec.tier >= 1) {
      team.gearInventory.unshift({
        uid: uid('gear'),
        specId: previousSpec.id,
        acquiredAt: Date.now(),
      });
    }

    pl.gear[slotKey] = spec.id;
    this.saveNow();
    return { team, player: pl, equippedSpec: spec, returnedSpec: previousSpec && previousSpec.tier >= 1 ? previousSpec : null };
  }

  public sellInventoryGear(ownerUid: string, itemUid: string) {
    const team = this.getHumanTeam(ownerUid);
    if (!Array.isArray(team.gearInventory)) {
      team.gearInventory = [];
    }
    const idx = team.gearInventory.findIndex((i) => i.uid === itemUid);
    if (idx === -1) {
      throw new Error('Equipamento não encontrado no inventário do clube.');
    }
    const invItem = team.gearInventory[idx];
    const spec = PERIPHERAL_CATALOG.find((p) => p.id === invItem.specId);
    if (!spec) {
      throw new Error('Especificação de periférico inválida.');
    }
    const resaleValue = Math.max(1000, Math.round(spec.price * 0.45));
    team.gearInventory.splice(idx, 1);
    team.cash += resaleValue;
    this.saveNow();
    return { team, resaleValue, soldSpec: spec };
  }

  public buyClubUpgrade(ownerUid: string, itemId: ClubStoreItemId) {
    const team = this.getHumanTeam(ownerUid);
    const item = CLUB_STORE_CATALOG.find((c) => c.id === itemId);
    if (!item) {
      throw new Error('Item da Loja do Clube não encontrado.');
    }
    if (team.cash < item.price) {
      throw new Error(`Caixa insuficiente. Este pacote custa $${item.price.toLocaleString('pt-BR')}.`);
    }
    team.cash -= item.price;

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);

    if (item.id === 'chemistry_retreat') {
      team.chemistry = clamp(team.chemistry + 8, 0, 100);
      roster.forEach((pl) => {
        pl.morale = clamp(pl.morale + 6, 0, 100);
      });
    } else if (item.id === 'full_recovery') {
      roster.forEach((pl) => {
        pl.fatigue = clamp(pl.fatigue - 45, 0, 100);
        pl.morale = clamp(pl.morale + 8, 0, 100);
        pl.injury = null;
      });
    } else if (item.id === 'map_boot_pack') {
      const trainMap = team.tactics.mapFocus;
      const pickMap = team.tactics.vetoPickPriority ?? trainMap;
      team.mapMastery[trainMap] = clamp((team.mapMastery[trainMap] ?? 65) + 4, 50, 99);
      if (pickMap !== trainMap) {
        team.mapMastery[pickMap] = clamp((team.mapMastery[pickMap] ?? 65) + 3, 50, 99);
      } else {
        team.mapMastery[trainMap] = clamp((team.mapMastery[trainMap] ?? 65) + 2, 50, 99);
      }
    } else if (item.id === 'attribute_camp') {
      const starters = roster.filter((p) => p.isStarter);
      starters.forEach((pl) => {
        pl.attributes.aim = clamp(pl.attributes.aim + 1, 45, 99);
        pl.attributes.gameSense = clamp(pl.attributes.gameSense + 1, 45, 99);
        pl.attributes.utility = clamp(pl.attributes.utility + 1, 45, 99);
        refreshPlayerValuation(pl);
      });
    }

    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return { team, players: roster, item };
  }

  public placeAuctionBid(ownerUid: string, auctionId: string, amount: number) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const lock = this.getRosterLockStatus(team.id, now);
    if (lock.locked) throw new Error(lock.reason ?? 'Roster Lock ativo no momento.');

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (roster.length >= MAX_ROSTER_SIZE) {
      throw new Error(`Limite máximo de ${MAX_ROSTER_SIZE} jogadores atingido. Libere uma vaga antes de dar lances.`);
    }
    const auc = (this.world.auctions ?? []).find((a) => a.id === auctionId);
    if (!auc || auc.status !== 'active' || now >= auc.endsAt) {
      throw new Error('Este leilão já encerrou.');
    }
    if (auc.highestBidderTeamId === team.id) {
      throw new Error('Seu clube já detém o maior lance atual neste leilão.');
    }
    const bidAmount = Math.round(Number(amount) || 0);
    if (bidAmount < auc.minNextBid) {
      throw new Error(`Lance mínimo atual é $${auc.minNextBid.toLocaleString('pt-BR')}.`);
    }
    const reservedCash = (this.world.auctions ?? [])
      .filter((a) => a.status === 'active' && a.highestBidderTeamId === team.id)
      .reduce((s, a) => s + a.currentBid, 0);
    if (team.cash - reservedCash < bidAmount) {
      throw new Error('Caixa disponível insuficiente (considerando lances ativos em outros leilões).');
    }

    const prevBidderId = auc.highestBidderTeamId;
    auc.currentBid = bidAmount;
    auc.minNextBid = bidAmount + Math.max(1500, Math.round(bidAmount * 0.06));
    auc.highestBidderTeamId = team.id;
    auc.highestBidderTag = team.tag;
    auc.bidCount += 1;
    // Anti-snipe protection: extend 45s if bid arrives in final minute
    if (auc.endsAt - now < 60000) {
      auc.endsAt = now + 45000;
    }
    if (prevBidderId && prevBidderId !== team.id && this.world.teams[prevBidderId]?.isHuman) {
      this.pushTeamNotification(
        prevBidderId,
        {
          category: 'market',
          title: `Seu lance em ${auc.player.nickname} foi superado!`,
          body: `[${team.tag}] ${team.name} cobriu sua oferta com $${bidAmount.toLocaleString('pt-BR')}. Próximo mínimo: $${auc.minNextBid.toLocaleString('pt-BR')}.`,
          actionTab: 'market',
        },
        now
      );
    }
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return auc;
  }

  public challengeScrim(ownerUid: string, targetTeamId: string, mapName: CSMap | 'LIVE_VETO') {
    const team = this.getHumanTeam(ownerUid);
    const target = this.world.teams[targetTeamId];
    if (!target) throw new Error('Equipe adversária não encontrada.');
    if (target.id === team.id) throw new Error('Você não pode desafiar sua própria equipe.');
    const useLiveVeto = mapName === 'LIVE_VETO';
    if (useLiveVeto && !target.isHuman) {
      throw new Error('Map Veto ao Vivo está disponível em confrontos contra outros managers reais.');
    }
    if (!useLiveVeto && !OFFICIAL_MAPS.includes(mapName)) throw new Error('Mapa oficial inválido.');

    const now = Date.now();
    const cooldownMs = 2 * 60 * 1000;
    if (team.lastScrimAt && now - team.lastScrimAt < cooldownMs) {
      const wait = Math.ceil((cooldownMs - (now - team.lastScrimAt)) / 1000);
      throw new Error(`Aguarde ${wait}s para agendar um novo treino Scrim.`);
    }
    const alreadyPlaying = Object.values(this.world.matches).some(
      (m) =>
        m.status === 'live' &&
        (m.teamAId === team.id || m.teamBId === team.id || m.teamAId === target.id || m.teamBId === target.id)
    );
    if (alreadyPlaying) {
      throw new Error('Uma das equipes está com partida em andamento no servidor no momento.');
    }

    team.lastScrimAt = now;
    const m = this.buildMatchObject({
      tournamentId: 'scrim_network',
      tournamentName: useLiveVeto ? 'Treino Scrim · Map Veto ao Vivo' : `Treino Scrim · ${mapName}`,
      tournamentTier: 'Scrim',
      stageLabel: useLiveVeto ? 'Amistoso MD3 (Veto ao Vivo)' : 'Amistoso Tático MD1',
      format: useLiveVeto ? 'MD3' : 'MD1',
      teamAId: team.id,
      teamBId: target.id,
      scheduledAt: useLiveVeto ? now + 90_000 : now + 5000,
      forcedMap: useLiveVeto ? undefined : mapName,
    });
    this.world.matches[m.id] = m;
    if (useLiveVeto) {
      this.startLiveVeto(m, now);
    } else if (target.isHuman) {
      this.pushTeamNotification(
        target.id,
        {
          category: 'match',
          title: `Desafio de Scrim recebido de [${team.tag}] ${team.name}`,
          body: `Treino amistoso MD1 em ${mapName} começando em instantes no servidor!`,
          actionTab: 'live',
          actionMatchId: m.id,
        },
        now
      );
    }
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return m;
  }

  // ===================== ADMIN CONTROL APIS =====================

  private recordAdminLog(adminEmail: string, action: string, details: string) {
    if (!this.world.adminLogs) this.world.adminLogs = [];
    this.world.adminLogs.unshift({
      id: uid('adm'),
      adminEmail,
      action,
      details,
      timestamp: Date.now(),
    });
    if (this.world.adminLogs.length > 40) {
      this.world.adminLogs = this.world.adminLogs.slice(0, 40);
    }
  }

  public adminSendFunds(params: {
    adminEmail: string;
    teamId: string;
    amount: number;
    mode: 'add' | 'set';
    announceInNews?: boolean;
    note?: string;
  }) {
    const team = this.world.teams[params.teamId];
    if (!team) throw new Error('Equipe não encontrada.');
    const rawAmount = Math.round(Number(params.amount));
    if (!Number.isFinite(rawAmount)) {
      throw new Error('Valor financeiro inválido.');
    }
    const previousCash = team.cash;
    if (params.mode === 'set') {
      if (rawAmount < 0) throw new Error('O caixa definido não pode ser negativo.');
      team.cash = rawAmount;
    } else {
      team.cash = Math.max(0, team.cash + rawAmount);
    }
    const diff = team.cash - previousCash;

    if (params.announceInNews && diff > 0) {
      this.pushNews(
        'MERCADO',
        `Aporte Financeiro Confirmado: ${team.name} [${team.tag}] recebe $${diff.toLocaleString('pt-BR')}`,
        params.note?.trim() ||
          `A organização [${team.tag}] recebeu nova rodada de investimento administrativo e passa a operar com caixa de $${team.cash.toLocaleString('pt-BR')}.`,
        [team.id]
      );
    }

    if (team.isHuman && diff !== 0) {
      const nowTs = Date.now();
      this.pushTeamNotification(
        team.id,
        {
          category: 'club',
          title: diff > 0 ? `Fundos creditados: +$${diff.toLocaleString('pt-BR')}` : `Ajuste de caixa realizado`,
          body:
            params.note?.trim() ||
            `Novo saldo do clube: $${team.cash.toLocaleString('pt-BR')}.`,
          actionTab: 'team',
        },
        nowTs
      );
      if (diff > 0) {
        this.pushSystemMail(
          team.id,
          `Comprovante de Fundos · +$${diff.toLocaleString('pt-BR')}`,
          `A tesouraria da ApexCS creditou +$${diff.toLocaleString('pt-BR')} na conta do clube [${team.tag}] ${team.name}.${params.note?.trim() ? ` Observação: ${params.note.trim()}.` : ''} Saldo atualizado: $${team.cash.toLocaleString('pt-BR')}.`,
          nowTs
        );
      }
    }

    this.recordAdminLog(
      params.adminEmail,
      params.mode === 'set' ? 'Definir Caixa' : 'Enviar Fundos',
      `[${team.tag}] ${team.name}: ${diff >= 0 ? '+' : ''}$${diff.toLocaleString('pt-BR')} (Novo caixa: $${team.cash.toLocaleString('pt-BR')})${params.note ? ` · ${params.note}` : ''}`
    );
    this.saveNow();
    return team;
  }

  public adminUpdateTeam(params: {
    adminEmail: string;
    teamId: string;
    vrsPoints?: number;
    division?: number;
    chemistry?: number;
    fanbase?: number;
    healRoster?: boolean;
    maxHq?: boolean;
    maxStaff?: boolean;
    maxGear?: boolean;
    maxFanStore?: boolean;
    maxArena?: boolean;
    clearLoans?: boolean;
    clearDilemma?: boolean;
    renameName?: string;
    renameTag?: string;
    renameManager?: string;
    releaseToAi?: boolean;
    setAllMapMastery?: number;
  }) {
    const team = this.world.teams[params.teamId];
    if (!team) throw new Error('Equipe não encontrada.');
    const now = Date.now();
    const changes: string[] = [];

    if (params.vrsPoints !== undefined && Number.isFinite(Number(params.vrsPoints))) {
      team.vrsPoints = clamp(Math.round(Number(params.vrsPoints)), 0, 5000);
      this.recomputeVrsRanks();
      changes.push(`VRS=${team.vrsPoints} (#${team.vrsRank})`);
    }
    if (params.division !== undefined && Number.isFinite(Number(params.division))) {
      team.division = clamp(Math.round(Number(params.division)), 1, 5);
      changes.push(`Div=${team.division}`);
    }
    if (params.chemistry !== undefined && Number.isFinite(Number(params.chemistry))) {
      team.chemistry = clamp(Math.round(Number(params.chemistry)), 0, 100);
      changes.push(`Química=${team.chemistry}%`);
    }
    if (params.fanbase !== undefined && Number.isFinite(Number(params.fanbase))) {
      team.fanbase = clamp(Math.round(Number(params.fanbase)), 100, 10_000_000);
      changes.push(`Torcida=${team.fanbase.toLocaleString('pt-BR')}`);
    }
    if (params.setAllMapMastery !== undefined && Number.isFinite(Number(params.setAllMapMastery))) {
      const mVal = clamp(Math.round(Number(params.setAllMapMastery)), 50, 99);
      for (const mapName of OFFICIAL_MAPS) {
        team.mapMastery[mapName] = mVal;
      }
      changes.push(`MapPool=${mVal}%`);
    }
    if (params.maxHq) {
      team.hq = { bootcamp: 10, warRoom: 10, bioLab: 10, academyHub: 10, mediaHouse: 10 };
      changes.push('QG Nv.10');
    }
    if (params.maxStaff) {
      const maxS = STAFF_LEVEL_COSTS.length;
      team.staff = { coachLevel: maxS, analystLevel: maxS, psychologistLevel: maxS };
      changes.push(`Staff Nv.${maxS}`);
    }
    if (params.maxFanStore) {
      team.fanStore = team.fanStore ?? createDefaultFanStore(team, now);
      for (const spec of FAN_STORE_CATALOG) {
        team.fanStore.productLevels[spec.key] = spec.maxLevel;
      }
      changes.push('Loja Nv.10');
    }
    if (params.maxArena) {
      if (!team.arena) {
        team.arena = createOwnedArenaFromScratch({
          id: uid('arena'),
          name: `${team.name} Colosseum`,
          cityId: team.hqCityId || 'sao_paulo',
          seatingLevel: 15,
          now,
        });
      }
      team.arena.mode = 'owned';
      team.arena.seatingLevel = 15;
      team.arena.stageLevel = 12;
      team.arena.vipLevel = 12;
      team.arena.merchMallLevel = 12;
      team.arena.acousticsLevel = 12;
      team.arena.capacity = getArenaSeatCapacity(15);
      team.arena.weeklyUpkeep = computeArenaWeeklyUpkeep(team.arena);
      changes.push(`Arena MAX (${team.arena.capacity.toLocaleString('pt-BR')} lugares)`);
    }
    if (params.clearLoans) {
      team.loans = [];
      changes.push('Dívidas zeradas');
    }
    if (params.clearDilemma) {
      team.activeDilemma = null;
      changes.push('Dilema limpo');
    }
    if (params.renameName && params.renameName.trim().length >= 2) {
      team.name = params.renameName.trim().slice(0, 34);
      changes.push(`Nome=${team.name}`);
    }
    if (params.renameTag && params.renameTag.trim().length >= 2) {
      team.tag = params.renameTag.trim().toUpperCase().slice(0, 5);
      changes.push(`Tag=[${team.tag}]`);
    }
    if (params.renameManager && params.renameManager.trim().length >= 2) {
      team.managerName = params.renameManager.trim().slice(0, 30);
      if (team.managerId && this.world.managers?.[team.managerId]) {
        this.world.managers[team.managerId].name = team.managerName;
      }
      changes.push(`Manager=${team.managerName}`);
    }
    if (params.releaseToAi && team.isHuman) {
      team.isHuman = false;
      team.ownerUid = null;
      if (team.managerId && this.world.managers?.[team.managerId]) {
        this.world.managers[team.managerId].isHuman = false;
        this.world.managers[team.managerId].ownerUid = null;
      }
      changes.push('Liberado para IA');
    }

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (params.healRoster) {
      roster.forEach((p) => {
        p.fatigue = 0;
        p.morale = 100;
        p.injury = null;
      });
      changes.push('Elenco Curado/100% Moral');
    }
    if (params.maxGear) {
      roster.forEach((p) => {
        p.gear = {
          mouseId: 'mouse_t3',
          keyboardId: 'kb_t3',
          headsetId: 'hs_t3',
          monitorId: 'mon_t3',
        };
      });
      changes.push('Setup T3 LAN');
    }

    if (changes.length === 0) {
      throw new Error('Nenhuma alteração válida selecionada.');
    }

    this.recordAdminLog(
      params.adminEmail,
      'Editar Equipe',
      `[${team.tag}] ${team.name}: ${changes.join(', ')}`
    );
    this.saveNow();
    return { team, players: roster };
  }

  public adminUpdatePlayer(params: {
    adminEmail: string;
    playerId: string;
    boostAllBy?: number;
    heal?: boolean;
    assignToTeamId?: string | null;
    attributes?: Partial<PlayerAttributes>;
    nickname?: string;
    realName?: string;
    role?: PlayerRole;
    age?: number;
    potential?: number;
    perks?: PlayerPerkId[];
    personality?: PlayerPersonality;
    contractSeasonsLeft?: number;
    buyoutClause?: number;
    clearPreContract?: boolean;
    forcePreContractTeamId?: string | null;
  }) {
    const pl = this.world.players[params.playerId];
    if (!pl) throw new Error('Jogador não encontrado.');
    const now = Date.now();
    const changes: string[] = [];

    if (params.nickname && params.nickname.trim().length >= 2) {
      pl.nickname = params.nickname.trim().slice(0, 24);
      changes.push(`Nick=${pl.nickname}`);
    }
    if (params.realName && params.realName.trim().length >= 2) {
      pl.realName = params.realName.trim().slice(0, 40);
      changes.push(`Nome=${pl.realName}`);
    }
    if (params.role && ROLES.includes(params.role)) {
      pl.role = params.role;
      changes.push(`Função=${pl.role}`);
    }
    if (params.age !== undefined && Number.isFinite(Number(params.age))) {
      pl.age = clamp(Math.round(Number(params.age)), 16, 40);
      changes.push(`Idade=${pl.age}`);
    }
    if (params.potential !== undefined && Number.isFinite(Number(params.potential))) {
      pl.potential = clamp(Math.round(Number(params.potential)), 1, 5);
      pl.isWonderkid = pl.age <= 20 && pl.potential >= 5;
      changes.push(`Potencial=${pl.potential}★`);
    }
    if (Array.isArray(params.perks)) {
      pl.perks = params.perks.slice(0, 4);
      changes.push(`Perks=[${pl.perks.join(',')}]`);
    }
    if (params.personality) {
      pl.personality = params.personality;
      changes.push(`Personalidade=${pl.personality}`);
    }
    if (params.contractSeasonsLeft !== undefined && Number.isFinite(Number(params.contractSeasonsLeft))) {
      pl.contractSeasonsLeft = clamp(Math.round(Number(params.contractSeasonsLeft)), 1, 6);
      changes.push(`Contrato=${pl.contractSeasonsLeft} temp.`);
    }

    if (params.boostAllBy !== undefined && Number.isFinite(Number(params.boostAllBy))) {
      const delta = clamp(Math.round(Number(params.boostAllBy)), -20, 25);
      pl.attributes.aim = clamp(pl.attributes.aim + delta, 45, 99);
      pl.attributes.reflex = clamp(pl.attributes.reflex + delta, 45, 99);
      pl.attributes.gameSense = clamp(pl.attributes.gameSense + delta, 45, 99);
      pl.attributes.utility = clamp(pl.attributes.utility + delta, 45, 99);
      pl.attributes.clutch = clamp(pl.attributes.clutch + delta, 45, 99);
      changes.push(`Atributos ${delta >= 0 ? '+' : ''}${delta}`);
    }

    if (params.attributes) {
      const keys: (keyof PlayerAttributes)[] = ['aim', 'reflex', 'gameSense', 'utility', 'clutch'];
      for (const k of keys) {
        const val = params.attributes[k];
        if (val !== undefined && Number.isFinite(Number(val))) {
          pl.attributes[k] = clamp(Math.round(Number(val)), 45, 99);
        }
      }
      changes.push('Atributos editados');
    }

    refreshPlayerValuation(pl);

    if (params.buyoutClause !== undefined && Number.isFinite(Number(params.buyoutClause))) {
      const rawBuyout = Math.round(Number(params.buyoutClause));
      if (rawBuyout <= 0) {
        pl.customBuyoutLocked = false;
        pl.buyoutClause = computeBuyoutClause(pl);
        changes.push(`Multa=Auto ($${pl.buyoutClause.toLocaleString('pt-BR')})`);
      } else {
        pl.buyoutClause = clamp(rawBuyout, 10_000, 1_000_000_000);
        pl.customBuyoutLocked = true;
        changes.push(`Multa=$${pl.buyoutClause.toLocaleString('pt-BR')}`);
      }
    }

    if (params.clearPreContract) {
      pl.preContractTeamId = null;
      pl.preContractTeamTag = null;
      pl.preContractSignedAt = undefined;
      pl.preContractSalary = undefined;
      pl.preContractSigningBonus = undefined;
      changes.push('Pré-contrato cancelado');
    } else if (params.forcePreContractTeamId) {
      const dest = this.world.teams[params.forcePreContractTeamId];
      if (!dest) throw new Error('Clube destino de pré-contrato não encontrado.');
      pl.contractSeasonsLeft = 1;
      pl.preContractTeamId = dest.id;
      pl.preContractTeamTag = dest.tag;
      pl.preContractSignedAt = now;
      pl.preContractSalary = Math.round(pl.salary * 1.12);
      changes.push(`Pré-contrato → [${dest.tag}]`);
    }

    if (params.heal) {
      pl.fatigue = 0;
      pl.morale = 100;
      pl.injury = null;
      changes.push('Curado');
    }

    if (params.assignToTeamId !== undefined) {
      if (params.assignToTeamId === null || params.assignToTeamId === '') {
        pl.teamId = null;
        pl.isStarter = false;
        pl.listedForTransfer = false;
        changes.push('Movido p/ Free Agent');
      } else {
        const target = this.world.teams[params.assignToTeamId];
        if (!target) throw new Error('Equipe destino não encontrada.');
        const targetRoster = Object.values(this.world.players).filter(
          (p) => p.teamId === target.id && p.id !== pl.id
        );
        if (targetRoster.length >= MAX_ROSTER_SIZE) {
          throw new Error(`${target.tag} já possui ${MAX_ROSTER_SIZE} jogadores. Dispense ou transfira um reserva antes.`);
        }
        pl.teamId = target.id;
        pl.isStarter = targetRoster.filter((p) => p.isStarter).length < 5;
        pl.listedForTransfer = false;
        pl.isAcademy = false;
        changes.push(`Transferido p/ [${target.tag}]`);
      }
    }

    this.recordAdminLog(
      params.adminEmail,
      'Editar Jogador',
      `${pl.nickname} (${pl.overall} OVR): ${changes.join(', ') || 'Atualizado'}`
    );
    this.saveNow();
    return pl;
  }

  public adminCreateAuction(params: {
    adminEmail: string;
    baseOvr: number;
    role: PlayerRole;
    startBid: number;
    durationMinutes: number;
    nickname?: string;
  }) {
    const now = Date.now();
    const ovr = clamp(Math.round(Number(params.baseOvr) || 86), 65, 96);
    const validRole: PlayerRole = ROLES.includes(params.role) ? params.role : 'AWPer';
    const durationMin = clamp(Math.round(Number(params.durationMinutes) || 15), 2, 120);

    const star = createPlayer({
      baseOvr: ovr,
      role: validRole,
      teamId: null,
      isStarter: false,
      age: randInt(19, 25),
    });
    if (params.nickname && params.nickname.trim().length >= 2) {
      star.nickname = params.nickname.trim().slice(0, 24);
    }
    star.gear = {
      mouseId: 'mouse_t3',
      keyboardId: 'kb_t3',
      headsetId: 'hs_t2',
      monitorId: 'mon_t3',
    };

    const startBid = Math.max(5000, Math.round(Number(params.startBid) || star.marketValue));
    const auc: PlayerAuction = {
      id: uid('auc'),
      player: star,
      currentBid: startBid,
      minNextBid: startBid,
      highestBidderTeamId: null,
      highestBidderTag: null,
      startedAt: now,
      endsAt: now + durationMin * 60 * 1000,
      status: 'active',
      bidCount: 0,
    };
    if (!this.world.auctions) this.world.auctions = [];
    this.world.auctions.unshift(auc);

    this.pushNews(
      'MERCADO',
      `LEILÃO ESPECIAL ADM: ${star.nickname} (${star.overall} OVR · ${star.role}) entra no mercado!`,
      `Lance inicial de $${startBid.toLocaleString('pt-BR')} por ${durationMin} minutos com setup Pro/LAN equipado.`,
      []
    );
    this.recordAdminLog(
      params.adminEmail,
      'Criar Leilão',
      `${star.nickname} (${star.overall} OVR ${validRole}) · Inicial $${startBid.toLocaleString('pt-BR')} · ${durationMin}m`
    );
    this.saveNow();
    return auc;
  }

  public adminSpawnTournament(
    adminEmail: string,
    tier: 'Open' | 'Contender' | 'Brawl' | 'Showdown' | 'Premier' | 'Regional' | 'Masters' | 'RMR' | 'Major',
    startNow: boolean
  ) {
    const now = Date.now();
    const scheduledAt = startNow ? now : now + 2 * 60 * 1000;

    if (tier === 'Open' || tier === 'Contender' || tier === 'Brawl' || tier === 'Showdown' || tier === 'Premier') {
      this.spawnDivisionSingleTournament(tier, scheduledAt, startNow);
    } else if (tier === 'Regional') {
      this.spawnSeasonRegionalCups(scheduledAt, startNow, now);
    } else if (tier === 'Masters') {
      this.spawnShowdownOrMasters('Masters', scheduledAt, startNow);
    } else if (tier === 'RMR') {
      this.spawnRmrPlayInSwiss(scheduledAt, startNow, now, ' ADM');
    } else if (tier === 'Major') {
      const slots = this.computeRegionalMajorAndRmrSlots();
      const top4FromRmr = slots.rmrIds.slice(0, 4);
      this.world.majorDirector.scheduledAt = scheduledAt;
      this.launchMajorAfterRmr(top4FromRmr, now);
    } else {
      throw new Error('Tier de campeonato inválido.');
    }

    this.recordAdminLog(
      adminEmail,
      'Criar Torneio',
      `Tier ${tier} (${startNow ? 'Início Imediato' : 'Inscrições Abertas / Em Breve'})`
    );
    this.saveNow();
  }

  public adminControlMatch(
    adminEmail: string,
    matchId: string,
    action: 'start_now' | 'advance_round' | 'finish_now'
  ) {
    const match = this.world.matches[matchId];
    if (!match) throw new Error('Partida não encontrada.');
    const now = Date.now();

    if (match.status === 'finished') {
      throw new Error('Esta partida já foi encerrada.');
    }

    if (action === 'start_now') {
      if (match.status === 'scheduled') {
        this.syncMatchPlayerStats(match);
        match.status = 'live';
        match.startedAt = now;
        match.lastRoundAt = now - this.getRoundDurationMs() + 3000;
        if (match.maps[0]) match.maps[0].status = 'live';
      }
    } else if (action === 'advance_round') {
      if (match.status === 'scheduled') {
        this.syncMatchPlayerStats(match);
        match.status = 'live';
        match.startedAt = now;
        if (match.maps[0]) match.maps[0].status = 'live';
      }
      if (match.status === 'live') {
        this.simulateSingleRound(match, now);
      }
    } else if (action === 'finish_now') {
      if (match.status === 'scheduled') {
        this.syncMatchPlayerStats(match);
        match.status = 'live';
        match.startedAt = now;
        if (match.maps[0]) match.maps[0].status = 'live';
      }
      let safety = 0;
      const stepMs = this.getRoundDurationMs();
      while (match.status === 'live' && safety < 180) {
        this.simulateSingleRound(match, now + safety * stepMs);
        safety++;
      }
    } else {
      throw new Error('Ação de partida inválida.');
    }

    const tA = this.world.teams[match.teamAId]?.tag ?? match.teamAId;
    const tB = this.world.teams[match.teamBId]?.tag ?? match.teamBId;
    this.recordAdminLog(adminEmail, `Partida (${action})`, `${tA} vs ${tB} (${match.tournamentName})`);
    this.saveNow();
    return match;
  }

  public adminWorldAction(
    adminEmail: string,
    action:
      | 'trigger_season_rollover'
      | 'spawn_free_agents'
      | 'heal_all_world'
      | 'publish_news'
      | 'reset_vrs_ranking',
    payload?: { headline?: string; body?: string; category?: NewsItem['category'] }
  ) {
    const now = Date.now();
    if (action === 'trigger_season_rollover') {
      this.rolloverWeeklySeason(now);
      this.recordAdminLog(adminEmail, 'Virada de Temporada', `Temporada ${this.world.seasonNumber} iniciada via ADM`);
      return { ok: true, seasonNumber: this.world.seasonNumber };
    }

    if (action === 'reset_vrs_ranking') {
      const teams = Object.values(this.world.teams);
      for (const team of teams) {
        team.vrsPoints = 0;
        team.vrsDelta = 0;
        team.vrsHistory = [0];
      }
      this.recomputeVrsRanks();
      this.pushNews(
        'RANKING',
        'Ranking Mundial VRS zerado oficialmente para todos os 80 clubes',
        'Todas as organizações começam zeradas com 0 pontos VRS. A corrida pelas vagas diretas no Masters e no Major recomeça do zero.',
        [],
        now
      );
      this.recordAdminLog(
        adminEmail,
        'Zerar Ranking VRS',
        `${teams.length} clubes zerados para 0 pts VRS`
      );
      this.saveNow();
      return { ok: true, teamsReset: teams.length };
    }

    if (action === 'spawn_free_agents') {
      for (let i = 0; i < 8; i++) {
        const pl = createPlayer({
          baseOvr: randInt(74, 88),
          role: pick(ROLES),
          teamId: null,
          isStarter: false,
          age: randInt(18, 25),
        });
        this.world.players[pl.id] = pl;
      }
      this.pushNews(
        'MERCADO',
        'Nova safra de 8 Agentes Livres de alto nível chega ao mercado!',
        'Novos talentos entre 74 e 88 OVR estão disponíveis para contratação imediata no Mercado de Transferências.',
        []
      );
      this.recordAdminLog(adminEmail, 'Gerar Agentes Livres', '8 novos Free Agents (74–88 OVR) adicionados');
      this.saveNow();
      return { ok: true };
    }

    if (action === 'heal_all_world') {
      let healed = 0;
      for (const pl of Object.values(this.world.players)) {
        if (pl.injury || pl.fatigue > 0) healed++;
        pl.injury = null;
        pl.fatigue = 0;
        pl.morale = Math.max(pl.morale, 85);
      }
      this.recordAdminLog(adminEmail, 'Recuperação Global', `Fadiga zerada e lesões curadas (${healed} atletas)`);
      this.saveNow();
      return { ok: true, healed };
    }

    if (action === 'publish_news') {
      const headline = payload?.headline?.trim();
      const body = payload?.body?.trim();
      if (!headline || headline.length < 4 || !body || body.length < 6) {
        throw new Error('Informe título e corpo da notícia oficial.');
      }
      const cat: NewsItem['category'] =
        payload?.category && ['MAJOR', 'ZEBRA', 'MERCADO', 'RANKING', 'TEMPORADA'].includes(payload.category)
          ? payload.category
          : 'TEMPORADA';
      this.pushNews(cat, headline.slice(0, 120), body.slice(0, 500), [], now);
      this.recordAdminLog(adminEmail, 'Publicar Notícia', headline.slice(0, 80));
      this.saveNow();
      return { ok: true };
    }

    throw new Error('Ação administrativa desconhecida.');
  }

  // ===================== NOTIFICATIONS, DIRECT INBOX & DAILY MISSIONS =====================

  public findTeamIdByOwnerUid(ownerUid: string): string | null {
    const team = Object.values(this.world.teams).find((t) => t.ownerUid === ownerUid);
    return team?.id ?? null;
  }

  private getPreviousBrtDateKey(nowMs: number): string {
    return getBrtParts(nowMs - 24 * 60 * 60 * 1000).dateKey;
  }

  private buildFreshDailyMissions(): DailyMissionItem[] {
    return [
      {
        id: 'train_once',
        title: 'Sessão de Treinamento',
        description: 'Execute 1 sessão de treino ou bootcamp no painel Táticas & Treino.',
        progress: 0,
        target: 1,
        claimed: false,
        rewardCash: 22000,
        rewardFatigue: -8,
        rewardSummary: '+$22.000 · -8% Fadiga',
      },
      {
        id: 'club_action',
        title: 'Gestão Ativa do Clube',
        description: 'Faça 1 ajuste hoje (tática, QG, staff, mercado, leilão, base, loja ou Scrim).',
        progress: 0,
        target: 1,
        claimed: false,
        rewardCash: 20000,
        rewardChemistry: 3,
        rewardSummary: '+$20.000 · +3% Entrosamento',
      },
      {
        id: 'play_matches',
        title: 'Ritmo Competitivo',
        description: 'Dispute 3 partidas oficiais no servidor hoje.',
        progress: 0,
        target: 3,
        claimed: false,
        rewardCash: 30000,
        rewardMorale: 5,
        rewardSummary: '+$30.000 · +5% Moral',
      },
      {
        id: 'win_official',
        title: 'Vitórias no Circuito',
        description: 'Vença 2 partidas oficiais hoje em qualquer torneio ou divisão.',
        progress: 0,
        target: 2,
        claimed: false,
        rewardCash: 35000,
        rewardVrs: 4,
        rewardSummary: '+$35.000 · +4 pts VRS',
      },
    ];
  }

  private ensureTeamDailyActivity(teamId: string, now = Date.now()): TeamDailyActivityState {
    if (!this.world.dailyActivityByTeam) this.world.dailyActivityByTeam = {};
    const todayKey = getBrtParts(now).dateKey;
    const yesterdayKey = this.getPreviousBrtDateKey(now);
    const existing = this.world.dailyActivityByTeam[teamId];

    if (!existing) {
      const fresh: TeamDailyActivityState = {
        dateKey: todayKey,
        checkInStreak: 0,
        lastCheckInDateKey: null,
        checkedInToday: false,
        missions: this.buildFreshDailyMissions(),
        allCompletedClaimed: false,
        allCompletedRewardCash: 55000,
        allCompletedRewardSummary: '+$55.000 · +3% Entrosamento · +6 pts VRS',
        totalCheckIns: 0,
      };
      this.world.dailyActivityByTeam[teamId] = fresh;
      return fresh;
    }

    if (existing.dateKey !== todayKey) {
      const keepStreak = existing.lastCheckInDateKey === yesterdayKey;
      existing.dateKey = todayKey;
      existing.checkedInToday = existing.lastCheckInDateKey === todayKey;
      if (!keepStreak && !existing.checkedInToday) {
        existing.checkInStreak = 0;
      } else if (existing.checkInStreak >= 7 && !existing.checkedInToday) {
        existing.checkInStreak = 0;
      }
      existing.missions = this.buildFreshDailyMissions();
      existing.allCompletedClaimed = false;
      this.dirty = true;
    }

    return existing;
  }

  private getClaimableMissionsCount(teamId: string, now = Date.now()): number {
    const act = this.ensureTeamDailyActivity(teamId, now);
    let count = 0;
    if (!act.checkedInToday) count += 1;
    for (const m of act.missions) {
      if (m.progress >= m.target && !m.claimed) count += 1;
    }
    const allDone = act.missions.every((m) => m.progress >= m.target);
    if (allDone && !act.allCompletedClaimed) count += 1;
    return count;
  }

  private getUnreadNotificationsCount(teamId: string): number {
    const list = this.world.notificationsByTeam?.[teamId] ?? [];
    return list.reduce((acc, n) => acc + (n.read ? 0 : 1), 0);
  }

  private getUnreadMessagesCount(teamId: string): number {
    const all = this.world.directMessages ?? [];
    return all.reduce((acc, m) => acc + (m.recipientTeamId === teamId && m.readAt === null ? 1 : 0), 0);
  }

  private pushTeamNotification(
    teamId: string,
    payload: {
      category: NotificationCategory;
      title: string;
      body: string;
      actionTab?: TeamNotification['actionTab'];
      actionMatchId?: string;
      actionPeerTeamId?: string;
      actionOpenMissions?: boolean;
    },
    now = Date.now()
  ) {
    const team = this.world.teams[teamId];
    if (!team || !team.isHuman) return;
    if (!this.world.notificationsByTeam) this.world.notificationsByTeam = {};
    if (!Array.isArray(this.world.notificationsByTeam[teamId])) {
      this.world.notificationsByTeam[teamId] = [];
    }

    const notif: TeamNotification = {
      id: uid('ntf'),
      teamId,
      category: payload.category,
      title: payload.title.slice(0, 110),
      body: payload.body.slice(0, 280),
      createdAt: now,
      read: false,
      actionTab: payload.actionTab,
      actionMatchId: payload.actionMatchId,
      actionPeerTeamId: payload.actionPeerTeamId,
      actionOpenMissions: payload.actionOpenMissions,
    };

    this.world.notificationsByTeam[teamId].unshift(notif);
    if (this.world.notificationsByTeam[teamId].length > 60) {
      this.world.notificationsByTeam[teamId] = this.world.notificationsByTeam[teamId].slice(0, 60);
    }
    this.dirty = true;

    realtimeHub.sendToTeam(teamId, {
      type: 'notification:new',
      notification: notif,
      unreadNotificationsCount: this.getUnreadNotificationsCount(teamId),
    });
  }

  private pushSystemMail(recipientTeamId: string, subject: string, body: string, now = Date.now()) {
    const team = this.world.teams[recipientTeamId];
    if (!team || !team.isHuman) return;
    if (!Array.isArray(this.world.directMessages)) this.world.directMessages = [];

    const msg: DirectMessage = {
      id: uid('msg'),
      senderTeamId: 'SYSTEM',
      senderName: 'Diretoria ApexCS',
      senderTag: 'LIGA',
      recipientTeamId,
      subject: subject.slice(0, 120),
      body: body.slice(0, 800),
      createdAt: now,
      readAt: null,
    };

    this.world.directMessages.push(msg);
    if (this.world.directMessages.length > 1500) {
      this.world.directMessages = this.world.directMessages.slice(-1500);
    }
    this.dirty = true;

    realtimeHub.sendToTeam(recipientTeamId, {
      type: 'message:new',
      message: msg,
      unreadMessagesCount: this.getUnreadMessagesCount(recipientTeamId),
    });
  }

  private sendWelcomeMessagesForHumanClub(team: Team, now: number) {
    this.pushTeamNotification(
      team.id,
      {
        category: 'club',
        title: `Bem-vindo à Liga ApexCS, ${team.managerName}!`,
        body: `Seu clube [${team.tag}] ${team.name} estreou na Divisão 5 com $185.000. Faça seu Check-in Diário para ganhar um bônus imediato!`,
        actionOpenMissions: true,
      },
      now
    );
    this.pushSystemMail(
      team.id,
      `Bem-vindo ao Circuito Global ApexCS`,
      `Olá ${team.managerName}! Sua organização [${team.tag}] ${team.name} está oficialmente registrada na Divisão 5.\n\nDicas rápidas:\n1) Resgate seu Check-in Diário e acompanhe suas 4 Missões Diárias.\n2) Ajuste suas táticas e faça treinos na aba Meu Time.\n3) Use esta Caixa de Mensagens para conversar diretamente com outros managers reais da liga!`,
      now
    );
  }

  private recordDailyMissionProgress(
    teamId: string,
    metric: DailyMissionMetric,
    delta: number,
    now = Date.now()
  ) {
    const team = this.world.teams[teamId];
    if (!team || !team.isHuman || delta <= 0) return;
    const act = this.ensureTeamDailyActivity(teamId, now);
    const mission = act.missions.find((m) => m.id === metric);
    if (!mission || mission.progress >= mission.target) return;

    const prev = mission.progress;
    mission.progress = Math.min(mission.target, mission.progress + delta);
    if (mission.progress === prev) return;
    this.dirty = true;

    if (prev < mission.target && mission.progress >= mission.target) {
      this.pushTeamNotification(
        teamId,
        {
          category: 'mission',
          title: `Missão concluída: ${mission.title}`,
          body: `Recompensa pronta para resgate (${mission.rewardSummary}). Abra o painel de Missões Diárias!`,
          actionOpenMissions: true,
        },
        now
      );
    }

    realtimeHub.sendToTeam(teamId, {
      type: 'mission:updated',
      activity: act,
      claimableMissionsCount: this.getClaimableMissionsCount(teamId, now),
    });
  }

  public getTeamNotifications(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const list = this.world.notificationsByTeam?.[team.id] ?? [];
    return {
      notifications: list,
      unreadCount: this.getUnreadNotificationsCount(team.id),
    };
  }

  public markNotificationsRead(ownerUid: string, notificationId?: string) {
    const team = this.getHumanTeam(ownerUid);
    const list = this.world.notificationsByTeam?.[team.id] ?? [];
    let changed = false;
    for (const item of list) {
      if (!notificationId || item.id === notificationId) {
        if (!item.read) {
          item.read = true;
          changed = true;
        }
      }
    }
    if (changed) this.saveNow();
    return {
      notifications: list,
      unreadCount: this.getUnreadNotificationsCount(team.id),
    };
  }

  public clearReadNotifications(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    if (!this.world.notificationsByTeam) this.world.notificationsByTeam = {};
    const list = this.world.notificationsByTeam[team.id] ?? [];
    const remaining = list.filter((n) => !n.read);
    this.world.notificationsByTeam[team.id] = remaining;
    this.saveNow();
    return {
      notifications: remaining,
      unreadCount: this.getUnreadNotificationsCount(team.id),
    };
  }

  public getInboxState(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const all = this.world.directMessages ?? [];
    const myMessages = all
      .filter((m) => m.senderTeamId === team.id || m.recipientTeamId === team.id)
      .sort((a, b) => a.createdAt - b.createdAt);

    const humanClubs = Object.values(this.world.teams)
      .filter((t) => t.isHuman && t.id !== team.id)
      .sort((a, b) => a.vrsRank - b.vrsRank)
      .map((t) => ({
        id: t.id,
        name: t.name,
        tag: t.tag,
        managerName: t.managerName,
        division: t.division,
        vrsRank: t.vrsRank,
        region: t.region,
        primaryColor: t.primaryColor,
        secondaryColor: t.secondaryColor,
        emblemStyle: t.emblemStyle,
      }));

    return {
      myTeamId: team.id,
      messages: myMessages,
      humanClubs,
      onlineTeamIds: realtimeHub.getOnlineTeamIds(),
      unreadMessagesCount: this.getUnreadMessagesCount(team.id),
    };
  }

  public sendDirectMessage(ownerUid: string, recipientTeamId: string, rawBody: string) {
    const sender = this.getHumanTeam(ownerUid);
    const recipient = this.world.teams[recipientTeamId];
    if (!recipient) throw new Error('Clube destinatário não encontrado.');
    if (recipient.id === sender.id) throw new Error('Você não pode enviar mensagem para o próprio clube.');
    if (!recipient.isHuman) {
      throw new Error('Mensagens diretas estão disponíveis apenas entre managers reais.');
    }

    const cleanBody = rawBody
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
    if (!cleanBody || cleanBody.length < 1) {
      throw new Error('Escreva uma mensagem antes de enviar.');
    }
    if (cleanBody.length > 600) {
      throw new Error('Mensagem excede o limite máximo de 600 caracteres.');
    }

    const now = Date.now();
    const recent = (this.messageRateWindow.get(sender.id) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length > 0 && now - recent[recent.length - 1] < 1000) {
      throw new Error('Aguarde um instante antes de enviar outra mensagem.');
    }
    if (recent.length >= 25) {
      throw new Error('Limite temporário de envio atingido (25 mensagens/min). Aguarde alguns segundos.');
    }
    recent.push(now);
    this.messageRateWindow.set(sender.id, recent);

    if (!Array.isArray(this.world.directMessages)) this.world.directMessages = [];
    const msg: DirectMessage = {
      id: uid('msg'),
      senderTeamId: sender.id,
      senderName: sender.managerName,
      senderTag: sender.tag,
      recipientTeamId: recipient.id,
      body: cleanBody,
      createdAt: now,
      readAt: null,
    };

    this.world.directMessages.push(msg);
    if (this.world.directMessages.length > 1500) {
      this.world.directMessages = this.world.directMessages.slice(-1500);
    }
    this.saveNow();

    realtimeHub.sendToTeam(recipient.id, {
      type: 'message:new',
      message: msg,
      unreadMessagesCount: this.getUnreadMessagesCount(recipient.id),
    });
    realtimeHub.sendToTeam(sender.id, {
      type: 'message:new',
      message: msg,
      unreadMessagesCount: this.getUnreadMessagesCount(sender.id),
    });

    return { message: msg };
  }

  public markMessagesRead(ownerUid: string, peerTeamId: string) {
    const team = this.getHumanTeam(ownerUid);
    const all = this.world.directMessages ?? [];
    const now = Date.now();
    let changed = false;
    for (const m of all) {
      if (m.recipientTeamId === team.id && m.senderTeamId === peerTeamId && m.readAt === null) {
        m.readAt = now;
        changed = true;
      }
    }
    if (changed) this.saveNow();
    return {
      unreadMessagesCount: this.getUnreadMessagesCount(team.id),
    };
  }

  public adminSendOfficialMail(
    adminEmail: string,
    targetTeamId: string | 'ALL',
    subject: string,
    body: string
  ) {
    const cleanSubject = subject.trim().slice(0, 120);
    const cleanBody = body.trim().slice(0, 800);
    if (cleanSubject.length < 2 || cleanBody.length < 4) {
      throw new Error('Informe assunto e mensagem válidos.');
    }
    const now = Date.now();
    const targets =
      targetTeamId === 'ALL'
        ? Object.values(this.world.teams).filter((t) => t.isHuman)
        : [this.world.teams[targetTeamId]].filter((t): t is Team => Boolean(t && t.isHuman));
    if (targets.length === 0) {
      throw new Error('Nenhum manager real encontrado para envio.');
    }
    for (const target of targets) {
      this.pushSystemMail(target.id, cleanSubject, cleanBody, now);
    }
    this.recordAdminLog(
      adminEmail,
      'Correio Oficial',
      `Enviado para ${targetTeamId === 'ALL' ? `${targets.length} managers` : `[${targets[0].tag}]`}: ${cleanSubject}`
    );
    this.saveNow();
    return { ok: true, sentCount: targets.length };
  }

  public getDailyActivity(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const activity = this.ensureTeamDailyActivity(team.id, now);
    return {
      activity,
      claimableCount: this.getClaimableMissionsCount(team.id, now),
    };
  }

  public claimDailyCheckIn(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const act = this.ensureTeamDailyActivity(team.id, now);
    if (act.checkedInToday) {
      throw new Error('Você já resgatou o Check-in Diário hoje. Volte após 00:00 BRT!');
    }

    const nextDay = act.checkInStreak >= 7 ? 1 : act.checkInStreak + 1;
    const reward = DAILY_CHECKIN_REWARDS.find((r) => r.day === nextDay) ?? DAILY_CHECKIN_REWARDS[0];

    act.checkInStreak = nextDay;
    act.lastCheckInDateKey = act.dateKey;
    act.checkedInToday = true;
    act.totalCheckIns += 1;

    team.cash += reward.cash;
    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (reward.moraleDelta) {
      for (const pl of roster) {
        pl.morale = clamp(pl.morale + reward.moraleDelta, 20, 100);
      }
    }
    if (reward.fatigueDelta) {
      for (const pl of roster) {
        pl.fatigue = clamp(pl.fatigue + reward.fatigueDelta, 0, 100);
      }
    }
    if (reward.chemistryDelta) {
      team.chemistry = clamp(team.chemistry + reward.chemistryDelta, 0, 100);
    }
    if (reward.mapMasteryDelta) {
      const mFocus = team.tactics.mapFocus;
      team.mapMastery[mFocus] = clamp((team.mapMastery[mFocus] ?? 65) + reward.mapMasteryDelta, 50, 99);
    }

    let bonusGearSpec: PeripheralSpec | null = null;
    if (reward.freeCrateId) {
      const crate = GEAR_CRATE_CATALOG.find((c) => c.id === reward.freeCrateId);
      if (crate) {
        if (!Array.isArray(team.gearInventory)) team.gearInventory = [];
        if (team.gearInventory.length < 60) {
          const roll = crypto.randomInt(0, 100);
          let cumulative = 0;
          let rolledTier: 1 | 2 | 3 | 4 | 5 = crate.level;
          for (const tier of [1, 2, 3, 4, 5] as const) {
            cumulative += crate.odds[tier] ?? 0;
            if (roll < cumulative) {
              rolledTier = tier;
              break;
            }
          }
          const candidates = PERIPHERAL_CATALOG.filter((p) => p.tier === rolledTier);
          if (candidates.length > 0) {
            const wonSpec = candidates[crypto.randomInt(0, candidates.length)];
            bonusGearSpec = wonSpec;
            team.gearInventory.unshift({
              uid: uid('gear'),
              specId: wonSpec.id,
              acquiredAt: now,
              sourceCrateLevel: crate.level,
            });
          }
        }
      }
    }

    this.saveNow();
    const claimableCount = this.getClaimableMissionsCount(team.id, now);
    realtimeHub.sendToTeam(team.id, {
      type: 'mission:updated',
      activity: act,
      claimableMissionsCount: claimableCount,
    });

    return {
      team,
      activity: act,
      reward,
      bonusGearSpec,
      claimableCount,
    };
  }

  public claimDailyMission(ownerUid: string, missionId: DailyMissionMetric) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const act = this.ensureTeamDailyActivity(team.id, now);
    const mission = act.missions.find((m) => m.id === missionId);
    if (!mission) throw new Error('Missão diária não encontrada.');
    if (mission.claimed) throw new Error('Esta recompensa já foi resgatada hoje.');
    if (mission.progress < mission.target) {
      throw new Error(`Progresso insuficiente (${mission.progress}/${mission.target}).`);
    }

    mission.claimed = true;
    team.cash += mission.rewardCash;
    if (mission.rewardVrs) {
      team.vrsPoints += mission.rewardVrs;
      team.vrsDelta = mission.rewardVrs;
      this.recomputeVrsRanks();
    }
    if (mission.rewardChemistry) {
      team.chemistry = clamp(team.chemistry + mission.rewardChemistry, 0, 100);
    }
    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (mission.rewardMorale) {
      for (const pl of roster) {
        pl.morale = clamp(pl.morale + mission.rewardMorale, 20, 100);
      }
    }
    if (mission.rewardFatigue) {
      for (const pl of roster) {
        pl.fatigue = clamp(pl.fatigue + mission.rewardFatigue, 0, 100);
      }
    }

    this.saveNow();
    const claimableCount = this.getClaimableMissionsCount(team.id, now);
    realtimeHub.sendToTeam(team.id, {
      type: 'mission:updated',
      activity: act,
      claimableMissionsCount: claimableCount,
    });

    return {
      team,
      activity: act,
      mission,
      claimableCount,
    };
  }

  public claimAllDailyMissionsBonus(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const act = this.ensureTeamDailyActivity(team.id, now);
    if (act.allCompletedClaimed) {
      throw new Error('O Baú de Atividade Diária já foi resgatado hoje.');
    }
    const allDone = act.missions.every((m) => m.progress >= m.target);
    if (!allDone) {
      throw new Error('Conclua todas as 4 missões diárias para abrir o Baú de Atividade.');
    }

    act.allCompletedClaimed = true;
    team.cash += act.allCompletedRewardCash;
    team.chemistry = clamp(team.chemistry + 3, 0, 100);
    team.vrsPoints += 6;
    team.vrsDelta = 6;
    this.recomputeVrsRanks();

    this.saveNow();
    const claimableCount = this.getClaimableMissionsCount(team.id, now);
    realtimeHub.sendToTeam(team.id, {
      type: 'mission:updated',
      activity: act,
      claimableMissionsCount: claimableCount,
    });

    return {
      team,
      activity: act,
      claimableCount,
    };
  }

  // ===================== JERSEY, DILEMMAS, CONTRACTS, BUYOUTS & LIVE VETO APIS =====================

  public updateTeamJersey(
    ownerUid: string,
    payload: {
      pattern: JerseyPattern;
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      collarColor: string;
      sponsorText?: string;
    }
  ) {
    const team = this.getHumanTeam(ownerUid);
    const validPatterns: JerseyPattern[] = ['classic', 'stripes', 'chevron', 'diagonal', 'split', 'gradient'];
    if (!validPatterns.includes(payload.pattern)) {
      throw new Error('Modelo de camisa inválido.');
    }
    const hexRe = /^#[0-9A-Fa-f]{6}$/;
    if (
      !hexRe.test(payload.primaryColor) ||
      !hexRe.test(payload.secondaryColor) ||
      !hexRe.test(payload.accentColor) ||
      !hexRe.test(payload.collarColor)
    ) {
      throw new Error('Cor de camisa inválida.');
    }
    const cleanSponsor =
      typeof payload.sponsorText === 'string'
        ? payload.sponsorText.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 22)
        : '';

    const jersey: TeamJersey = {
      pattern: payload.pattern,
      primaryColor: payload.primaryColor,
      secondaryColor: payload.secondaryColor,
      accentColor: payload.accentColor,
      collarColor: payload.collarColor,
      sponsorText: cleanSponsor || undefined,
    };
    team.jersey = jersey;
    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return { team };
  }

  public resolveManagerDilemma(ownerUid: string, dilemmaId: string, choiceId: string) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const dilemma = team.activeDilemma;
    if (!dilemma || dilemma.id !== dilemmaId) {
      throw new Error('Este dilema de bastidores já foi resolvido ou expirou.');
    }
    const choice = dilemma.choices.find((c) => c.id === choiceId);
    if (!choice) {
      throw new Error('Opção de decisão inválida.');
    }
    if (choice.cashDelta && choice.cashDelta < 0 && team.cash < Math.abs(choice.cashDelta)) {
      throw new Error('Saldo em caixa insuficiente para custear esta decisão.');
    }

    // Apply all deltas atomically
    if (choice.cashDelta) {
      team.cash = Math.max(0, team.cash + choice.cashDelta);
    }
    if (choice.fanbaseDelta) {
      team.fanbase = Math.max(500, Math.min(2_500_000, (team.fanbase ?? 1800) + choice.fanbaseDelta));
    }
    if (choice.chemistryDelta) {
      team.chemistry = clamp(team.chemistry + choice.chemistryDelta, 0, 100);
    }
    if (choice.mapMasteryDelta) {
      const mFocus = team.tactics.mapFocus;
      team.mapMastery[mFocus] = clamp((team.mapMastery[mFocus] ?? 65) + choice.mapMasteryDelta, 50, 99);
    }
    if (choice.vrsDelta) {
      team.vrsPoints = Math.max(0, team.vrsPoints + choice.vrsDelta);
      team.vrsDelta = choice.vrsDelta;
      this.recomputeVrsRanks();
    }

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (choice.moraleDelta) {
      for (const pl of roster) {
        pl.morale = clamp(pl.morale + choice.moraleDelta, 20, 100);
      }
    }
    if (choice.fatigueDelta) {
      for (const pl of roster) {
        pl.fatigue = clamp(pl.fatigue + choice.fatigueDelta, 0, 100);
      }
    }

    // If this was a Millionaire Investor offer and the manager accepted cash, record InvestorBacking & publish News!
    if (dilemma.category === 'Investidor' && (choice.cashDelta ?? 0) >= 500_000) {
      const invName = dilemma.title.replace(/^Proposta de Aporte:\s*/i, '').trim() || 'Fundo de Esports';
      team.investorBacking = {
        investorName: invName,
        sector: 'Aporte Estratégico',
        amountInvested: choice.cashDelta!,
        investedAt: now,
        seasonNumber: this.world.seasonNumber,
      };
      this.pushNews(
        'MERCADO',
        `APORTE MILIONÁRIO! ${invName} investe $${((choice.cashDelta ?? 0) / 1_000_000).toFixed(2)}M na ${team.name} [${team.tag}]`,
        `A organização gerenciada por ${team.managerName} fechou acordo de investimento para acelerar o projeto competitivo.`,
        [team.id],
        now
      );
    }

    team.activeDilemma = null;
    team.lastDilemmaAt = now;
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();

    return {
      team,
      resolvedTitle: dilemma.title,
      chosenLabel: choice.label,
      effectPreview: choice.effectPreview,
    };
  }

  public renewPlayerContract(
    ownerUid: string,
    playerId: string,
    tier: 'standard' | 'protected' | 'armored',
    customBuyoutClause?: number
  ) {
    const team = this.getHumanTeam(ownerUid);
    const player = this.world.players[playerId];
    if (!player || player.teamId !== team.id) {
      throw new Error('Jogador não encontrado no seu elenco.');
    }

    const cfg =
      tier === 'armored'
        ? { seasonsAdd: 3, buyoutMult: 1.55, salaryMult: 1.22, bonusFactor: 0.2 }
        : tier === 'protected'
        ? { seasonsAdd: 2, buyoutMult: 1.25, salaryMult: 1.1, bonusFactor: 0.12 }
        : { seasonsAdd: 2, buyoutMult: 1.0, salaryMult: 1.03, bonusFactor: 0.06 };

    const signingBonus = Math.max(12_000, Math.round((player.marketValue * cfg.bonusFactor) / 1000) * 1000);
    if (team.cash < signingBonus) {
      throw new Error(`Saldo insuficiente. Luvas de renovação: $${signingBonus.toLocaleString('pt-BR')}.`);
    }

    if (player.preContractTeamId) {
      throw new Error(
        `${player.nickname} já assinou pré-contrato com [${player.preContractTeamTag ?? 'outro clube'}] e não pode mais renovar.`
      );
    }

    team.cash -= signingBonus;
    player.contractSeasonsLeft = clamp((player.contractSeasonsLeft ?? 1) + cfg.seasonsAdd, 2, 5);
    player.salary = Math.round(player.salary * cfg.salaryMult);
    if (
      customBuyoutClause !== undefined &&
      Number.isFinite(Number(customBuyoutClause)) &&
      Number(customBuyoutClause) >= 10_000
    ) {
      player.buyoutClause = clamp(Math.round(Number(customBuyoutClause)), 10_000, 1_000_000_000);
      player.customBuyoutLocked = true;
    } else {
      const autoTierBuyout = Math.round((computeBuyoutClause(player) * cfg.buyoutMult) / 5000) * 5000;
      player.buyoutClause = clamp(
        player.customBuyoutLocked ? Math.max(player.buyoutClause ?? 0, autoTierBuyout) : autoTierBuyout,
        10_000,
        1_000_000_000
      );
    }
    player.morale = clamp(player.morale + 8, 25, 100);

    this.recordDailyMissionProgress(team.id, 'club_action', 1);
    this.saveNow();
    return {
      team,
      player,
      signingBonus,
    };
  }

  public buyoutPlayer(ownerUid: string, playerId: string) {
    const buyer = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const lock = this.getRosterLockStatus(buyer.id, now);
    if (lock.locked) {
      throw new Error(lock.reason || 'Elencos bloqueados por Roster Lock.');
    }

    const player = this.world.players[playerId];
    if (!player || !player.teamId) {
      throw new Error('Jogador não possui contrato ativo com clube. Use o mercado de Agentes Livres.');
    }
    if (player.teamId === buyer.id) {
      throw new Error('Este atleta já pertence ao seu clube.');
    }

    const seller = this.world.teams[player.teamId];
    if (!seller) {
      throw new Error('Clube atual do atleta não encontrado.');
    }
    if (this.isPlayerShieldedFromPoaching(player)) {
      throw new Error(
        `${player.nickname} está BLINDADO na [${seller.tag}] (contratado via Leilão, Agente Livre ou Transferência) e não pode ser comprado novamente por nenhum outro time.`
      );
    }
    if (this.getRosterLockStatus(seller.id, now).locked) {
      throw new Error(`O clube [${seller.tag}] está sob Roster Lock no momento.`);
    }

    const buyerRoster = Object.values(this.world.players).filter((p) => p.teamId === buyer.id);
    const sameRoleBuyer = buyerRoster.filter((p) => p.role === player.role && !p.isStandIn);
    const willAutoReleaseWeaker = sameRoleBuyer.some((x) => !x.loanedFromTeamId && x.overall < player.overall);
    if (buyerRoster.length >= MAX_ROSTER_SIZE && !willAutoReleaseWeaker) {
      throw new Error(
        `Limite máximo de ${MAX_ROSTER_SIZE} jogadores atingido e não há jogador de menor OVR na função ${player.role} para substituição automática.`
      );
    }

    const sellerRoster = Object.values(this.world.players).filter((p) => p.teamId === seller.id);
    if (seller.isHuman && sellerRoster.length <= 5) {
      throw new Error(
        `[${seller.tag}] possui apenas 5 jogadores no elenco. Não é permitido pagar multa deixando um manager real sem lineup completa.`
      );
    }

    const buyoutFee = player.buyoutClause ?? computeBuyoutClause(player);
    if (buyer.cash < buyoutFee) {
      throw new Error(
        `Saldo insuficiente para pagar a multa rescisória de $${buyoutFee.toLocaleString('pt-BR')}.`
      );
    }

    buyer.cash -= buyoutFee;
    const settlement = this.settleTransferWithSellOnAndAgency(buyer, seller, player, buyoutFee, true, now);
    const sellerReceives = settlement.sellerNet;

    const wasStarterOnSeller = player.isStarter;
    player.teamId = buyer.id;
    player.contractSeasonsLeft = 3;
    player.buyoutClause = computeBuyoutClause(player);
    player.morale = clamp(player.morale + 10, 30, 100);
    this.integrateNewSigningIntoSquad(buyer.id, player, now);
    buyer.fanbase = Math.min(2_500_000, (buyer.fanbase ?? 1800) + Math.round(player.overall * 18));

    // Ensure selling club immediately restores same-role lineup & triggers Domino replacement!
    if (!seller.isHuman) {
      this.autoRotateTeamSquad(seller.id, now, true, { isBigStage: true });
      this.ensureClubRoleReplacement(seller.id, player.role, now, 0);
    } else {
      if (wasStarterOnSeller) {
        this.autoRotateTeamSquad(seller.id, now, true, { isBigStage: true });
      }
      this.pushTeamNotification(
        seller.id,
        {
          category: 'market',
          title: `MULTA PAGA: ${buyer.tag} contratou ${player.nickname}!`,
          body: `[${buyer.tag}] ${buyer.name} ativou a cláusula de $${buyoutFee.toLocaleString('pt-BR')}. Você recebeu $${sellerReceives.toLocaleString('pt-BR')} (90%) em caixa.`,
          actionTab: 'team',
        },
        now
      );
      this.pushSystemMail(
        seller.id,
        `Cláusula Rescisória Ativada · ${player.nickname}`,
        `A organização [${buyer.tag}] ${buyer.name} depositou a multa rescisória integral de $${buyoutFee.toLocaleString('pt-BR')} por ${player.nickname} (${player.overall} OVR).\n\n$${sellerReceives.toLocaleString('pt-BR')} líquidos já foram creditados no caixa do seu clube. Use o Mercado ou Leilões para repor a peça!`,
        now
      );
    }

    this.pushNews(
      'MERCADO',
      `MULTA PAGA! ${buyer.name} [${buyer.tag}] ativa cláusula de $${buyoutFee.toLocaleString('pt-BR')} por ${player.nickname}!`,
      `Transferência direta tirada da ${seller.name} [${seller.tag}]. O ${player.role} (${player.overall} OVR) assina por 3 temporadas.`,
      [buyer.id, seller.id],
      now
    );

    this.recordDailyMissionProgress(buyer.id, 'club_action', 1, now);
    this.saveNow();
    return {
      team: buyer,
      player,
      buyoutFee,
      sellerTag: seller.tag,
    };
  }

  public submitLiveVetoAction(ownerUid: string, matchId: string, mapName: CSMap) {
    const team = this.getHumanTeam(ownerUid);
    const match = this.world.matches[matchId];
    if (!match) throw new Error('Partida não encontrada.');
    if (match.status !== 'scheduled' || !match.liveVeto || match.liveVeto.status !== 'active') {
      throw new Error('O Map Veto ao vivo desta partida não está mais ativo.');
    }
    const turn = match.liveVeto.sequence[match.liveVeto.currentStepIndex];
    if (!turn || turn.teamId !== team.id) {
      throw new Error('Aguarde o turno do adversário no Map Veto.');
    }
    if (!match.liveVeto.remainingMaps.includes(mapName)) {
      throw new Error('Este mapa já foi banido ou escolhido.');
    }

    const now = Date.now();
    this.applyLiveVetoStep(match, mapName, now);
    this.saveNow();
    return { match };
  }

  // ===================== GLOBAL CITIES, MULTI-SPONSORS, OFFICES & PRESIDENT FINANCE APIS =====================

  public getCities(): CityEconomyState[] {
    if (!this.world.cities) {
      this.world.cities = createInitialCityStates(Date.now());
    }
    return Object.values(this.world.cities);
  }

  public getClubFinanceHub(ownerUid: string | null) {
    if (!this.world.cities) {
      this.world.cities = createInitialCityStates(Date.now());
    }
    const citiesMap = this.world.cities;
    const team = ownerUid
      ? Object.values(this.world.teams).find((t) => t.ownerUid === ownerUid) ?? null
      : null;

    if (!team) {
      return {
        sponsors: SPONSOR_CATALOG,
        namingRightsOffers: [],
        financials: null,
        cities: Object.values(citiesMap),
        solidarityFundPool: this.world.solidarityFundPool ?? 0,
        payrollLuxuryThreshold: PAYROLL_LUXURY_THRESHOLD,
      };
    }

    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    const allTeamsList = Object.values(this.world.teams);
    const hqState = this.getCityStateOrDefault(team.hqCityId);
    const financials = computeTeamFinancialSnapshot(team, roster, citiesMap, allTeamsList);
    const sponsors = buildDynamicSponsorOffersForTeam(
      team,
      hqState,
      this.countClubsInCity(hqState.cityId)
    );
    const namingRightsOffers = buildNamingRightsOffersForTeam(team, hqState);
    const currentOfficesCount = team.offices?.length ?? 0;

    return {
      sponsors,
      namingRightsOffers,
      financials,
      cities: Object.values(citiesMap),
      solidarityFundPool: this.world.solidarityFundPool ?? 0,
      payrollLuxuryThreshold: PAYROLL_LUXURY_THRESHOLD,
      hqCityState: hqState,
      officeCostsByCity: Object.fromEntries(
        GLOBAL_CITIES.map((spec) => [
          spec.id,
          {
            openCost: getOfficeOpeningCost(spec, currentOfficesCount),
            weeklyUpkeep: getOfficeWeeklyUpkeep(spec),
            relocateCost: getRelocationCost(spec),
            hqUpkeep: getCityHqWeeklyUpkeep(spec, team.division),
            competition: computeCityCompetitionFactor(this.countClubsInCity(spec.id)),
          },
        ])
      ),
    };
  }

  public cancelSponsor(ownerUid: string, slot: SponsorSlot) {
    const team = this.getHumanTeam(ownerUid);
    team.sponsors = team.sponsors ?? {};
    if (!team.sponsors[slot]) {
      throw new Error('Nenhum patrocinador ativo neste slot.');
    }
    delete team.sponsors[slot];
    if (slot === 'main') {
      team.activeSponsor =
        team.sponsors.peripherals ?? team.sponsors.agency ?? team.sponsors.local ?? null;
      if (team.jersey) team.jersey.sponsorText = '';
    } else if (team.activeSponsor?.slot === slot) {
      team.activeSponsor =
        team.sponsors.main ??
        team.sponsors.peripherals ??
        team.sponsors.agency ??
        team.sponsors.local ??
        null;
    }
    this.saveNow();
    return team;
  }

  public openInternationalOffice(
    ownerUid: string,
    cityId: string,
    fundingSource: ExpansionFundingSource
  ) {
    const team = this.getHumanTeam(ownerUid);
    const citySpec = CITIES_BY_ID[cityId];
    if (!citySpec) throw new Error('Cidade internacional não encontrada.');
    const cityState = this.getCityStateOrDefault(cityId);
    if (team.hqCityId === cityId) {
      throw new Error('Sua sede principal já está localizada nesta cidade.');
    }
    team.offices = team.offices ?? [];
    if (team.offices.length >= MAX_INTERNATIONAL_OFFICES) {
      throw new Error(`Limite máximo de ${MAX_INTERNATIONAL_OFFICES} escritórios internacionais atingido.`);
    }
    if (team.offices.some((o) => o.cityId === cityId)) {
      throw new Error(`Seu clube já possui escritório internacional em ${citySpec.name}.`);
    }

    const now = Date.now();
    const cost = getOfficeOpeningCost(citySpec, team.offices.length);
    const fundingNote = this.applyExpansionFunding(
      team,
      cost,
      fundingSource,
      `Escritório ${citySpec.name}`,
      now
    );
    const office: TeamOffice = {
      cityId,
      countryCode: citySpec.countryCode,
      level: 1,
      openedAt: now,
      fundedBy: fundingSource,
      weeklyUpkeep: getOfficeWeeklyUpkeep(citySpec),
    };
    team.offices.push(office);
    cityState.hypeIndex = clamp(cityState.hypeIndex + 4, 30, 100);
    cityState.lastUpdatedAt = now;

    this.pushNews(
      'MERCADO',
      `EXPANSÃO INTERNACIONAL: ${team.name} inaugura escritório em ${citySpec.name}!`,
      `Financiado via ${fundingNote}. O clube agora capta jovens em ${citySpec.countryCode}, fatura Watch Parties em ${citySpec.name} e reduz fadiga em viagens internacionais.`,
      [team.id],
      now
    );
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, office, cost, fundingNote };
  }

  public closeInternationalOffice(ownerUid: string, cityId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.offices = team.offices ?? [];
    const idx = team.offices.findIndex((o) => o.cityId === cityId);
    if (idx === -1) throw new Error('Escritório não encontrado neste clube.');
    team.offices.splice(idx, 1);
    this.saveNow();
    return { team };
  }

  public relocateClubHq(
    ownerUid: string,
    cityId: string,
    fundingSource: ExpansionFundingSource
  ) {
    const team = this.getHumanTeam(ownerUid);
    const citySpec = CITIES_BY_ID[cityId];
    if (!citySpec) throw new Error('Cidade de destino não encontrada.');
    const cityState = this.getCityStateOrDefault(cityId);
    if (team.hqCityId === cityId) {
      throw new Error(`A sede principal do clube já está em ${citySpec.name}.`);
    }

    const now = Date.now();
    const cost = getRelocationCost(citySpec);
    const fundingNote = this.applyExpansionFunding(
      team,
      cost,
      fundingSource,
      `Mudança de Sede para ${citySpec.name}`,
      now
    );

    const oldCity = team.hqCityId ? CITIES_BY_ID[team.hqCityId] : undefined;
    team.hqCityId = cityId;
    team.region = citySpec.countryCode;
    // If club had an international office in the new HQ city, consolidate it into HQ
    if (Array.isArray(team.offices)) {
      team.offices = team.offices.filter((o) => o.cityId !== cityId);
    }
    // Clear local city sponsor since HQ moved to a new city
    if (team.sponsors?.local) {
      delete team.sponsors.local;
    }

    cityState.hypeIndex = clamp(cityState.hypeIndex + 6, 30, 100);
    cityState.lastUpdatedAt = now;

    this.pushNews(
      'TEMPORADA',
      `MUDANÇA DE SEDE: ${team.name} transfere QG ${oldCity ? `de ${oldCity.name} ` : ''}para ${citySpec.name}!`,
      `Operação custeada via ${fundingNote}. A cidade de ${citySpec.name} (${citySpec.countryCode}) celebra a chegada do clube com forte alta no Hype local!`,
      [team.id],
      now
    );
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, cost, fundingNote, newCity: citySpec };
  }

  public injectPresidentFunds(ownerUid: string, amount: number) {
    const team = this.getHumanTeam(ownerUid);
    const cleanAmount = Math.round(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount < 25_000 || cleanAmount > 1_500_000) {
      throw new Error('Informe um aporte presidencial entre $25.000 e $1.500.000.');
    }
    team.president = team.president ?? createPresidentProfile(team.division, true, team.managerName);
    const remainingCap = Math.max(
      0,
      team.president.seasonalCap - team.president.injectedThisSeason
    );
    if (cleanAmount > team.president.personalWealth) {
      throw new Error(
        `Patrimônio pessoal insuficiente ($${team.president.personalWealth.toLocaleString('pt-BR')}).`
      );
    }
    if (cleanAmount > remainingCap) {
      throw new Error(
        `Teto de aporte presidencial nesta temporada: $${remainingCap.toLocaleString('pt-BR')} restantes.`
      );
    }

    team.president.personalWealth -= cleanAmount;
    team.president.injectedThisSeason += cleanAmount;
    team.president.pressure = clamp(
      team.president.pressure + Math.min(25, Math.max(6, Math.round(cleanAmount / 28_000))),
      0,
      100
    );
    team.cash += cleanAmount;

    this.pushNews(
      'MERCADO',
      `BOLSO DO PRESIDENTE: ${team.president.name} injeta $${cleanAmount.toLocaleString('pt-BR')} na ${team.name}!`,
      `A diretoria reforçou o caixa com recursos próprios para acelerar contratações e expansão (pressão por resultados sobe para ${team.president.pressure}%).`,
      [team.id]
    );
    this.saveNow();
    return { team, injected: cleanAmount };
  }

  public sellClubEquity(ownerUid: string, equityPct: number) {
    const team = this.getHumanTeam(ownerUid);
    const pct = Math.round(equityPct);
    if (pct < 10 || pct > 25 || pct % 5 !== 0) {
      throw new Error('Escolha uma fatia de participação entre 10% e 25% (múltiplos de 5%).');
    }
    team.equityInvestors = team.equityInvestors ?? [];
    const currentEquity = this.getTeamEquitySharePct(team);
    if (currentEquity + pct > 40) {
      throw new Error(
        `Limite máximo de 40% de equity vendido excedido (atual: ${currentEquity}%).`
      );
    }

    const now = Date.now();
    const clubValuation = Math.max(
      550_000,
      (6 - team.division) * 300_000 + team.vrsPoints * 360 + (team.fanbase ?? 2000) * 15
    );
    const raised = Math.round(clubValuation * (pct / 100));
    const invTpl = pick(INVESTOR_GROUPS);
    const investor: ClubEquityInvestor = {
      id: uid('eq'),
      investorName: invTpl.name,
      equityPct: pct,
      amountRaised: raised,
      buybackCost: Math.round(raised * 1.25),
      signedAt: now,
    };
    team.equityInvestors.push(investor);
    team.cash += raised;

    this.pushNews(
      'MERCADO',
      `CAPTAÇÃO DE EQUITY: ${invTpl.name} compra ${pct}% da ${team.name} por $${raised.toLocaleString('pt-BR')}!`,
      `O fundo ${invTpl.sector} entra como sócio minoritário da organização (recompra disponível por $${investor.buybackCost.toLocaleString('pt-BR')}).`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, investor, raised };
  }

  public buybackClubEquity(ownerUid: string, investorId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.equityInvestors = team.equityInvestors ?? [];
    const idx = team.equityInvestors.findIndex((i) => i.id === investorId);
    if (idx === -1) throw new Error('Participação de investidor não encontrada.');
    const inv = team.equityInvestors[idx];
    if (team.cash < inv.buybackCost) {
      throw new Error(
        `Caixa insuficiente para recomprar ${inv.equityPct}% de ${inv.investorName} ($${inv.buybackCost.toLocaleString('pt-BR')}).`
      );
    }
    team.cash -= inv.buybackCost;
    team.equityInvestors.splice(idx, 1);
    this.saveNow();
    return { team, boughtBack: inv };
  }

  public signNamingRights(ownerUid: string, dealId: string) {
    const team = this.getHumanTeam(ownerUid);
    if (team.namingRights) {
      throw new Error(`A sede já possui Naming Rights ativo com ${team.namingRights.sponsorName} (${team.namingRights.seasonsLeft} temp. restantes).`);
    }
    const hqState = this.getCityStateOrDefault(team.hqCityId);
    const offers = buildNamingRightsOffersForTeam(team, hqState);
    const offer = offers.find((o) => o.id === dealId);
    if (!offer) throw new Error('Oferta de Naming Rights não encontrada.');

    const now = Date.now();
    const deal: NamingRightsDeal = {
      id: offer.id,
      sponsorName: offer.sponsorName,
      arenaLabel: offer.arenaLabel,
      lumpSum: offer.lumpSum,
      seasonalPayout: offer.seasonalPayout,
      seasonsLeft: offer.seasons,
      signedAt: now,
    };
    team.namingRights = deal;
    const netLump = this.applyEquityCut(team, offer.lumpSum);
    team.cash += netLump;

    this.pushNews(
      'MERCADO',
      `NAMING RIGHTS: ${team.name} fecha com ${offer.sponsorName} (${offer.arenaLabel})!`,
      `Acordo de ${offer.seasons} temporadas garante $${offer.lumpSum.toLocaleString('pt-BR')} imediatos + $${offer.seasonalPayout.toLocaleString('pt-BR')}/temp. e +18% em Watch Parties!`,
      [team.id],
      now
    );
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, deal, netLump };
  }

  public takeClubLoan(ownerUid: string, amount: number) {
    const team = this.getHumanTeam(ownerUid);
    const cleanAmount = Math.round(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount < 50_000 || cleanAmount > 1_000_000) {
      throw new Error('Escolha um empréstimo entre $50.000 e $1.000.000.');
    }
    team.loans = team.loans ?? [];
    if (team.loans.length >= 2) {
      throw new Error('Limite máximo de 2 empréstimos ativos simultâneos.');
    }
    const now = Date.now();
    const seasons = 4;
    const totalDue = Math.round(cleanAmount * 1.14);
    const installment = Math.ceil(totalDue / seasons);
    const loan: ClubLoan = {
      id: uid('loan'),
      bankName: 'Apex Global Esports Bank',
      principal: cleanAmount,
      remainingBalance: totalDue,
      installmentPerSeason: installment,
      interestRatePct: 14,
      takenAt: now,
    };
    team.loans.push(loan);
    team.cash += cleanAmount;
    this.saveNow();
    return { team, loan };
  }

  public repayClubLoan(ownerUid: string, loanId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.loans = team.loans ?? [];
    const idx = team.loans.findIndex((l) => l.id === loanId);
    if (idx === -1) throw new Error('Empréstimo não encontrado.');
    const loan = team.loans[idx];
    if (team.cash < loan.remainingBalance) {
      throw new Error(
        `Saldo insuficiente para quitar saldo devedor de $${loan.remainingBalance.toLocaleString('pt-BR')}.`
      );
    }
    team.cash -= loan.remainingBalance;
    team.loans.splice(idx, 1);
    this.saveNow();
    return { team, repaidLoan: loan };
  }

  // ===== LIVE TACTICAL TIMEOUT & MID-GAME STANCE SWITCH =====
  public callLiveMatchTimeout(ownerUid: string, matchId: string, newStance?: PreMatchStance) {
    const team = this.getHumanTeam(ownerUid);
    const match = this.world.matches[matchId];
    if (!match || match.status !== 'live') {
      throw new Error('Esta partida não está ao vivo no momento.');
    }
    const sideKey: 'A' | 'B' | null =
      match.teamAId === team.id ? 'A' : match.teamBId === team.id ? 'B' : null;
    if (!sideKey) {
      throw new Error('Você só pode pedir Timeout Tático em partidas da sua própria equipe.');
    }
    const mapState = match.maps[match.currentMapIndex];
    if (!mapState || mapState.status !== 'live') {
      throw new Error('Nenhum mapa ativo no momento para pedir Timeout.');
    }
    const left = sideKey === 'A' ? (mapState.timeoutsLeftA ?? 3) : (mapState.timeoutsLeftB ?? 3);
    if (left <= 0) {
      throw new Error('Você já utilizou todos os 3 Timeouts Táticos deste mapa.');
    }
    if (newStance && !PRE_MATCH_STANCES.includes(newStance)) {
      throw new Error('Postura tática inválida.');
    }

    if (sideKey === 'A') {
      mapState.timeoutsLeftA = left - 1;
      mapState.timeoutBoostRoundsA = 3;
      mapState.consecutiveLossesA = 0;
      if (newStance) match.stanceA = newStance;
    } else {
      mapState.timeoutsLeftB = left - 1;
      mapState.timeoutBoostRoundsB = 3;
      mapState.consecutiveLossesB = 0;
      if (newStance) match.stanceB = newStance;
    }

    const starters = this.getTeamStarters(team.id);
    starters.forEach((p) => {
      p.morale = clamp(p.morale + 6, 20, 100);
    });
    const stanceLabel = newStance ? ` · Postura → ${newStance}` : '';
    mapState.lastTimeoutNote = `[${team.tag}] pediu Timeout Tático no Round ${mapState.currentRound + 1}${stanceLabel} (+Moral & +4.5% tático por 3 rounds)`;
    this.saveNow();
    return { match, timeoutsLeft: left - 1, note: mapState.lastTimeoutNote };
  }

  // ===== OPPONENT ANTI-STRAT PREP =====
  public prepareAntiStrat(ownerUid: string, targetTeamId: string) {
    const team = this.getHumanTeam(ownerUid);
    const target = this.world.teams[targetTeamId];
    if (!target || target.id === team.id) {
      throw new Error('Adversário inválido para preparação de Anti-Strat.');
    }
    const cost = getAntiStratCost(team);
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente. Anti-Strat custa $${cost.toLocaleString('pt-BR')}.`);
    }
    const now = Date.now();
    const edgePct = getAntiStratEdgePct(team);
    team.cash -= cost;
    team.activeAntiStrat = {
      targetTeamId: target.id,
      targetTeamTag: target.tag,
      targetTeamName: target.name,
      edgePct,
      preparedAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
    };
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, activeAntiStrat: team.activeAntiStrat, costPaid: cost };
  }

  // ===== OFFLINE AI AUTOPILOT PREFERENCES (ALL ON BY DEFAULT) =====
  public updateOfflineAutopilotSettings(
    ownerUid: string,
    patch: Partial<
      Pick<
        OfflineAutopilotSettings,
        'autoLineupAndTactics' | 'autoTransfers' | 'autoUpgradesAndSponsors' | 'autoRotateWhenOnline'
      >
    >
  ) {
    const team = this.getHumanTeam(ownerUid);
    const cur = this.getEffectiveAutopilotSettings(team);
    team.offlineAutopilot = {
      ...cur,
      autoLineupAndTactics:
        typeof patch.autoLineupAndTactics === 'boolean' ? patch.autoLineupAndTactics : cur.autoLineupAndTactics,
      autoTransfers:
        typeof patch.autoTransfers === 'boolean' ? patch.autoTransfers : cur.autoTransfers,
      autoUpgradesAndSponsors:
        typeof patch.autoUpgradesAndSponsors === 'boolean'
          ? patch.autoUpgradesAndSponsors
          : cur.autoUpgradesAndSponsors,
      autoRotateWhenOnline:
        typeof patch.autoRotateWhenOnline === 'boolean'
          ? patch.autoRotateWhenOnline
          : cur.autoRotateWhenOnline,
    };
    this.saveNow();
    return { team, offlineAutopilot: team.offlineAutopilot };
  }

  // ===== LOAN DEALS (EMPRÉSTIMOS DE 1 TEMPORADA) =====
  public togglePlayerLoanListing(ownerUid: string, playerId: string) {
    const team = this.getHumanTeam(ownerUid);
    const pl = this.world.players[playerId];
    if (!pl || pl.teamId !== team.id) {
      throw new Error('Jogador não encontrado no seu elenco.');
    }
    if (pl.loanedFromTeamId || pl.isStandIn) {
      throw new Error('Jogadores emprestados ou Stand-ins não podem ser listados para empréstimo.');
    }
    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (!pl.loanAvailable && roster.length <= 5) {
      throw new Error('Você precisa de mais de 5 atletas no elenco para disponibilizar alguém por empréstimo.');
    }
    pl.loanAvailable = !pl.loanAvailable;
    if (pl.loanAvailable) {
      pl.listedForTransfer = false;
    }
    this.saveNow();
    return { player: pl, loanAvailable: pl.loanAvailable };
  }

  public borrowLoanPlayer(ownerUid: string, playerId: string) {
    const borrower = this.getHumanTeam(ownerUid);
    const lock = this.getRosterLockStatus(borrower.id);
    if (lock.locked) throw new Error(lock.reason ?? 'Roster Lock ativo no momento.');

    const pl = this.world.players[playerId];
    if (!pl || !pl.loanAvailable || !pl.teamId || pl.loanedFromTeamId || pl.isStandIn) {
      throw new Error('Este atleta não está disponível no Mercado de Empréstimos.');
    }
    if (pl.teamId === borrower.id) {
      throw new Error('Este jogador já pertence ao seu clube.');
    }
    const borrowerRoster = Object.values(this.world.players).filter((p) => p.teamId === borrower.id);
    if (borrowerRoster.length >= MAX_ROSTER_SIZE) {
      throw new Error(`Elenco lotado (${MAX_ROSTER_SIZE}/${MAX_ROSTER_SIZE}). Libere uma vaga antes.`);
    }
    const parentTeam = this.world.teams[pl.teamId];
    if (!parentTeam) throw new Error('Clube de origem não encontrado.');
    const parentRoster = Object.values(this.world.players).filter((p) => p.teamId === parentTeam.id);
    if (parentRoster.length <= 5) {
      throw new Error(`[${parentTeam.tag}] não pode emprestar pois ficaria com 5 ou menos atletas.`);
    }

    const terms = getLoanTerms(pl);
    if (borrower.cash < terms.loanFee) {
      throw new Error(`Saldo insuficiente. Taxa de empréstimo: $${terms.loanFee.toLocaleString('pt-BR')}.`);
    }

    const now = Date.now();
    borrower.cash -= terms.loanFee;
    parentTeam.cash += terms.loanFee;
    pl.loanedFromTeamId = parentTeam.id;
    pl.loanAvailable = false;
    pl.listedForTransfer = false;
    pl.loanFeePaid = terms.loanFee;
    pl.loanWageSharePct = terms.wageSharePct;
    pl.teamId = borrower.id;
    pl.morale = clamp(pl.morale + 8, 20, 100);
    this.integrateNewSigningIntoSquad(borrower.id, pl, now);

    this.autoRotateTeamSquad(parentTeam.id, now);
    if (parentTeam.isHuman) {
      this.pushTeamNotification(
        parentTeam.id,
        {
          category: 'market',
          title: `Empréstimo fechado: ${pl.nickname} → [${borrower.tag}]`,
          body: `${borrower.name} pagou $${terms.loanFee.toLocaleString('pt-BR')} pelo empréstimo até o fim da temporada.`,
          actionTab: 'market',
        },
        now
      );
    }
    this.pushNews(
      'MERCADO',
      `EMPRÉSTIMO: ${borrower.name} fecha com ${pl.nickname} (${pl.overall} OVR) da ${parentTeam.tag}`,
      `Acordo válido até a virada da temporada por $${terms.loanFee.toLocaleString('pt-BR')} (retorna automaticamente ao clube formador).`,
      [borrower.id, parentTeam.id],
      now
    );
    this.recordDailyMissionProgress(borrower.id, 'club_action', 1, now);
    this.saveNow();
    return { team: borrower, player: pl, terms };
  }

  // ===== EMERGENCY STAND-IN (BYPASSA ROSTER LOCK POR 24H) =====
  public hireEmergencyStandIn(ownerUid: string, role?: PlayerRole) {
    const team = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const roster = Object.values(this.world.players).filter((p) => p.teamId === team.id);
    if (roster.some((p) => p.isStandIn)) {
      throw new Error('Você já possui um Stand-in de emergência ativo no elenco.');
    }
    const starters = roster.filter((p) => p.isStarter);
    const hasEmergencyNeed = starters.some(
      (p) => (p.injury && p.injury.recoveryAt > now) || p.fatigue >= 65
    );
    if (!hasEmergencyNeed) {
      throw new Error('Stand-in de emergência exige pelo menos 1 titular lesionado ou com fadiga >= 65%.');
    }
    if (roster.length >= MAX_ROSTER_SIZE) {
      throw new Error(`Elenco lotado (${MAX_ROSTER_SIZE}/${MAX_ROSTER_SIZE}).`);
    }

    const avgTeamOvr = Math.round(
      starters.reduce((s, p) => s + p.overall, 0) / Math.max(1, starters.length)
    );
    const targetRole: PlayerRole =
      role && ROLES.includes(role)
        ? role
        : starters.find((p) => (p.injury && p.injury.recoveryAt > now) || p.fatigue >= 65)?.role ?? 'Rifler';
    const fee = Math.max(12_000, Math.round(avgTeamOvr * 320));
    if (team.cash < fee) {
      throw new Error(`Saldo insuficiente. Taxa fixa do Stand-in (24h): $${fee.toLocaleString('pt-BR')}.`);
    }

    team.cash -= fee;
    const standIn = createPlayer({
      baseOvr: clamp(avgTeamOvr - 1 + randInt(0, 3), 64, 88),
      role: targetRole,
      teamId: team.id,
      isStarter: false,
      age: randInt(21, 29),
    });
    standIn.isStandIn = true;
    standIn.standInExpiresAt = now + 24 * 60 * 60 * 1000;
    standIn.contractSeasonsLeft = 1;
    standIn.morale = 88;
    standIn.fatigue = 5;

    // Immediately replace the most injured/fatigued starter!
    const swapOut = [...starters].sort((a, b) => {
      const injA = a.injury && a.injury.recoveryAt > now ? 100 : 0;
      const injB = b.injury && b.injury.recoveryAt > now ? 100 : 0;
      return injB + b.fatigue - (injA + a.fatigue);
    })[0];
    if (swapOut) {
      swapOut.isStarter = false;
      standIn.isStarter = true;
    } else {
      standIn.isStarter = true;
    }

    this.world.players[standIn.id] = standIn;
    this.pushNews(
      'MERCADO',
      `STAND-IN DE EMERGÊNCIA: ${team.name} inscreve ${standIn.nickname} (${standIn.role} · ${standIn.overall} OVR)`,
      `Substituto temporário por 24h contratado por $${fee.toLocaleString('pt-BR')} (liberado mesmo com Roster Lock ativo).`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, player: standIn, feePaid: fee };
  }

  // ===== STREAMERS & CLUB AMBASSADORS =====
  public signClubAmbassador(ownerUid: string, ambassadorId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.ambassadors = team.ambassadors ?? [];
    if (team.ambassadors.length >= 2) {
      throw new Error('Limite máximo de 2 Streamers / Embaixadores ativos por clube.');
    }
    if (team.ambassadors.some((a) => a.ambassadorId === ambassadorId)) {
      throw new Error('Este Embaixador já representa o seu clube.');
    }
    const spec = AMBASSADOR_CATALOG.find((a) => a.id === ambassadorId);
    if (!spec) throw new Error('Embaixador não encontrado no catálogo.');
    if (team.cash < spec.signingFee) {
      throw new Error(`Saldo insuficiente. Luvas de assinatura: $${spec.signingFee.toLocaleString('pt-BR')}.`);
    }

    const now = Date.now();
    team.cash -= spec.signingFee;
    const signed: TeamAmbassador = {
      ambassadorId: spec.id,
      handle: spec.handle,
      tier: spec.tier,
      signedAt: now,
      weeklyRetainer: spec.weeklyRetainer,
      matchMediaBonus: spec.matchMediaBonus,
      fanbasePerMatch: spec.fanbasePerMatch,
      sponsorAppealBonusPct: spec.sponsorAppealBonusPct,
      totalRevenueGenerated: 0,
      totalFansBrought: 0,
    };
    team.ambassadors.push(signed);
    team.fanbase = Math.min(2_500_000, (team.fanbase ?? 2000) + spec.fanbasePerMatch * 6);
    this.pushNews(
      'MERCADO',
      `NOVO EMBAIXADOR: ${spec.handle} (${spec.tier}) assina com a ${team.name}!`,
      `O criador de conteúdo reforça as transmissões de [${team.tag}] trazendo +$${spec.matchMediaBonus.toLocaleString('pt-BR')}/jogo em mídia e crescimento acelerado de torcida.`,
      [team.id],
      now
    );
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, ambassador: signed };
  }

  public releaseClubAmbassador(ownerUid: string, ambassadorId: string) {
    const team = this.getHumanTeam(ownerUid);
    team.ambassadors = team.ambassadors ?? [];
    const idx = team.ambassadors.findIndex((a) => a.ambassadorId === ambassadorId);
    if (idx === -1) throw new Error('Embaixador não encontrado no clube.');
    const [removed] = team.ambassadors.splice(idx, 1);
    this.saveNow();
    return { team, removed };
  }

  // ===== CLUB-TO-CLUB SCOUTING, AGENT INQUIRIES & TRANSFER OFFERS =====

  public scoutRivalPlayers(
    ownerUid: string | null,
    filters: { q?: string; role?: string; division?: number; minOvr?: number }
  ) {
    const myTeam = ownerUid
      ? Object.values(this.world.teams).find((t) => t.ownerUid === ownerUid) ?? null
      : null;
    const q = (filters.q ?? '').trim().toLowerCase();
    const role = filters.role && filters.role !== 'ALL' ? filters.role : null;
    const division = filters.division && filters.division >= 1 && filters.division <= 5 ? filters.division : null;
    const minOvr = typeof filters.minOvr === 'number' && Number.isFinite(filters.minOvr) ? filters.minOvr : 0;

    return Object.values(this.world.players)
      .filter((p) => {
        if (!p.teamId || p.isAcademy || p.isStandIn || p.loanedFromTeamId) return false;
        if (myTeam && p.teamId === myTeam.id) return false;
        if (role && p.role !== role) return false;
        if (p.overall < minOvr) return false;
        const tm = this.world.teams[p.teamId];
        if (!tm) return false;
        if (division && tm.division !== division) return false;
        if (q) {
          const match =
            p.nickname.toLowerCase().includes(q) ||
            p.realName.toLowerCase().includes(q) ||
            tm.name.toLowerCase().includes(q) ||
            tm.tag.toLowerCase().includes(q) ||
            (p.agent?.name.toLowerCase().includes(q) ?? false);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 60);
  }

  public inquirePlayer(ownerUid: string, playerId: string): PlayerInquiryReport {
    const buyer = this.getHumanTeam(ownerUid);
    const pl = this.world.players[playerId];
    if (!pl || !pl.teamId) {
      throw new Error('Este atleta é agente livre ou não foi encontrado. Contrate direto no Mercado Livre.');
    }
    if (pl.teamId === buyer.id) {
      throw new Error('Este jogador já pertence ao seu clube.');
    }
    if (pl.isStandIn || pl.loanedFromTeamId) {
      throw new Error('Atletas emprestados ou Stand-ins não podem ser sondados diretamente.');
    }
    const seller = this.world.teams[pl.teamId];
    if (!seller) throw new Error('Clube atual do jogador não encontrado.');
    if (this.isPlayerShieldedFromPoaching(pl)) {
      throw new Error(
        `${pl.nickname} está BLINDADO na [${seller.tag}] (contratado via Leilão, Agente Livre ou Transferência) e não pode ser comprado ou sondado por nenhum outro time.`
      );
    }

    if (!pl.agent) {
      pl.agent = createPlayerAgent(pl.id, pl.age, pl.overall);
    }
    const sellerSameRoleCount = Object.values(this.world.players).filter(
      (x) => x.teamId === seller.id && x.role === pl.role
    ).length;
    const now = Date.now();
    const hasBiddingWar = (this.world.transferOffers ?? []).some(
      (o) => o.playerId === pl.id && o.fromTeamId !== buyer.id && (o.status === 'pending' || o.status === 'countered') && o.expiresAt > now
    );

    return evaluatePlayerInquiry({
      player: pl,
      buyer,
      seller,
      sellerSameRoleCount,
      hasBiddingWar,
    });
  }

  public sendTransferOffer(ownerUid: string, playerId: string, offeredFeeRaw: number) {
    const buyer = this.getHumanTeam(ownerUid);
    const now = Date.now();
    const lock = this.getRosterLockStatus(buyer.id, now);
    if (lock.locked) throw new Error(lock.reason ?? 'Roster Lock ativo no seu clube.');

    const pl = this.world.players[playerId];
    if (!pl || !pl.teamId) throw new Error('Jogador não pertence a nenhum clube.');
    if (pl.teamId === buyer.id) throw new Error('Este atleta já pertence ao seu clube.');
    if (pl.isStandIn || pl.loanedFromTeamId) {
      throw new Error('Jogadores emprestados ou Stand-ins não podem receber proposta direta.');
    }

    const seller = this.world.teams[pl.teamId];
    if (!seller) throw new Error('Clube dono do passe não encontrado.');
    if (this.isPlayerShieldedFromPoaching(pl)) {
      throw new Error(
        `${pl.nickname} está BLINDADO na [${seller.tag}] (contratado via Leilão, Agente Livre ou Transferência) e não pode receber propostas de compra de outros clubes.`
      );
    }
    const sellerLock = this.getRosterLockStatus(seller.id, now);
    if (sellerLock.locked) throw new Error(`${seller.tag} está em Roster Lock no momento.`);

    const sellerRoster = Object.values(this.world.players).filter((x) => x.teamId === seller.id);
    if (sellerRoster.length <= 5) {
      throw new Error(`${seller.tag} tem apenas 5 atletas e não pode liberar sem reposição.`);
    }

    const buyerRoster = Object.values(this.world.players).filter((x) => x.teamId === buyer.id);
    const sameRoleOnBuyer = buyerRoster.filter((x) => x.role === pl.role && !x.isStandIn);
    const willAutoReleaseWeaker = sameRoleOnBuyer.some((x) => !x.loanedFromTeamId && x.overall < pl.overall);
    if (buyerRoster.length >= MAX_ROSTER_SIZE && !willAutoReleaseWeaker) {
      throw new Error(`Seu elenco está cheio (${MAX_ROSTER_SIZE}/${MAX_ROSTER_SIZE}) e não há jogador de menor OVR na função ${pl.role} para liberar vaga.`);
    }

    const report = this.inquirePlayer(ownerUid, playerId);
    const offeredFee = Math.max(10_000, Math.round(offeredFeeRaw / 1000) * 1000);
    const agentCommission = Math.round(((offeredFee * report.agentCommissionPct) / 100) / 1000) * 1000;
    const totalCost = offeredFee + agentCommission;

    if (buyer.cash < totalCost) {
      throw new Error(
        `Caixa insuficiente para proposta + comissão do agente (${report.agentCommissionPct}%): total $${totalCost.toLocaleString('pt-BR')}.`
      );
    }

    // If Agent refuses negotiations below buyout clause
    if (report.interestScore < 28 && offeredFee < report.buyoutClause) {
      throw new Error(
        `${report.agent.name} recusou abrir negociação: "${report.agentQuote}" (Só conversa mediante pagamento integral da multa de $${report.buyoutClause.toLocaleString('pt-BR')}).`
      );
    }

    this.world.transferOffers = this.world.transferOffers ?? [];
    // Expire previous pending offer from same buyer to same player
    for (const prev of this.world.transferOffers) {
      if (prev.playerId === pl.id && prev.fromTeamId === buyer.id && (prev.status === 'pending' || prev.status === 'countered')) {
        prev.status = 'expired';
      }
    }

    // Check / spark Bidding War on 84+ OVR stars when offering below buyout!
    let isBiddingWar = report.hasBiddingWar;
    if (!seller.isHuman && !isBiddingWar && pl.overall >= 84 && offeredFee < report.buyoutClause && Math.random() < 0.25) {
      isBiddingWar = true;
      const rivalBidder = Object.values(this.world.teams)
        .filter((t) => !t.isHuman && t.id !== seller.id && t.id !== buyer.id && t.division <= Math.min(3, buyer.division + 1) && t.cash >= offeredFee)
        .sort((a, b) => b.cash - a.cash)[0];
      if (rivalBidder) {
        this.pushNews(
          'MERCADO',
          `DISPUTA NO MERCADO: Agente de ${pl.nickname} abre leilão entre ${buyer.tag} e ${rivalBidder.tag}!`,
          `${report.agent.name} (${report.agent.profile === 'shark' ? 'Tubarão' : 'Agente'}) avisou a ${seller.tag} que há mais de um interessado pelo ${pl.role} (${pl.overall} OVR) e elevou a pedida.`,
          [buyer.id, seller.id, rivalBidder.id],
          now
        );
      }
    }

    const offer: TransferOffer = {
      id: uid('offer'),
      playerId: pl.id,
      playerNickname: pl.nickname,
      playerRole: pl.role,
      playerOverall: pl.overall,
      fromTeamId: buyer.id,
      fromTeamTag: buyer.tag,
      fromTeamName: buyer.name,
      toTeamId: seller.id,
      toTeamTag: seller.tag,
      toTeamName: seller.name,
      offeredFee,
      buyoutClause: report.buyoutClause,
      agentCommission,
      agentProfile: report.agent.profile,
      agentName: report.agent.name,
      agentVerdict: report.agentVerdict,
      agentNote: report.agentQuote,
      isBiddingWar,
      status: 'pending',
      createdAt: now,
      expiresAt: now + 6 * 60 * 60 * 1000,
    };

    // If seller is HUMAN -> store pending offer & notify seller!
    if (seller.isHuman) {
      this.world.transferOffers.unshift(offer);
      this.pushTeamNotification(
        seller.id,
        {
          category: 'market',
          title: `PROPOSTA OFICIAL: [${buyer.tag}] oferece $${offeredFee.toLocaleString('pt-BR')} por ${pl.nickname}`,
          body: `${buyer.name} enviou proposta pelo seu ${pl.role} (${pl.overall} OVR · Multa $${report.buyoutClause.toLocaleString('pt-BR')}). Agente ${report.agent.name}: ${report.agentVerdict}.`,
          actionTab: 'market',
        },
        now
      );
      this.saveNow();
      return { offer, outcome: 'pending_human' as const, releasedPlayer: null };
    }

    // Seller is AI -> evaluate immediately!
    const effectiveAsk = isBiddingWar
      ? Math.min(report.buyoutClause, Math.round((report.estimatedClubAsk * 1.12) / 1000) * 1000)
      : report.estimatedClubAsk;

    if (offeredFee >= report.buyoutClause || offeredFee >= effectiveAsk) {
      offer.status = 'accepted';
      this.world.transferOffers.unshift(offer);
      const { releasedPlayer } = this.executeAcceptedTransferOffer(offer, report.suggestedSalary, now);
      this.saveNow();
      return { offer, outcome: 'accepted' as const, releasedPlayer };
    }

    if (offeredFee >= effectiveAsk * 0.78) {
      offer.status = 'countered';
      offer.counterFee = effectiveAsk;
      this.world.transferOffers.unshift(offer);
      this.saveNow();
      return { offer, outcome: 'countered' as const, releasedPlayer: null };
    }

    offer.status = 'rejected';
    this.world.transferOffers.unshift(offer);
    this.saveNow();
    return { offer, outcome: 'rejected' as const, releasedPlayer: null };
  }

  public respondTransferOffer(
    ownerUid: string,
    offerId: string,
    action: 'accept' | 'reject' | 'counter',
    counterFeeRaw?: number
  ) {
    const myTeam = this.getHumanTeam(ownerUid);
    const now = Date.now();
    this.world.transferOffers = this.world.transferOffers ?? [];
    const offer = this.world.transferOffers.find((o) => o.id === offerId);
    if (!offer) throw new Error('Proposta não encontrada.');
    if (offer.status !== 'pending' && offer.status !== 'countered') {
      throw new Error('Esta proposta já foi encerrada.');
    }
    if (offer.expiresAt <= now) {
      offer.status = 'expired';
      this.saveNow();
      throw new Error('Esta proposta expirou.');
    }

    const isSeller = offer.toTeamId === myTeam.id;
    const isBuyer = offer.fromTeamId === myTeam.id;
    if (!isSeller && !isBuyer) {
      throw new Error('Você não faz parte desta negociação.');
    }

    if (action === 'reject') {
      offer.status = 'rejected';
      const peerId = isSeller ? offer.fromTeamId : offer.toTeamId;
      const peer = this.world.teams[peerId];
      if (peer?.isHuman) {
        this.pushTeamNotification(
          peer.id,
          {
            category: 'market',
            title: `Proposta recusada: ${offer.playerNickname}`,
            body: `[${myTeam.tag}] encerrou a negociação por ${offer.playerNickname}.`,
            actionTab: 'market',
          },
          now
        );
      }
      this.saveNow();
      return { offer, releasedPlayer: null };
    }

    if (action === 'counter') {
      if (!isSeller) throw new Error('Apenas o clube dono do jogador pode enviar contraproposta.');
      const nextCounter = Math.min(
        offer.buyoutClause,
        Math.max(offer.offeredFee + 5_000, Math.round((counterFeeRaw ?? offer.buyoutClause) / 1000) * 1000)
      );
      offer.counterFee = nextCounter;
      offer.status = 'countered';

      // If buyer is AI, AI immediately decides whether to accept the human's counter-offer!
      const buyer = this.world.teams[offer.fromTeamId];
      if (buyer && !buyer.isHuman) {
        const comm = Math.round(((nextCounter * (this.world.players[offer.playerId]?.agent?.commissionPct ?? 8)) / 100) / 1000) * 1000;
        if (nextCounter <= offer.offeredFee * 1.18 && buyer.cash >= nextCounter + comm) {
          offer.offeredFee = nextCounter;
          offer.agentCommission = comm;
          offer.status = 'accepted';
          const pl = this.world.players[offer.playerId];
          const newSal = pl ? Math.round((pl.salary * 1.08) / 100) * 100 : undefined;
          const { releasedPlayer } = this.executeAcceptedTransferOffer(offer, newSal, now);
          this.saveNow();
          return { offer, releasedPlayer };
        } else {
          offer.status = 'rejected';
          this.saveNow();
          return { offer, releasedPlayer: null };
        }
      }
      if (buyer?.isHuman) {
        this.pushTeamNotification(
          buyer.id,
          {
            category: 'market',
            title: `Contraproposta recebida: ${offer.playerNickname}`,
            body: `[${myTeam.tag}] pediu $${nextCounter.toLocaleString('pt-BR')} para liberar ${offer.playerNickname}.`,
            actionTab: 'market',
          },
          now
        );
      }
      this.saveNow();
      return { offer, releasedPlayer: null };
    }

    // action === 'accept'
    if (offer.status === 'countered' && isBuyer && offer.counterFee) {
      offer.offeredFee = offer.counterFee;
      const pl = this.world.players[offer.playerId];
      const commPct = pl?.agent?.commissionPct ?? 8;
      offer.agentCommission = Math.round(((offer.offeredFee * commPct) / 100) / 1000) * 1000;
    } else if (offer.status === 'pending' && !isSeller) {
      throw new Error('Aguardando resposta do clube dono do passe.');
    }

    const pl = this.world.players[offer.playerId];
    if (!pl || pl.teamId !== offer.toTeamId) {
      offer.status = 'expired';
      this.saveNow();
      throw new Error('O jogador não pertence mais a este clube.');
    }
    if (this.isPlayerShieldedFromPoaching(pl)) {
      offer.status = 'expired';
      this.saveNow();
      throw new Error(`${pl.nickname} está BLINDADO e não pode ser comprado novamente por outro time.`);
    }
    const buyer = this.world.teams[offer.fromTeamId];
    const seller = this.world.teams[offer.toTeamId];
    if (!buyer || !seller) throw new Error('Clubes da negociação inválidos.');
    if (this.getRosterLockStatus(buyer.id, now).locked || this.getRosterLockStatus(seller.id, now).locked) {
      throw new Error('Roster Lock ativo em um dos clubes.');
    }
    const totalCost = offer.offeredFee + offer.agentCommission;
    if (buyer.cash < totalCost) {
      throw new Error(`Clube comprador sem saldo suficiente ($${totalCost.toLocaleString('pt-BR')} com comissão do agente).`);
    }

    offer.status = 'accepted';
    const suggestedSalary = Math.round((pl.salary * (offer.agentProfile === 'shark' ? 1.15 : 1.07)) / 100) * 100;
    const { releasedPlayer } = this.executeAcceptedTransferOffer(offer, suggestedSalary, now);
    this.saveNow();
    return { offer, releasedPlayer };
  }

  private executeAcceptedTransferOffer(
    offer: TransferOffer,
    suggestedSalary: number | undefined,
    now: number
  ): { releasedPlayer: Player | null } {
    const buyer = this.world.teams[offer.fromTeamId];
    const seller = this.world.teams[offer.toTeamId];
    const pl = this.world.players[offer.playerId];
    if (!buyer || !seller || !pl) return { releasedPlayer: null };

    const totalCost = offer.offeredFee + offer.agentCommission;
    buyer.cash -= totalCost;
    const isBuyout = offer.offeredFee >= offer.buyoutClause;
    const settlement = this.settleTransferWithSellOnAndAgency(buyer, seller, pl, offer.offeredFee, isBuyout, now);
    const lostRole = pl.role;

    pl.teamId = buyer.id;
    if (suggestedSalary && suggestedSalary > pl.salary) {
      pl.salary = suggestedSalary;
    }
    pl.contractSeasonsLeft = 3;
    pl.buyoutClause = computeBuyoutClause(pl);
    pl.morale = clamp(pl.morale + 10, 35, 100);

    const { releasedPlayer } = this.integrateNewSigningIntoSquad(buyer.id, pl, now);

    // Ensure seller keeps 5 valid starters & triggers Domino replacement if AI/offline!
    this.autoRotateTeamSquad(seller.id, now, !seller.isHuman, { isBigStage: true });
    if (!seller.isHuman) {
      this.ensureClubRoleReplacement(seller.id, lostRole, now, 0);
    } else {
      const remainingSameRole = Object.values(this.world.players).filter(
        (x) => x.teamId === seller.id && x.role === lostRole
      ).length;
      this.pushTeamNotification(
        seller.id,
        {
          category: 'market',
          title: `Venda fechada: ${pl.nickname} → [${buyer.tag}]`,
          body: `Você recebeu $${settlement.sellerNet.toLocaleString('pt-BR')} líquidos.${
            remainingSameRole < 2
              ? ` Atenção: você está com ${remainingSameRole} jogador(es) na função ${lostRole} — busque reposição na Base ou Mercado!`
              : ''
          }`,
          actionTab: 'market',
        },
        now
      );
    }

    if (buyer.isHuman) {
      this.recordDailyMissionProgress(buyer.id, 'club_action', 1, now);
    }

    const releaseText = releasedPlayer
      ? ` ${releasedPlayer.nickname} (${releasedPlayer.overall} OVR) foi dispensado da função ${lostRole}.`
      : '';
    this.pushNews(
      'MERCADO',
      `TRANSFERÊNCIA FECHADA: ${buyer.name} contrata ${pl.nickname} (${pl.role} · ${pl.overall} OVR) da ${seller.tag}!`,
      `Acordo fechado por $${offer.offeredFee.toLocaleString('pt-BR')} (+$${offer.agentCommission.toLocaleString('pt-BR')} de comissão ao agente ${offer.agentName}).${releaseText}`,
      [buyer.id, seller.id],
      now
    );
    this.dirty = true;
    return { releasedPlayer };
  }

  // ===================== V9: MANAGER CAREER, COACHES MARKET, H2H, PRE-CONTRACTS, DAILY META & FAN STORE =====================

  private ensureV9SystemsInitialized(now: number) {
    this.world.managers = this.world.managers ?? {};
    this.world.managerJobOffers = this.world.managerJobOffers ?? [];
    this.world.coaches = this.world.coaches ?? {};
    this.world.headToHead = this.world.headToHead ?? {};

    // 1. Ensure every team has a ManagerCareerProfile, a CoachProfile, and a ClubFanStoreState
    for (const team of Object.values(this.world.teams)) {
      if (!team.managerId || !this.world.managers[team.managerId]) {
        const career = createManagerCareerForTeam(team, now, uid);
        this.world.managers[career.id] = career;
      } else {
        const c = this.world.managers[team.managerId];
        team.managerLevel = c.level;
        team.managerReputation = c.reputation;
        team.managerStyle = c.styleBonus;
      }

      if (!team.coachId || !this.world.coaches[team.coachId]) {
        const coach = generateCoachProfile({
          id: uid('coach'),
          teamId: team.id,
          divisionHint: team.division,
          existingName: team.coachName,
        });
        this.world.coaches[coach.id] = coach;
        team.coachId = coach.id;
        team.coachName = coach.name;
        team.coachRating = coach.rating;
        team.coachSpecialty = coach.specialty;
      } else {
        const coach = this.world.coaches[team.coachId];
        team.coachName = coach.name;
        team.coachRating = coach.rating;
        team.coachSpecialty = coach.specialty;
      }

      if (!team.fanStore) {
        team.fanStore = createDefaultFanStore(team, now);
      }
    }

    // 2. Keep a lively pool of 24 Free Agent Coaches (including elite 85-95 OVR coaches!)
    const freeCoaches = Object.values(this.world.coaches).filter((c) => c.teamId === null);
    for (let i = freeCoaches.length; i < 24; i++) {
      const divHint = i < 4 ? 1 : i < 10 ? 2 : i < 16 ? 3 : i < 20 ? 4 : 5;
      const c = generateCoachProfile({
        id: uid('coach'),
        teamId: null,
        divisionHint: divHint,
        forceElite: i < 4,
      });
      this.world.coaches[c.id] = c;
    }

    // 3. Ensure at least ~22 AI players across the league are in their final contract season (so Pre-Contract Market is immediately active!)
    const expiringCount = Object.values(this.world.players).filter(
      (p) => p.teamId !== null && !p.isStandIn && (p.contractSeasonsLeft ?? 2) <= 1
    ).length;
    if (expiringCount < 18) {
      const candidates = Object.values(this.world.players)
        .filter((p) => p.teamId && !p.isStandIn && !this.world.teams[p.teamId]?.isHuman && (p.contractSeasonsLeft ?? 2) >= 2)
        .sort(() => Math.random() - 0.5)
        .slice(0, 22 - expiringCount);
      for (const pl of candidates) {
        pl.contractSeasonsLeft = 1;
        pl.buyoutClause = computeBuyoutClause(pl);
      }
    }

    // 4. Initialize Daily CS Weapon Meta Patch
    if (!this.world.activeWeaponMeta) {
      this.world.activeWeaponMeta = buildDailyWeaponMetaForDate(now, this.world.seasonNumber);
    }

    // 5. Backfill Head-to-Head from any finished matches
    for (const m of Object.values(this.world.matches)) {
      if (m.status === 'finished') {
        updateHeadToHeadWithMatch(this.world.headToHead, m);
      }
    }
  }

  private runCareerCoachPreContractAndStoreTick(
    now: number,
    pools: { aiOnlyTeams: Team[]; upgradeClubs: Team[]; transferClubs: Team[] }
  ) {
    const { aiOnlyTeams, upgradeClubs, transferClubs } = pools;
    this.world.managers = this.world.managers ?? {};
    this.world.managerJobOffers = this.world.managerJobOffers ?? [];
    this.world.coaches = this.world.coaches ?? {};

    // A. Fan Store Investment (ALL divisions + offline human clubs): unlock & upgrade products up to Nv. 10!
    if (upgradeClubs.length > 0 && Math.random() < 0.8) {
      const storeCount = Math.min(2, upgradeClubs.length);
      for (let s = 0; s < storeCount; s++) {
        const storeActor = pick(upgradeClubs);
        storeActor.fanStore = storeActor.fanStore ?? createDefaultFanStore(storeActor, now);
        const nextProd = FAN_STORE_CATALOG.filter((spec) => {
          const lvl = storeActor.fanStore!.productLevels[spec.key] ?? 0;
          if (lvl >= spec.maxLevel) return false;
          const cost = getFanStoreProductUpgradeCost(spec.key, lvl);
          return storeActor.cash >= cost + 15_000;
        }).sort((a, b) => (storeActor.fanStore!.productLevels[a.key] ?? 0) - (storeActor.fanStore!.productLevels[b.key] ?? 0))[0];
        if (nextProd) {
          const curLvl = storeActor.fanStore.productLevels[nextProd.key] ?? 0;
          const cost = getFanStoreProductUpgradeCost(nextProd.key, curLvl);
          storeActor.cash -= cost;
          storeActor.fanStore.productLevels[nextProd.key] = curLvl + 1;
          if (storeActor.isHuman) {
            this.recordOfflineAutopilotAction(storeActor, `Evoluiu Loja (${nextProd.name} Nv.${curLvl + 1})`, now, 'club', 'store');
          }
          this.dirty = true;
        }
      }
    }

    // B. Coach Market (ALL divisions + offline human clubs): hire better Free Agent coaches or poach rival AI coaches!
    if (upgradeClubs.length > 0 && Math.random() < 0.42) {
      const coachPool = upgradeClubs.filter((t) => t.cash >= 60_000);
      const club = coachPool.length > 0 ? pick(coachPool) : undefined;
      if (club) {
        const currentCoach = club.coachId ? this.world.coaches[club.coachId] : null;
        const curRating = currentCoach?.rating ?? 60;
        const targetCoach = Object.values(this.world.coaches)
          .filter((c) => {
            if (c.teamId === club.id) return false;
            if (c.rating < curRating + 4) return false;
            if (c.teamId && this.world.teams[c.teamId]?.isHuman) return false;
            const fee = c.teamId ? c.buyoutFee : Math.round(c.salary * 4);
            return club.cash >= fee + 20_000;
          })
          .sort((a, b) => b.rating - a.rating)[0];
        if (targetCoach) {
          const fee = targetCoach.teamId ? targetCoach.buyoutFee : Math.round(targetCoach.salary * 4);
          const prevClub = targetCoach.teamId ? this.world.teams[targetCoach.teamId] : null;
          club.cash -= fee;
          if (prevClub) {
            prevClub.cash += fee;
            prevClub.coachId = null;
            prevClub.coachRating = undefined;
            prevClub.coachSpecialty = null;
          }
          if (currentCoach) {
            currentCoach.teamId = null;
          }
          targetCoach.teamId = club.id;
          targetCoach.contractSeasonsLeft = randInt(2, 3);
          club.coachId = targetCoach.id;
          club.coachName = targetCoach.name;
          club.coachRating = targetCoach.rating;
          club.coachSpecialty = targetCoach.specialty;
          if (club.isHuman) {
            this.recordOfflineAutopilotAction(club, `Contratou técnico ${targetCoach.name} (${targetCoach.rating} OVR · $${fee.toLocaleString('pt-BR')})`, now, 'club', 'team');
          }
          if (targetCoach.rating >= 83) {
            this.pushNews(
              'MERCADO',
              `MERCADO DE TÉCNICOS: ${club.name} [${club.tag}] contrata ${targetCoach.name} (${targetCoach.rating} OVR · ${targetCoach.specialty})!`,
              prevClub
                ? `${club.tag} pagou $${fee.toLocaleString('pt-BR')} de multa para tirar o técnico da ${prevClub.tag}.`
                : `O técnico livre assinou contrato para elevar o patamar tático da organização na Divisão ${club.division}.`,
              [club.id],
              now
            );
          }
          this.dirty = true;
        }
      }
    }

    // C. AI Manager Career Club Switching (strictly AI-only so human manager accounts are never replaced!)
    if (Math.random() < 0.14) {
      const upperClub = aiOnlyTeams.find(
        (t) =>
          t.division <= 3 &&
          (t.poorTournamentsStreak ?? 0) >= 1 &&
          (t.managerReputation ?? 50) < 68
      );
      if (upperClub) {
        const risingManager = Object.values(this.world.managers)
          .filter(
            (m) =>
              !m.isHuman &&
              m.currentTeamId &&
              m.currentTeamId !== upperClub.id &&
              (this.world.teams[m.currentTeamId]?.division ?? 5) > upperClub.division &&
              m.reputation >= (upperClub.managerReputation ?? 50) + 6
          )
          .sort((a, b) => b.reputation - a.reputation)[0];
        if (risingManager && risingManager.currentTeamId) {
          const oldClub = this.world.teams[risingManager.currentTeamId];
          const replacedMgr = upperClub.managerId ? this.world.managers[upperClub.managerId] : null;
          if (oldClub && !oldClub.isHuman) {
            // Close previous tenure
            const prevTenure = risingManager.clubsHistory.find((h) => h.teamId === oldClub.id && !h.leftAt);
            if (prevTenure) prevTenure.leftAt = now;

            // Swap replaced manager into oldClub (or assign free agent manager)
            if (replacedMgr && !replacedMgr.isHuman) {
              const oldUpperTenure = replacedMgr.clubsHistory.find((h) => h.teamId === upperClub.id && !h.leftAt);
              if (oldUpperTenure) oldUpperTenure.leftAt = now;
              replacedMgr.currentTeamId = oldClub.id;
              replacedMgr.clubsHistory.push({
                teamId: oldClub.id,
                teamName: oldClub.name,
                teamTag: oldClub.tag,
                division: oldClub.division,
                joinedAt: now,
                leftAt: null,
                wins: 0,
                titles: 0,
              });
              oldClub.managerId = replacedMgr.id;
              oldClub.managerName = replacedMgr.name;
              oldClub.managerLevel = replacedMgr.level;
              oldClub.managerReputation = replacedMgr.reputation;
              oldClub.managerStyle = replacedMgr.styleBonus;
            }

            risingManager.currentTeamId = upperClub.id;
            risingManager.clubsHistory.push({
              teamId: upperClub.id,
              teamName: upperClub.name,
              teamTag: upperClub.tag,
              division: upperClub.division,
              joinedAt: now,
              leftAt: null,
              wins: 0,
              titles: 0,
            });
            upperClub.managerId = risingManager.id;
            upperClub.managerName = risingManager.name;
            upperClub.managerLevel = risingManager.level;
            upperClub.managerReputation = risingManager.reputation;
            upperClub.managerStyle = risingManager.styleBonus;
            upperClub.poorTournamentsStreak = 0;

            this.pushNews(
              'MERCADO',
              `DANÇA DAS CADEIRAS: Manager ${risingManager.name} (Nv.${risingManager.level} · Rep ${risingManager.reputation}) assume a ${upperClub.name}!`,
              `Após se destacar comandando a ${oldClub.tag}, o manager aceitou o desafio na Divisão ${upperClub.division} (${risingManager.styleBonus}).`,
              [upperClub.id, oldClub.id],
              now
            );
            this.dirty = true;
          }
        }
      }
    }

    // D. Equal-Footing Pre-Contract Signing (ALL divisions + offline human clubs, NO % cap or division OVR barrier!)
    if (transferClubs.length > 0 && Math.random() < 0.3) {
      const hunterPool = transferClubs.filter((t) => t.cash >= 35_000);
      const hunter = hunterPool.length > 0 ? pick(hunterPool) : undefined;
      if (hunter) {
        const expiringTarget = Object.values(this.world.players)
          .filter(
            (p) =>
              p.teamId !== null &&
              p.teamId !== hunter.id &&
              !p.isStandIn &&
              !p.loanedFromTeamId &&
              !p.preContractTeamId &&
              !this.isPlayerShieldedFromPoaching(p) &&
              (p.contractSeasonsLeft ?? 2) <= 1 &&
              this.doesTeamNeedPlayerRole(hunter.id, p, 2)
          )
          .sort((a, b) => b.overall - a.overall)[0];
        if (expiringTarget && expiringTarget.teamId) {
          const signingBonus = Math.max(15_000, Math.round((expiringTarget.marketValue * 0.14) / 1000) * 1000);
          if (hunter.cash >= signingBonus + 15_000) {
            const ownerClub = this.world.teams[expiringTarget.teamId];
            hunter.cash -= signingBonus;
            expiringTarget.preContractTeamId = hunter.id;
            expiringTarget.preContractTeamTag = hunter.tag;
            expiringTarget.preContractSignedAt = now;
            expiringTarget.preContractSalary = Math.round(expiringTarget.salary * 1.15);
            expiringTarget.preContractSigningBonus = signingBonus;
            if (hunter.isHuman) {
              this.recordOfflineAutopilotAction(hunter, `Assinou pré-contrato com ${expiringTarget.nickname} (${expiringTarget.role} · ${expiringTarget.overall} OVR · luvas $${signingBonus.toLocaleString('pt-BR')})`, now, 'market', 'market');
            }
            if (ownerClub?.isHuman) {
              this.pushTeamNotification(
                ownerClub.id,
                {
                  category: 'market',
                  title: `Pré-contrato assinado: ${expiringTarget.nickname} → [${hunter.tag}]`,
                  body: `${hunter.name} assinou pré-contrato com ${expiringTarget.nickname} (última temporada). O jogador sairá grátis na virada da temporada!`,
                  actionTab: 'market',
                },
                now
              );
            }
            this.pushNews(
              'MERCADO',
              `PRÉ-CONTRATO: ${hunter.name} (Div. ${hunter.division}) acerta chegada gratuita de ${expiringTarget.nickname} (${expiringTarget.overall} OVR) para a próxima temporada!`,
              `Com apenas 1 temporada restante na ${ownerClub?.tag ?? 'equipe atual'}, o atleta aceitou luvas de $${signingBonus.toLocaleString('pt-BR')} e se apresentará na virada de temporada.`,
              [hunter.id, expiringTarget.teamId],
              now
            );
            this.dirty = true;
          }
        }
      }
    }

    // E. Generate periodic Job Offers for Human Managers so they can switch clubs as their Career grows!
    const allTeamsList = Object.values(this.world.teams);
    for (const hTeam of allTeamsList) {
      if (!hTeam.isHuman || !hTeam.managerId) continue;
      const career = this.world.managers[hTeam.managerId];
      if (!career) continue;
      if (Math.random() < 0.25) {
        const offer = maybeGenerateJobOfferForHuman(
          career,
          hTeam,
          allTeamsList,
          this.world.managerJobOffers,
          now,
          uid
        );
        if (offer) {
          this.world.managerJobOffers.unshift(offer);
          this.world.managerJobOffers = this.world.managerJobOffers.slice(0, 60);
          this.pushTeamNotification(
            hTeam.id,
            {
              category: 'club',
              title: `Proposta de Carreira: ${offer.fromTeamName} [${offer.fromTeamTag}]`,
              body: `Convite para assumir clube da Divisão ${offer.fromDivision} (#${offer.fromVrsRank} VRS · Bônus $${offer.signingBonus.toLocaleString('pt-BR')}). Veja na aba Carreira!`,
              actionTab: 'team',
            },
            now
          );
          this.dirty = true;
        }
      }
    }

    // F. Replenish Free Agent Coaches if pool drops below 16
    const freeCount = Object.values(this.world.coaches).filter((c) => c.teamId === null).length;
    if (freeCount < 16) {
      const c = generateCoachProfile({
        id: uid('coach'),
        teamId: null,
        divisionHint: randInt(1, 5),
        forceElite: Math.random() < 0.25,
      });
      this.world.coaches[c.id] = c;
      this.dirty = true;
    }
  }

  public setManagerStyle(ownerUid: string, styleBonus: ManagerStyleBonus) {
    const team = this.getHumanTeam(ownerUid);
    this.world.managers = this.world.managers ?? {};
    let career = team.managerId ? this.world.managers[team.managerId] : null;
    if (!career) {
      career = createManagerCareerForTeam(team, Date.now(), uid);
      this.world.managers[career.id] = career;
    }
    career.styleBonus = styleBonus;
    team.managerStyle = styleBonus;
    this.saveNow();
    return { career, team };
  }

  public requestManagerJobOffers(ownerUid: string) {
    const now = Date.now();
    const team = this.getHumanTeam(ownerUid);
    this.world.managers = this.world.managers ?? {};
    this.world.managerJobOffers = this.world.managerJobOffers ?? [];
    let career = team.managerId ? this.world.managers[team.managerId] : null;
    if (!career) {
      career = createManagerCareerForTeam(team, now, uid);
      this.world.managers[career.id] = career;
    }
    const allTeams = Object.values(this.world.teams);
    const created: ManagerJobOffer[] = [];
    for (let i = 0; i < 2; i++) {
      const offer = maybeGenerateJobOfferForHuman(
        career,
        team,
        allTeams,
        this.world.managerJobOffers,
        now,
        uid
      );
      if (offer) {
        this.world.managerJobOffers.unshift(offer);
        created.push(offer);
      }
    }
    this.world.managerJobOffers = this.world.managerJobOffers.slice(0, 60);
    this.saveNow();
    const activeOffers = this.world.managerJobOffers.filter(
      (o) => o.targetManagerId === career!.id && o.status === 'pending' && o.expiresAt > now
    );
    return { offers: activeOffers, newlyCreated: created.length };
  }

  public respondManagerJobOffer(
    ownerUid: string,
    offerId: string,
    action: 'accept' | 'reject'
  ) {
    const now = Date.now();
    const currentTeam = this.getHumanTeam(ownerUid);
    this.world.managers = this.world.managers ?? {};
    this.world.managerJobOffers = this.world.managerJobOffers ?? [];
    const career = currentTeam.managerId ? this.world.managers[currentTeam.managerId] : null;
    if (!career) {
      throw new Error('Perfil de carreira de manager não encontrado.');
    }
    const offer = this.world.managerJobOffers.find(
      (o) => o.id === offerId && o.targetManagerId === career.id
    );
    if (!offer || offer.status !== 'pending' || offer.expiresAt <= now) {
      throw new Error('Proposta de emprego não encontrada ou expirada.');
    }

    if (action === 'reject') {
      offer.status = 'rejected';
      this.saveNow();
      return { action: 'rejected', team: currentTeam, career };
    }

    const newTeam = this.world.teams[offer.fromTeamId];
    if (!newTeam || newTeam.isHuman) {
      offer.status = 'expired';
      this.saveNow();
      throw new Error('Este clube já foi assumido por outro manager humano.');
    }

    // Close tenure at currentTeam & hand currentTeam back to an AI manager
    const curTenure = career.clubsHistory.find((h) => h.teamId === currentTeam.id && !h.leftAt);
    if (curTenure) curTenure.leftAt = now;

    const displacedAiMgr = newTeam.managerId ? this.world.managers[newTeam.managerId] : null;
    currentTeam.isHuman = false;
    currentTeam.ownerUid = null;
    if (displacedAiMgr && !displacedAiMgr.isHuman) {
      const oldNewTenure = displacedAiMgr.clubsHistory.find((h) => h.teamId === newTeam.id && !h.leftAt);
      if (oldNewTenure) oldNewTenure.leftAt = now;
      displacedAiMgr.currentTeamId = currentTeam.id;
      displacedAiMgr.clubsHistory.push({
        teamId: currentTeam.id,
        teamName: currentTeam.name,
        teamTag: currentTeam.tag,
        division: currentTeam.division,
        joinedAt: now,
        leftAt: null,
        wins: 0,
        titles: 0,
      });
      currentTeam.managerId = displacedAiMgr.id;
      currentTeam.managerName = displacedAiMgr.name;
      currentTeam.managerLevel = displacedAiMgr.level;
      currentTeam.managerReputation = displacedAiMgr.reputation;
      currentTeam.managerStyle = displacedAiMgr.styleBonus;
    } else {
      const replacementAi = createManagerCareerForTeam(
        { ...currentTeam, isHuman: false, ownerUid: null, managerId: undefined, managerName: `Dir. ${currentTeam.tag}` },
        now,
        uid
      );
      this.world.managers[replacementAi.id] = replacementAi;
      currentTeam.managerId = replacementAi.id;
      currentTeam.managerName = replacementAi.name;
      currentTeam.managerLevel = replacementAi.level;
      currentTeam.managerReputation = replacementAi.reputation;
      currentTeam.managerStyle = replacementAi.styleBonus;
    }

    // Transfer human manager to newTeam!
    newTeam.isHuman = true;
    newTeam.ownerUid = ownerUid;
    newTeam.managerId = career.id;
    newTeam.managerName = career.name;
    newTeam.managerLevel = career.level;
    newTeam.managerReputation = career.reputation;
    newTeam.managerStyle = career.styleBonus;
    newTeam.cash += offer.signingBonus;
    newTeam.lastSeenOnlineAt = now;

    career.currentTeamId = newTeam.id;
    career.clubsHistory.push({
      teamId: newTeam.id,
      teamName: newTeam.name,
      teamTag: newTeam.tag,
      division: newTeam.division,
      joinedAt: now,
      leftAt: null,
      wins: 0,
      titles: 0,
    });
    grantManagerCareerXp(career, newTeam, { xpGain: 120, repDelta: 3 });

    offer.status = 'accepted';
    for (const other of this.world.managerJobOffers) {
      if (other.targetManagerId === career.id && other.status === 'pending') {
        other.status = 'expired';
      }
    }

    this.pushNews(
      'MERCADO',
      `TROCA DE CLUBE: Manager ${career.name} (Nv.${career.level}) deixa ${currentTeam.tag} e assume a ${newTeam.name}!`,
      `O manager humano aceitou proposta oficial para comandar a organização na Divisão ${newTeam.division} com aporte inicial de +$${offer.signingBonus.toLocaleString('pt-BR')} em caixa.`,
      [newTeam.id, currentTeam.id],
      now
    );
    this.saveNow();
    return { action: 'accepted', team: newTeam, career, signingBonus: offer.signingBonus };
  }

  public hireCoach(ownerUid: string, coachId: string) {
    const now = Date.now();
    const team = this.getHumanTeam(ownerUid);
    this.world.coaches = this.world.coaches ?? {};
    const coach = this.world.coaches[coachId];
    if (!coach) throw new Error('Técnico não encontrado no mercado.');
    if (coach.teamId === team.id) throw new Error('Este técnico já comanda sua equipe.');
    if (coach.teamId && this.world.teams[coach.teamId]?.isHuman) {
      throw new Error('Não é possível pagar multa direta em técnico de outro manager humano.');
    }

    const cost = coach.teamId ? coach.buyoutFee : Math.round(coach.salary * 4);
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente. Custo de contratação: $${cost.toLocaleString('pt-BR')}.`);
    }

    const prevClub = coach.teamId ? this.world.teams[coach.teamId] : null;
    const oldCoach = team.coachId ? this.world.coaches[team.coachId] : null;

    team.cash -= cost;
    if (prevClub) {
      prevClub.cash += cost;
      prevClub.coachId = null;
      prevClub.coachRating = undefined;
      prevClub.coachSpecialty = null;
    }
    if (oldCoach) {
      oldCoach.teamId = null;
    }

    coach.teamId = team.id;
    coach.contractSeasonsLeft = 3;
    team.coachId = coach.id;
    team.coachName = coach.name;
    team.coachRating = coach.rating;
    team.coachSpecialty = coach.specialty;
    team.coachChangesCount = (team.coachChangesCount ?? 0) + 1;

    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.pushNews(
      'MERCADO',
      `NOVO TÉCNICO: ${team.name} [${team.tag}] contrata ${coach.name} (${coach.rating} OVR · ${coach.specialty})!`,
      prevClub
        ? `A organização pagou $${cost.toLocaleString('pt-BR')} de multa à ${prevClub.tag} pelo novo comandante técnico.`
        : `Contratado livre no mercado por $${cost.toLocaleString('pt-BR')} em luvas para liderar a comissão técnica.`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, coach, cost };
  }

  public fireCoach(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    this.world.coaches = this.world.coaches ?? {};
    const coach = team.coachId ? this.world.coaches[team.coachId] : null;
    if (!coach) throw new Error('Sua equipe não possui técnico contratado no momento.');
    coach.teamId = null;
    team.coachId = null;
    team.coachName = 'Sem Técnico';
    team.coachRating = undefined;
    team.coachSpecialty = null;
    this.saveNow();
    return { team, firedCoach: coach };
  }

  public signPreContract(ownerUid: string, playerId: string) {
    const now = Date.now();
    const buyer = this.getHumanTeam(ownerUid);
    const player = this.world.players[playerId];
    if (!player || !player.teamId) {
      throw new Error('Jogador elegível não encontrado.');
    }
    if (player.teamId === buyer.id) {
      throw new Error('Este jogador já pertence ao seu clube.');
    }
    if (player.isStandIn || player.loanedFromTeamId) {
      throw new Error('Jogadores emprestados ou stand-ins não são elegíveis para pré-contrato.');
    }
    if (this.isPlayerShieldedFromPoaching(player)) {
      const ownerClub = this.world.teams[player.teamId];
      throw new Error(
        `${player.nickname} está BLINDADO na [${ownerClub?.tag ?? 'equipe atual'}] (contratado via Leilão, Agente Livre ou Transferência) e não pode ser contratado novamente por outro clube.`
      );
    }
    if ((player.contractSeasonsLeft ?? 2) > 1) {
      throw new Error('Pré-contrato só pode ser assinado quando falta 1 temporada ou menos no vínculo atual.');
    }
    if (player.preContractTeamId) {
      throw new Error(
        `${player.nickname} já assinou pré-contrato com [${player.preContractTeamTag ?? 'outro clube'}].`
      );
    }

    const signingBonus = Math.max(15_000, Math.round((player.marketValue * 0.14) / 1000) * 1000);
    if (buyer.cash < signingBonus) {
      throw new Error(`Saldo insuficiente para luvas do pré-contrato ($${signingBonus.toLocaleString('pt-BR')}).`);
    }

    const seller = this.world.teams[player.teamId];
    buyer.cash -= signingBonus;
    player.preContractTeamId = buyer.id;
    player.preContractTeamTag = buyer.tag;
    player.preContractSignedAt = now;
    player.preContractSalary = Math.round(player.salary * 1.12);
    player.preContractSigningBonus = signingBonus;

    if (seller?.isHuman) {
      this.pushTeamNotification(
        seller.id,
        {
          category: 'market',
          title: `Alerta: ${player.nickname} assinou pré-contrato com [${buyer.tag}]`,
          body: `${buyer.name} fechou pré-contrato com ${player.nickname}. Ele sairá gratuitamente na virada de temporada!`,
          actionTab: 'market',
        },
        now
      );
    }

    this.recordDailyMissionProgress(buyer.id, 'club_action', 1, now);
    this.pushNews(
      'MERCADO',
      `PRÉ-CONTRATO ASSINADO: ${buyer.name} [${buyer.tag}] garante ${player.nickname} (${player.role} · ${player.overall} OVR) para a próxima temporada!`,
      `O clube pagou apenas $${signingBonus.toLocaleString('pt-BR')} em luvas (sem taxa de transferência) pelo atleta em último ano de contrato na ${seller?.tag ?? 'equipe atual'}.`,
      [buyer.id, player.teamId],
      now
    );
    this.saveNow();
    return { team: buyer, player, signingBonus };
  }

  public upgradeFanStoreProduct(ownerUid: string, productKey: FanStoreProductKey) {
    const now = Date.now();
    const team = this.getHumanTeam(ownerUid);
    const spec = FAN_STORE_CATALOG.find((s) => s.key === productKey);
    if (!spec) throw new Error('Produto da Loja da Torcida inválido.');
    team.fanStore = team.fanStore ?? createDefaultFanStore(team, now);

    const curLvl = team.fanStore.productLevels[productKey] ?? 0;
    if (curLvl >= spec.maxLevel) {
      throw new Error(`${spec.name} já atingiu o nível máximo (Nv.${spec.maxLevel}).`);
    }
    const cost = getFanStoreProductUpgradeCost(productKey, curLvl);
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente. Custo: $${cost.toLocaleString('pt-BR')}.`);
    }

    team.cash -= cost;
    team.fanStore.productLevels[productKey] = curLvl + 1;
    if (productKey === 'socio_torcedor') {
      team.fanStore.socioMembers += randInt(35, 90);
    }
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, fanStore: team.fanStore, productKey, newLevel: curLvl + 1, cost };
  }

  public setFanStorePriceTier(ownerUid: string, priceTier: FanStorePriceTier) {
    const now = Date.now();
    const team = this.getHumanTeam(ownerUid);
    if (!['acessivel', 'padrao', 'premium'].includes(priceTier)) {
      throw new Error('Faixa de preço inválida.');
    }
    team.fanStore = team.fanStore ?? createDefaultFanStore(team, now);
    team.fanStore.priceTier = priceTier;
    this.saveNow();
    return { team, fanStore: team.fanStore };
  }

  // ===================== V10: ARENAS (2k -> 205k+ SEATS), COMPANIES, CITY CRISES, OFFICE UPGRADES & SUPER ADMIN =====================

  private getRoundDurationMs(): number {
    return clamp(Math.round(this.world.roundDurationMs ?? ROUND_DURATION_MS), 3000, 60000);
  }

  private ensureV10SystemsInitialized(now: number) {
    // 1. Ensure City Economic Crisis fields exist on all cities
    if (!this.world.cities) {
      this.world.cities = createInitialCityStates(now);
    }
    for (const c of Object.values(this.world.cities)) {
      ensureCityCrisisDefaults(c);
    }

    // Seed 2 mild/moderate city recessions on first V10 boot so the world economy feels immediately alive
    const citiesList = Object.values(this.world.cities);
    const hasAnyCrisis = citiesList.some(
      (c) => c.economicStatus === 'recessao' || c.economicStatus === 'crise'
    );
    if (!hasAnyCrisis && citiesList.length >= 6) {
      const candidates = [...citiesList].sort((a, b) => a.economyIndex - b.economyIndex).slice(0, 2);
      candidates.forEach((c, idx) => {
        triggerCityCrisis(
          c,
          idx === 0 ? 46 : 32,
          idx === 0
            ? 'Inflação de energia e custos de infraestrutura pressionam as organizações locais.'
            : 'Retração temporária de patrocinadores regionais eleva o custo operacional na cidade.',
          now
        );
      });
    }

    // 2. Ensure Global Arena Listings exist
    if (!Array.isArray(this.world.arenaListings) || this.world.arenaListings.length === 0) {
      this.world.arenaListings = createInitialArenaListings();
    }

    // 3. Give top AI clubs starter/mid arenas so the global stadium ecosystem is populated immediately
    const teamsWithArena = Object.values(this.world.teams).filter((t) => Boolean(t.arena)).length;
    if (teamsWithArena === 0) {
      const topAi = Object.values(this.world.teams)
        .filter((t) => !t.isHuman)
        .sort((a, b) => a.division - b.division || b.vrsPoints - a.vrsPoints);
      topAi.slice(0, 12).forEach((t, idx) => {
        const listing = this.world.arenaListings!.find((l) => !l.ownerTeamId && l.cityId === t.hqCityId)
          ?? this.world.arenaListings!.find((l) => !l.ownerTeamId);
        if (listing && idx < 6) {
          listing.ownerTeamId = t.id;
          t.arena = createArenaFromListing(listing, 'owned', uid('arena'), now);
        } else if (idx < 12) {
          const seatLv = t.division === 1 ? 6 : t.division === 2 ? 4 : 2;
          t.arena = createOwnedArenaFromScratch({
            id: uid('arena'),
            name: `${t.name} Arena`,
            cityId: t.hqCityId || 'sao_paulo',
            seatingLevel: seatLv,
            now,
          });
        }
      });
    }

    // 4. Ensure Autonomous Companies / Holdings exist
    if (!this.world.companies || Object.keys(this.world.companies).length === 0) {
      this.world.companies = createInitialCompanies(now);
    }
  }

  private getArenaModLevel(arena: ClubArenaState, key: ArenaModuleKey): number {
    switch (key) {
      case 'seating':
        return arena.seatingLevel ?? 1;
      case 'stage':
        return arena.stageLevel ?? 1;
      case 'vip':
        return arena.vipLevel ?? 1;
      case 'merchMall':
        return arena.merchMallLevel ?? 1;
      case 'acoustics':
        return arena.acousticsLevel ?? 1;
    }
  }

  private setArenaModLevel(arena: ClubArenaState, key: ArenaModuleKey, nextLevel: number): void {
    switch (key) {
      case 'seating':
        arena.seatingLevel = nextLevel;
        arena.capacity = getArenaSeatCapacity(nextLevel);
        break;
      case 'stage':
        arena.stageLevel = nextLevel;
        break;
      case 'vip':
        arena.vipLevel = nextLevel;
        break;
      case 'merchMall':
        arena.merchMallLevel = nextLevel;
        break;
      case 'acoustics':
        arena.acousticsLevel = nextLevel;
        break;
    }
    arena.weeklyUpkeep = computeArenaWeeklyUpkeep(arena);
  }

  private runV10EcosystemTick(now: number, autonomousClubs: Team[]) {
    this.ensureV10SystemsInitialized(now);

    // A. Autonomous Companies: Presidents evaluate cash & invest in clubs, Arena Naming Rights, City Relief, or Level Upgrades!
    if (this.world.companies && Object.keys(this.world.companies).length > 0 && Math.random() < 0.62) {
      const actionsCount = runAutonomousCompanyTick({
        companies: this.world.companies,
        teams: this.world.teams,
        cities: this.world.cities ?? {},
        now,
        pushNews: (headline, body, teamIds) => this.pushNews('MERCADO', headline, body, teamIds, now),
      });
      if (actionsCount > 0) {
        this.dirty = true;
      }
    }

    // B. Club Arena Adoption & Upgrades for ALL divisions + offline human clubs (pushing past 100,000–205,000+ seats!)
    if (autonomousClubs.length > 0 && Math.random() < 0.65) {
      const arenaActorsCount = Math.min(2, autonomousClubs.length);
      for (let aIdx = 0; aIdx < arenaActorsCount; aIdx++) {
        const club = pick(autonomousClubs);
        if (!club.arena) {
          const freeListing =
            (this.world.arenaListings ?? []).find((l) => !l.ownerTeamId && l.cityId === club.hqCityId) ??
            (this.world.arenaListings ?? []).find((l) => !l.ownerTeamId);
          const scratchCost = getArenaBuildFromScratchCost(1);
          if (freeListing && club.cash >= freeListing.buyPrice + 25_000) {
            club.cash -= freeListing.buyPrice;
            freeListing.ownerTeamId = club.id;
            club.arena = createArenaFromListing(freeListing, 'owned', uid('arena'), now);
            if (club.isHuman) {
              this.recordOfflineAutopilotAction(club, `Comprou estádio ${freeListing.name} (${club.arena.capacity.toLocaleString('pt-BR')} lugares)`, now, 'club', 'hq');
            }
            this.pushNews(
              'MERCADO',
              `ESTÁDIO ADQUIRIDO: ${club.name} compra ${freeListing.name} (${club.arena.capacity.toLocaleString('pt-BR')} lugares)!`,
              `O clube investiu $${freeListing.buyPrice.toLocaleString('pt-BR')} para ter casa própria e lucrar com bilheteria de grandes torneios.`,
              [club.id],
              now
            );
            this.dirty = true;
          } else if (club.cash >= scratchCost + 25_000) {
            club.cash -= scratchCost;
            club.arena = createOwnedArenaFromScratch({
              id: uid('arena'),
              name: `${club.name} Stadium`,
              cityId: club.hqCityId || 'sao_paulo',
              seatingLevel: 1,
              now,
            });
            if (club.isHuman) {
              this.recordOfflineAutopilotAction(club, `Construiu estádio próprio ${club.arena.name}`, now, 'club', 'hq');
            }
            this.dirty = true;
          } else if (freeListing && club.cash >= freeListing.rentPerSeason + 25_000) {
            club.cash -= freeListing.rentPerSeason;
            if (!freeListing.renterTeamIds.includes(club.id)) freeListing.renterTeamIds.push(club.id);
            club.arena = createArenaFromListing(freeListing, 'rented', uid('arena'), now);
            if (club.isHuman) {
              this.recordOfflineAutopilotAction(club, `Alugou arena ${freeListing.name}`, now, 'club', 'hq');
            }
            this.dirty = true;
          }
        } else if (club.arena.mode === 'owned') {
          const mods: ArenaModuleKey[] = ['seating', 'stage', 'vip', 'merchMall', 'acoustics'];
          const targetMod = mods
            .filter((k) => {
              const spec = ARENA_MODULES_CATALOG.find((s) => s.key === k)!;
              return this.getArenaModLevel(club.arena!, k) < spec.maxLevel;
            })
            .sort((a, b) => this.getArenaModLevel(club.arena!, a) - this.getArenaModLevel(club.arena!, b))[0];
          if (targetMod) {
            const curLv = this.getArenaModLevel(club.arena, targetMod);
            const cost = getArenaModuleUpgradeCost(targetMod, curLv);
            if (club.cash >= cost + 25_000) {
              club.cash -= cost;
              this.setArenaModLevel(club.arena, targetMod, curLv + 1);
              if (club.isHuman) {
                this.recordOfflineAutopilotAction(club, `Evoluiu estádio (${targetMod} Nv.${curLv + 1} · ${club.arena.capacity.toLocaleString('pt-BR')} lugares)`, now, 'club', 'hq');
              }
              if (targetMod === 'seating' && club.arena.capacity >= 100_000 && getArenaSeatCapacity(curLv) < 100_000) {
                this.pushNews(
                  'TEMPORADA',
                  `MEGAESTÁDIO 100K+: ${club.name} expande ${club.arena.name} para ${club.arena.capacity.toLocaleString('pt-BR')} lugares!`,
                  `A nova ampliação coloca a casa da ${club.tag} entre os maiores palcos de esports do planeta.`,
                  [club.id],
                  now
                );
              }
              this.dirty = true;
            }
          }
        }
      }
    }

    // C. International Office Upgrades (Nv. 1 -> 10 with cash for ALL divisions + offline human clubs!)
    if (autonomousClubs.length > 0 && Math.random() < 0.48) {
      const offClubs = autonomousClubs.filter((t) => (t.offices?.length ?? 0) > 0);
      const offClub = offClubs.length > 0 ? pick(offClubs) : null;
      if (offClub && offClub.offices && offClub.offices.length > 0) {
        const off = offClub.offices.find((o) => (o.level ?? 1) < 10);
        if (off) {
          const curLv = off.level ?? 1;
          const cost = Math.round(75_000 * Math.pow(1.68, curLv - 1));
          if (offClub.cash >= cost + 25_000) {
            offClub.cash -= cost;
            off.level = curLv + 1;
            if (offClub.isHuman) {
              this.recordOfflineAutopilotAction(offClub, `Evoluiu escritório (${off.cityId}) para Nv.${curLv + 1}`, now, 'club', 'cities');
            }
            this.dirty = true;
          }
        }
      }
    }

    // D. Dynamic City Economic Crises & Club Relief Programs (AI + offline human clubs!)
    const citiesList = Object.values(this.world.cities ?? {});
    if (citiesList.length > 0) {
      const activeCrises = citiesList.filter(
        (c) => c.economicStatus === 'crise' || c.economicStatus === 'recessao'
      );
      // Small chance to trigger a new city crisis if fewer than 4 cities are currently struggling
      if (activeCrises.length < 4 && Math.random() < 0.045) {
        const healthy = citiesList.filter((c) => c.economicStatus === 'estavel' || c.economicStatus === 'boom');
        if (healthy.length > 0) {
          const targetCity = pick(healthy);
          const reasons = [
            'Crise energética e aumento de impostos municipais elevam o custo operacional dos clubes locais.',
            'Queda temporária do mercado corporativo reduz patrocínios locais e encarece aluguéis na região.',
            'Instabilidade cambial encarece equipamentos, viagens e manutenção das sedes nesta cidade.',
          ];
          const sev = randInt(35, 72);
          triggerCityCrisis(targetCity, sev, pick(reasons), now);
          const spec = CITIES_BY_ID[targetCity.cityId];
          this.pushNews(
            'TEMPORADA',
            `ALERTA ECONÔMICO: ${spec?.name ?? targetCity.cityId} entra em ${targetCity.economicStatus === 'crise' ? 'CRISE' : 'RECESSÃO'} (Custos +${Math.round(((targetCity.upkeepCostMultiplier ?? 1) - 1) * 100)}%)!`,
            `${targetCity.crisisReason} Clubes e Empresas podem investir em Fomento Local na aba Cidades para recuperar a economia.`,
            [],
            now
          );
          this.dirty = true;
        }
      }

      // Clubs headquartered in a crisis city can invest in local relief to help recover the city
      if (activeCrises.length > 0 && Math.random() < 0.28) {
        const crisisCity = pick(activeCrises);
        const localRichClub = autonomousClubs.find(
          (t) =>
            (t.hqCityId === crisisCity.cityId || (t.offices ?? []).some((o) => o.cityId === crisisCity.cityId)) &&
            t.cash >= 180_000
        );
        if (localRichClub) {
          const amount = localRichClub.cash >= 500_000 ? 150_000 : 80_000;
          localRichClub.cash -= amount;
          const res = applyCityReliefInvestment(
            crisisCity,
            { id: localRichClub.id, name: localRichClub.name, type: 'team' },
            amount,
            now
          );
          localRichClub.fanbase = (localRichClub.fanbase ?? 3000) + res.fanbaseBonus;
          if (localRichClub.isHuman) {
            const spec = CITIES_BY_ID[crisisCity.cityId];
            this.recordOfflineAutopilotAction(localRichClub, `Investiu $${amount.toLocaleString('pt-BR')} em fomento econômico em ${spec?.name ?? crisisCity.cityId}`, now, 'club', 'cities');
          }
          if (res.recovered) {
            const spec = CITIES_BY_ID[crisisCity.cityId];
            this.pushNews(
              'TEMPORADA',
              `RECUPERAÇÃO ECONÔMICA: ${localRichClub.name} ajuda ${spec?.name ?? crisisCity.cityId} a superar a crise!`,
              `Após aporte de $${amount.toLocaleString('pt-BR')} em fomento local, os custos operacionais voltaram ao normal na cidade.`,
              [localRichClub.id],
              now
            );
          }
          this.dirty = true;
        }
      }
    }
  }

  // ---- CLUB ARENA / STADIUM PUBLIC ACTIONS ----

  public rentArena(ownerUid: string, listingId: string) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const team = this.getHumanTeam(ownerUid);
    const listing = (this.world.arenaListings ?? []).find((l) => l.id === listingId);
    if (!listing) throw new Error('Arena não encontrada no catálogo global.');
    if (team.arena?.mode === 'owned') {
      throw new Error('Seu clube já é dono de uma arena própria. Evolua seus módulos ou gerencie sua casa atual.');
    }
    const deposit = listing.rentPerSeason;
    if (team.cash < deposit) {
      throw new Error(`Saldo insuficiente para aluguel da arena ($${deposit.toLocaleString('pt-BR')}).`);
    }
    team.cash -= deposit;
    if (!listing.renterTeamIds.includes(team.id)) listing.renterTeamIds.push(team.id);
    team.arena = createArenaFromListing(listing, 'rented', uid('arena'), now);
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.pushNews(
      'MERCADO',
      `NOVA CASA: ${team.name} [${team.tag}] assina aluguel da ${listing.name} (${team.arena.capacity.toLocaleString('pt-BR')} lugares)!`,
      `O clube passa a jogar com mando de campo reforçado e faturar bilheteria nas partidas oficiais.`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, arena: team.arena, cost: deposit };
  }

  public buyArenaListing(ownerUid: string, listingId: string) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const team = this.getHumanTeam(ownerUid);
    const listing = (this.world.arenaListings ?? []).find((l) => l.id === listingId);
    if (!listing) throw new Error('Arena não encontrada no catálogo global.');
    if (listing.ownerTeamId && listing.ownerTeamId !== team.id) {
      const ownerTag = this.world.teams[listing.ownerTeamId]?.tag ?? 'rival';
      throw new Error(`Esta arena já pertence ao clube [${ownerTag}].`);
    }
    if (team.cash < listing.buyPrice) {
      throw new Error(`Saldo insuficiente. Preço de compra: $${listing.buyPrice.toLocaleString('pt-BR')}.`);
    }
    team.cash -= listing.buyPrice;
    listing.ownerTeamId = team.id;
    team.arena = createArenaFromListing(listing, 'owned', uid('arena'), now);
    team.arena.weeklyUpkeep = computeArenaWeeklyUpkeep(team.arena);
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.pushNews(
      'MERCADO',
      `COMPRA DE ESTÁDIO: ${team.name} [${team.tag}] adquire ${listing.name} por $${listing.buyPrice.toLocaleString('pt-BR')}!`,
      `Agora proprietário definitivo, o clube pode expandir a capacidade além de 100.000 lugares, vender Naming Rights e lucrar com bilheteria VIP.`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, arena: team.arena, cost: listing.buyPrice };
  }

  public buildArenaFromScratch(ownerUid: string, arenaName: string, cityId?: string) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const team = this.getHumanTeam(ownerUid);
    const cleanName = arenaName.trim().slice(0, 42);
    if (cleanName.length < 3) {
      throw new Error('Informe um nome válido para o novo estádio (mínimo 3 caracteres).');
    }
    const targetCityId = cityId && CITIES_BY_ID[cityId] ? cityId : team.hqCityId || 'sao_paulo';
    const cost = getArenaBuildFromScratchCost(1);
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente para construir do zero ($${cost.toLocaleString('pt-BR')}).`);
    }
    team.cash -= cost;
    team.arena = createOwnedArenaFromScratch({
      id: uid('arena'),
      name: cleanName,
      cityId: targetCityId,
      seatingLevel: 1,
      now,
    });
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    const citySpec = CITIES_BY_ID[targetCityId];
    this.pushNews(
      'TEMPORADA',
      `ESTÁDIO PRÓPRIO INAUGURADO: ${team.name} constrói "${cleanName}" em ${citySpec?.name ?? targetCityId}!`,
      `Obra inicial de $${cost.toLocaleString('pt-BR')} inaugurada! O clube já pode evoluir arquibancadas até 205.000+ lugares, palco LAN e camarotes VIP.`,
      [team.id],
      now
    );
    this.saveNow();
    return { team, arena: team.arena, cost };
  }

  public upgradeArenaModule(ownerUid: string, moduleKey: ArenaModuleKey) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const team = this.getHumanTeam(ownerUid);
    if (!team.arena) {
      throw new Error('Seu clube ainda não possui arena. Alugue, compre ou construa uma arena primeiro.');
    }
    if (team.arena.mode !== 'owned') {
      throw new Error('Apenas estádios próprios podem receber obras de expansão. Compre uma arena ou construa a sua do zero!');
    }
    const spec = ARENA_MODULES_CATALOG.find((s) => s.key === moduleKey);
    if (!spec) throw new Error('Módulo de arena inválido.');
    const curLv = this.getArenaModLevel(team.arena, moduleKey);
    if (curLv >= spec.maxLevel) {
      throw new Error(`${spec.name} já está no nível máximo (Nv.${spec.maxLevel}).`);
    }
    const cost = getArenaModuleUpgradeCost(moduleKey, curLv);
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente para obra ($${cost.toLocaleString('pt-BR')}).`);
    }
    team.cash -= cost;
    this.setArenaModLevel(team.arena, moduleKey, curLv + 1);
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);

    if (moduleKey === 'seating' && team.arena.capacity >= 100_000 && getArenaSeatCapacity(curLv) < 100_000) {
      this.pushNews(
        'TEMPORADA',
        `COLISEU 100K+: ${team.name} amplia ${team.arena.name} para ${team.arena.capacity.toLocaleString('pt-BR')} lugares!`,
        `Um marco histórico do esports mundial! A arena agora comporta mais de 100 mil torcedores em dias de jogo.`,
        [team.id],
        now
      );
    }
    this.saveNow();
    return { team, arena: team.arena, moduleKey, newLevel: curLv + 1, cost };
  }

  public toggleArenaRental(ownerUid: string) {
    const team = this.getHumanTeam(ownerUid);
    if (!team.arena || team.arena.mode !== 'owned') {
      throw new Error('Apenas proprietários de arena podem habilitar sublocação para outros clubes.');
    }
    team.arena.openForRental = !team.arena.openForRental;
    this.saveNow();
    return { team, arena: team.arena };
  }

  public upgradeInternationalOffice(ownerUid: string, cityId: string) {
    const now = Date.now();
    const team = this.getHumanTeam(ownerUid);
    const office = (team.offices ?? []).find((o) => o.cityId === cityId);
    if (!office) throw new Error('Escritório internacional não encontrado nesta cidade.');
    const curLv = office.level ?? 1;
    if (curLv >= 10) {
      throw new Error('Este escritório internacional já está no nível máximo (Nv.10).');
    }
    const cost = Math.round(75_000 * Math.pow(1.68, curLv - 1));
    if (team.cash < cost) {
      throw new Error(`Saldo insuficiente para expandir o escritório ($${cost.toLocaleString('pt-BR')}).`);
    }
    team.cash -= cost;
    office.level = curLv + 1;
    office.weeklyUpkeep = Math.round(office.weeklyUpkeep * 1.12);
    const cityState = this.getCityStateOrDefault(cityId);
    cityState.hypeIndex = clamp(cityState.hypeIndex + 2, 30, 100);
    cityState.lastUpdatedAt = now;
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, office, cost };
  }

  public investCityRelief(ownerUid: string, cityId: string, amount: number) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const team = this.getHumanTeam(ownerUid);
    const city = this.world.cities?.[cityId];
    if (!city) throw new Error('Cidade não encontrada.');
    const parsedAmount = Math.round(Number(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 25_000 || parsedAmount > 5_000_000) {
      throw new Error('Valor de fomento deve ser entre $25.000 e $5.000.000.');
    }
    if (team.cash < parsedAmount) {
      throw new Error(`Saldo insuficiente. Necessário $${parsedAmount.toLocaleString('pt-BR')}.`);
    }
    team.cash -= parsedAmount;
    const res = applyCityReliefInvestment(
      city,
      { id: team.id, name: `${team.name} [${team.tag}]`, type: 'team' },
      parsedAmount,
      now
    );
    const fanGain = res.fanbaseBonus;
    team.fanbase = (team.fanbase ?? 3000) + fanGain;
    if (team.managerId && this.world.managers?.[team.managerId]) {
      grantManagerCareerXp(this.world.managers[team.managerId], team, {
        xpGain: Math.min(250, Math.round(parsedAmount / 1500)),
        repDelta: Math.min(4, Number((parsedAmount / 120_000).toFixed(1))),
      });
    }
    const spec = CITIES_BY_ID[cityId];
    this.pushNews(
      'TEMPORADA',
      res.recovered
        ? `FOMENTO LOCAL: ${team.name} salva economia de ${spec?.name ?? cityId}!`
        : `APOIO ECONÔMICO: ${team.name} investe $${parsedAmount.toLocaleString('pt-BR')} em ${spec?.name ?? cityId}`,
      `Severidade reduzida em -${res.severityReduced} pts · Clube ganha +${fanGain.toLocaleString('pt-BR')} fãs e reputação local.`,
      [team.id],
      now
    );
    this.recordDailyMissionProgress(team.id, 'club_action', 1, now);
    this.saveNow();
    return { team, city, ...res, fanGain };
  }

  // ===================== SUPER ADMIN V10 ACTIONS =====================

  public adminExportWorldBackup(adminEmail: string) {
    this.recordAdminLog(adminEmail, 'Backup Mundial', 'Download manual do world-state.json realizado');
    this.saveNow();
    return {
      exportedAt: Date.now(),
      version: this.world.version,
      seasonNumber: this.world.seasonNumber,
      world: this.world,
    };
  }

  public adminRestoreWorldBackup(adminEmail: string, rawPayload: unknown) {
    const now = Date.now();
    if (!rawPayload || typeof rawPayload !== 'object') {
      throw new Error('Arquivo de backup JSON inválido.');
    }
    const obj = rawPayload as Record<string, unknown>;
    const candidate = (obj.world && typeof obj.world === 'object' ? obj.world : obj) as Partial<PersistentWorld>;
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      !candidate.teams ||
      typeof candidate.teams !== 'object' ||
      !candidate.players ||
      typeof candidate.players !== 'object' ||
      Object.keys(candidate.teams).length < 10
    ) {
      throw new Error('Estrutura de backup inválida: faltam clubes (teams) ou atletas (players).');
    }

    // Automatic pre-restore safety snapshot before overwriting active state
    try {
      const safetyPath = path.join(DATA_DIR, 'world-state.pre-restore.bak.json');
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(safetyPath, JSON.stringify(this.world));
    } catch {
      // Non-fatal if pre-restore copy fails
    }

    this.world = candidate as PersistentWorld;
    this.world.version = Math.max(10, Number(this.world.version) || 10);
    this.world.lastTickAt = now;
    this.ensureDivisionCyclesInitialized();
    this.ensureV9SystemsInitialized(now);
    this.ensureV10SystemsInitialized(now);
    this.recomputeVrsRanks();
    this.recordAdminLog(
      adminEmail,
      'Restaurar Backup',
      `Backup restaurado (Temp. ${this.world.seasonNumber} · ${Object.keys(this.world.teams).length} clubes · ${Object.keys(this.world.players).length} atletas)`
    );
    this.publicSnapshotCache = null;
    this.saveSync(this.world);
    return {
      ok: true,
      seasonNumber: this.world.seasonNumber,
      teamsCount: Object.keys(this.world.teams).length,
      playersCount: Object.keys(this.world.players).length,
    };
  }

  public adminSetWorldConfig(
    adminEmail: string,
    params: {
      roundDurationMs?: number;
      manualRosterLock?: boolean | null;
      solidarityAdd?: number;
    }
  ) {
    const changes: string[] = [];
    if (params.roundDurationMs !== undefined && Number.isFinite(Number(params.roundDurationMs))) {
      this.world.roundDurationMs = clamp(Math.round(Number(params.roundDurationMs)), 3000, 60000);
      changes.push(`Velocidade Round=${Math.round(this.world.roundDurationMs / 1000)}s`);
    }
    if (params.manualRosterLock !== undefined) {
      this.world.manualRosterLock = params.manualRosterLock;
      changes.push(
        `Roster Lock=${
          params.manualRosterLock === null
            ? 'Automático'
            : params.manualRosterLock
            ? 'FORÇADO BLOQUEADO'
            : 'FORÇADO LIBERADO'
        }`
      );
    }
    if (params.solidarityAdd !== undefined && Number.isFinite(Number(params.solidarityAdd)) && Number(params.solidarityAdd) !== 0) {
      const add = clamp(Math.round(Number(params.solidarityAdd)), -5_000_000, 50_000_000);
      this.world.solidarityFundPool = Math.max(0, (this.world.solidarityFundPool ?? 0) + add);
      changes.push(`Fundo Solidariedade=${this.world.solidarityFundPool.toLocaleString('pt-BR')}`);
    }
    if (changes.length === 0) throw new Error('Nenhuma configuração válida informada.');
    this.recordAdminLog(adminEmail, 'Config Global', changes.join(' · '));
    this.saveNow();
    return {
      roundDurationMs: this.getRoundDurationMs(),
      manualRosterLock: this.world.manualRosterLock ?? null,
      solidarityFundPool: this.world.solidarityFundPool ?? 0,
    };
  }

  public adminSetDailyWeaponMeta(adminEmail: string, metaId: string) {
    const now = Date.now();
    const spec = DAILY_WEAPON_META_CATALOG.find((m) => m.id === metaId);
    if (!spec) throw new Error('Patch de Meta Diário não encontrado.');
    const { dateKey, nextMidnightMs } = getBrtDateKeyAndNextMidnight(now);
    this.world.activeWeaponMeta = {
      id: spec.id,
      dateKey,
      patchVersion: `Patch CS2 S${this.world.seasonNumber}.${dateKey.slice(5)} (ADM)`,
      title: spec.title,
      summary: spec.summary,
      buffedNote: spec.buffedNote,
      nerfedNote: spec.nerfedNote,
      favoredRoles: spec.favoredRoles,
      favoredStyles: spec.favoredStyles,
      attributeFocus: spec.attributeFocus,
      roleBoostPct: spec.roleBoostPct,
      styleBoostPct: spec.styleBoostPct,
      activatedAt: now,
      nextPatchAt: nextMidnightMs,
    };
    this.pushNews(
      'TEMPORADA',
      `HOTFIX DE BALANCEAMENTO: ${spec.title}`,
      `${spec.summary} (${spec.buffedNote})`,
      [],
      now
    );
    this.recordAdminLog(adminEmail, 'Forçar Meta Armas', `${spec.title}`);
    this.saveNow();
    return { activeWeaponMeta: this.world.activeWeaponMeta };
  }

  public adminSetGlobalEvent(adminEmail: string, eventId: GlobalCircuitEventId | null) {
    const now = Date.now();
    if (!eventId) {
      this.world.activeGlobalEvent = null;
      this.recordAdminLog(adminEmail, 'Evento Global', 'Evento global desativado');
      this.saveNow();
      return { activeGlobalEvent: null };
    }
    const spec = GLOBAL_EVENT_CATALOG.find((e) => e.id === eventId);
    if (!spec) throw new Error('Evento global não encontrado.');
    this.world.activeGlobalEvent = {
      id: spec.id,
      title: spec.title,
      category: spec.category,
      shortBadge: spec.shortBadge,
      description: spec.description,
      effectsSummary: spec.effectsSummary,
      startedAt: now,
      rotatesAfterLabel: 'Definido manualmente via ADM',
      triggerSource: 'daily_rotation',
    };
    this.pushNews('TEMPORADA', `EVENTO GLOBAL ATIVADO: ${spec.title}`, `${spec.description} · ${spec.effectsSummary}`, [], now);
    this.recordAdminLog(adminEmail, 'Evento Global', `${spec.title}`);
    this.saveNow();
    return { activeGlobalEvent: this.world.activeGlobalEvent };
  }

  public adminManageCityCrisis(
    adminEmail: string,
    params: {
      cityId: string;
      action: 'trigger' | 'resolve' | 'boom';
      severity?: number;
      reason?: string;
      economyIndex?: number;
      hypeIndex?: number;
    }
  ) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const city = this.world.cities?.[params.cityId];
    if (!city) throw new Error('Cidade não encontrada.');
    const spec = CITIES_BY_ID[params.cityId];

    if (params.action === 'trigger') {
      const sev = clamp(Math.round(Number(params.severity) || 68), 25, 100);
      const reason =
        params.reason?.trim() ||
        'Crise econômica severa eleva custos operacionais de sedes, escritórios e arenas na cidade.';
      triggerCityCrisis(city, sev, reason, now);
      this.pushNews(
        'TEMPORADA',
        `CRISE EM ${spec?.name?.toUpperCase() ?? params.cityId}: Custos sobem +${Math.round(((city.upkeepCostMultiplier ?? 1) - 1) * 100)}%!`,
        `${reason} Clubes e empresas podem investir em fomento local para recuperar a cidade.`,
        [],
        now
      );
      this.recordAdminLog(adminEmail, 'Crise em Cidade', `${spec?.name ?? params.cityId}: Severidade ${sev}/100`);
    } else if (params.action === 'resolve') {
      resolveCityCrisis(city, now, 'estavel');
      this.recordAdminLog(adminEmail, 'Resolver Crise Cidade', `${spec?.name ?? params.cityId} estabilizada`);
    } else if (params.action === 'boom') {
      resolveCityCrisis(city, now, 'boom');
      this.pushNews(
        'TEMPORADA',
        `BOOM ECONÔMICO EM ${spec?.name?.toUpperCase() ?? params.cityId}!`,
        `Forte aquecimento local derruba custos operacionais e impulsiona receitas de patrocínio e bilheteria.`,
        [],
        now
      );
      this.recordAdminLog(adminEmail, 'Boom em Cidade', `${spec?.name ?? params.cityId} em Boom Econômico`);
    }

    if (params.economyIndex !== undefined && Number.isFinite(Number(params.economyIndex))) {
      city.economyIndex = clamp(Math.round(Number(params.economyIndex)), 20, 100);
    }
    if (params.hypeIndex !== undefined && Number.isFinite(Number(params.hypeIndex))) {
      city.hypeIndex = clamp(Math.round(Number(params.hypeIndex)), 20, 100);
    }
    this.saveNow();
    return { city };
  }

  public adminUpdateManagerCareer(
    adminEmail: string,
    params: {
      teamId: string;
      level?: number;
      reputation?: number;
      xpAdd?: number;
      styleBonus?: ManagerStyleBonus;
      sendOfferFromTeamId?: string;
    }
  ) {
    const now = Date.now();
    const team = this.world.teams[params.teamId];
    if (!team) throw new Error('Clube não encontrado.');
    this.world.managers = this.world.managers ?? {};
    let mgr = team.managerId ? this.world.managers[team.managerId] : null;
    if (!mgr) {
      mgr = createManagerCareerForTeam(team, now, uid);
      this.world.managers[mgr.id] = mgr;
    }
    const changes: string[] = [];
    if (params.level !== undefined && Number.isFinite(Number(params.level))) {
      mgr.level = clamp(Math.round(Number(params.level)), 1, 50);
      team.managerLevel = mgr.level;
      changes.push(`Nv.${mgr.level}`);
    }
    if (params.reputation !== undefined && Number.isFinite(Number(params.reputation))) {
      mgr.reputation = clamp(Math.round(Number(params.reputation)), 1, 100);
      team.managerReputation = mgr.reputation;
      changes.push(`Rep=${mgr.reputation}`);
    }
    if (params.xpAdd !== undefined && Number.isFinite(Number(params.xpAdd)) && Number(params.xpAdd) > 0) {
      grantManagerCareerXp(mgr, team, {
        xpGain: clamp(Math.round(Number(params.xpAdd)), 1, 25000),
        repDelta: 0,
      });
      changes.push(`+${Math.round(Number(params.xpAdd))} XP`);
    }
    if (params.styleBonus) {
      mgr.styleBonus = params.styleBonus;
      team.managerStyle = params.styleBonus;
      changes.push(`Estilo=${params.styleBonus}`);
    }
    if (params.sendOfferFromTeamId) {
      const fromTeam = this.world.teams[params.sendOfferFromTeamId];
      if (!fromTeam || fromTeam.id === team.id) {
        throw new Error('Clube ofertante inválido para proposta de emprego.');
      }
      this.world.managerJobOffers = this.world.managerJobOffers ?? [];
      const offer: ManagerJobOffer = {
        id: uid('job'),
        targetManagerId: mgr.id,
        fromTeamId: fromTeam.id,
        fromTeamName: fromTeam.name,
        fromTeamTag: fromTeam.tag,
        fromRegion: fromTeam.region,
        fromDivision: fromTeam.division,
        fromCash: fromTeam.cash,
        fromVrsRank: fromTeam.vrsRank,
        signingBonus: Math.max(85_000, Math.round((6 - fromTeam.division) * 95_000)),
        reason: 'Convite especial da diretoria executiva para liderar novo ciclo esportivo.',
        createdAt: now,
        expiresAt: now + 48 * 60 * 60 * 1000,
        status: 'pending',
      };
      this.world.managerJobOffers.unshift(offer);
      changes.push(`Proposta de [${fromTeam.tag}]`);
    }
    this.recordAdminLog(adminEmail, 'Carreira Manager', `[${team.tag}] ${mgr.name}: ${changes.join(', ') || 'Atualizado'}`);
    this.saveNow();
    return { manager: mgr, team };
  }

  public adminManageCoach(
    adminEmail: string,
    params: {
      action: 'create_and_assign' | 'assign' | 'release';
      teamId?: string;
      coachId?: string;
      name?: string;
      nationality?: string;
      rating?: number;
      specialty?: CoachSpecialty;
    }
  ) {
    const now = Date.now();
    this.world.coaches = this.world.coaches ?? {};

    if (params.action === 'create_and_assign') {
      const coach = generateCoachProfile({
        id: uid('coach'),
        teamId: null,
        divisionHint: 1,
        forceElite: true,
      });
      if (params.name?.trim()) coach.name = params.name.trim().slice(0, 32);
      if (params.nationality?.trim()) coach.nationality = normalizeCountryCode(params.nationality.trim());
      if (params.rating !== undefined && Number.isFinite(Number(params.rating))) {
        coach.rating = clamp(Math.round(Number(params.rating)), 60, 99);
        coach.salary = Math.round(coach.rating * 480);
        coach.buyoutFee = Math.round(coach.rating * 3500);
      }
      if (params.specialty) coach.specialty = params.specialty;
      this.world.coaches[coach.id] = coach;

      if (params.teamId && this.world.teams[params.teamId]) {
        const team = this.world.teams[params.teamId];
        if (team.coachId && this.world.coaches[team.coachId]) {
          this.world.coaches[team.coachId].teamId = null;
        }
        coach.teamId = team.id;
        team.coachId = coach.id;
        team.coachName = coach.name;
        team.coachRating = coach.rating;
        team.coachSpecialty = coach.specialty;
        this.recordAdminLog(adminEmail, 'Criar Técnico', `${coach.name} (${coach.rating} OVR · ${coach.specialty}) → [${team.tag}]`);
      } else {
        this.recordAdminLog(adminEmail, 'Criar Técnico', `${coach.name} (${coach.rating} OVR · ${coach.specialty}) livre no mercado`);
      }
      this.saveNow();
      return { coach };
    }

    if (params.action === 'assign' && params.coachId && params.teamId) {
      const coach = this.world.coaches[params.coachId];
      const team = this.world.teams[params.teamId];
      if (!coach || !team) throw new Error('Técnico ou equipe não encontrada.');
      if (coach.teamId && this.world.teams[coach.teamId]) {
        const prev = this.world.teams[coach.teamId];
        prev.coachId = null;
        prev.coachName = 'Sem Técnico';
        prev.coachRating = undefined;
        prev.coachSpecialty = null;
      }
      if (team.coachId && this.world.coaches[team.coachId]) {
        this.world.coaches[team.coachId].teamId = null;
      }
      coach.teamId = team.id;
      team.coachId = coach.id;
      team.coachName = coach.name;
      team.coachRating = coach.rating;
      team.coachSpecialty = coach.specialty;
      this.recordAdminLog(adminEmail, 'Atribuir Técnico', `${coach.name} (${coach.rating}) → [${team.tag}]`);
      this.saveNow();
      return { coach, team };
    }

    if (params.action === 'release' && params.teamId) {
      const team = this.world.teams[params.teamId];
      if (!team) throw new Error('Equipe não encontrada.');
      if (team.coachId && this.world.coaches[team.coachId]) {
        this.world.coaches[team.coachId].teamId = null;
      }
      team.coachId = null;
      team.coachName = 'Sem Técnico';
      team.coachRating = undefined;
      team.coachSpecialty = null;
      this.recordAdminLog(adminEmail, 'Liberar Técnico', `[${team.tag}] ficou sem técnico (${now})`);
      this.saveNow();
      return { team };
    }

    throw new Error('Ação inválida para gestão de técnico.');
  }

  public adminGenerateRandomPlayerIdentity(nationality?: string) {
    return generateRandomPlayerIdentity(nationality);
  }

  public adminCreateCustomPlayer(
    adminEmail: string,
    params: {
      nickname?: string;
      realName?: string;
      nationality?: string;
      role: PlayerRole;
      age?: number;
      potential?: number;
      attributes?: Partial<PlayerAttributes>;
      baseOvr?: number;
      perks?: PlayerPerkId[];
      personality?: PlayerPersonality;
      destination: 'free_agent' | 'team' | 'auction';
      teamId?: string;
      auctionStartBid?: number;
      auctionDurationMinutes?: number;
      buyoutClause?: number;
    }
  ) {
    const now = Date.now();
    const ident = generateRandomPlayerIdentity(params.nationality);
    const validRole: PlayerRole = ROLES.includes(params.role) ? params.role : 'AWPer';
    const baseOvr = clamp(Math.round(Number(params.baseOvr) || 88), 60, 99);
    const age = clamp(Math.round(Number(params.age) || randInt(17, 24)), 16, 38);

    const pl = createPlayer({
      baseOvr,
      role: validRole,
      teamId: null,
      isStarter: false,
      age,
    });
    pl.nationality = params.nationality ? normalizeCountryCode(params.nationality) : ident.nationality;
    pl.nickname = params.nickname?.trim() ? params.nickname.trim().slice(0, 24) : ident.nickname;
    pl.realName = params.realName?.trim() ? params.realName.trim().slice(0, 40) : ident.realName;
    if (params.potential !== undefined && Number.isFinite(Number(params.potential))) {
      pl.potential = clamp(Math.round(Number(params.potential)), 1, 5);
      pl.isWonderkid = pl.age <= 20 && pl.potential >= 5;
    }
    if (params.attributes) {
      const keys: (keyof PlayerAttributes)[] = ['aim', 'reflex', 'gameSense', 'utility', 'clutch'];
      for (const k of keys) {
        const val = params.attributes[k];
        if (val !== undefined && Number.isFinite(Number(val))) {
          pl.attributes[k] = clamp(Math.round(Number(val)), 45, 99);
        }
      }
    }
    if (Array.isArray(params.perks) && params.perks.length > 0) {
      pl.perks = params.perks.slice(0, 4);
    }
    if (params.personality) {
      pl.personality = params.personality;
    }
    pl.gear = {
      mouseId: 'mouse_t3',
      keyboardId: 'kb_t3',
      headsetId: 'hs_t3',
      monitorId: 'mon_t3',
    };
    refreshPlayerValuation(pl);
    if (
      params.buyoutClause !== undefined &&
      Number.isFinite(Number(params.buyoutClause)) &&
      Number(params.buyoutClause) >= 10_000
    ) {
      pl.buyoutClause = clamp(Math.round(Number(params.buyoutClause)), 10_000, 1_000_000_000);
      pl.customBuyoutLocked = true;
    }

    if (params.destination === 'team') {
      const target = params.teamId ? this.world.teams[params.teamId] : null;
      if (!target) throw new Error('Clube destino não encontrado.');
      const roster = Object.values(this.world.players).filter((p) => p.teamId === target.id);
      if (roster.length >= MAX_ROSTER_SIZE) {
        throw new Error(`${target.tag} já está com elenco cheio (${MAX_ROSTER_SIZE}/${MAX_ROSTER_SIZE}).`);
      }
      pl.teamId = target.id;
      pl.isStarter = roster.filter((p) => p.isStarter).length < 5;
      this.world.players[pl.id] = pl;
      this.recordAdminLog(adminEmail, 'Criar Jogador Custom', `${pl.nickname} (${pl.overall} OVR ${pl.role} · Multa $${(pl.buyoutClause ?? 0).toLocaleString('pt-BR')}) → [${target.tag}]`);
      this.saveNow();
      return { player: pl };
    }

    if (params.destination === 'auction') {
      const startBid = Math.max(10_000, Math.round(Number(params.auctionStartBid) || pl.marketValue));
      const durationMin = clamp(Math.round(Number(params.auctionDurationMinutes) || 15), 2, 180);
      const auc: PlayerAuction = {
        id: uid('auc'),
        player: pl,
        currentBid: startBid,
        minNextBid: startBid,
        highestBidderTeamId: null,
        highestBidderTag: null,
        startedAt: now,
        endsAt: now + durationMin * 60 * 1000,
        status: 'active',
        bidCount: 0,
      };
      this.world.auctions = this.world.auctions ?? [];
      this.world.auctions.unshift(auc);
      this.pushNews(
        'MERCADO',
        `LEILÃO EXCLUSIVO: ${pl.nickname} (${pl.overall} OVR · ${pl.role}) vai a leilão!`,
        `Lance inicial $${startBid.toLocaleString('pt-BR')} · Multa $${(pl.buyoutClause ?? 0).toLocaleString('pt-BR')} · Perks: ${(pl.perks ?? []).join(', ') || 'Elite'}.`,
        [],
        now
      );
      this.recordAdminLog(adminEmail, 'Criar Jogador Custom (Leilão)', `${pl.nickname} (${pl.overall} OVR ${pl.role} · Multa $${(pl.buyoutClause ?? 0).toLocaleString('pt-BR')})`);
      this.saveNow();
      return { player: pl, auction: auc };
    }

    // free_agent
    this.world.players[pl.id] = pl;
    this.recordAdminLog(adminEmail, 'Criar Jogador Custom (FA)', `${pl.nickname} (${pl.overall} OVR ${pl.role} · Multa $${(pl.buyoutClause ?? 0).toLocaleString('pt-BR')}) Free Agent`);
    this.saveNow();
    return { player: pl };
  }

  public adminSpawnPack90Auctions(adminEmail: string, customBuyoutClause?: number) {
    const now = Date.now();
    const validBuyout =
      customBuyoutClause !== undefined &&
      Number.isFinite(Number(customBuyoutClause)) &&
      Number(customBuyoutClause) >= 10_000
        ? clamp(Math.round(Number(customBuyoutClause)), 10_000, 1_000_000_000)
        : undefined;
    const fakeTour: Tournament = {
      id: uid('pack90'),
      name: 'Pacote Lendas ADM 90+',
      tier: 'Masters',
      format: 'Knockout',
      matchFormat: 'MD3',
      maxTeams: 0,
      prizePool: 0,
      status: 'finished',
      scheduledAt: now,
      startedAt: now,
      finishedAt: now,
      participantIds: [],
      swissTable: [],
      swissRound: 0,
      brackets: [],
      winnerId: null,
      description: 'Leilão especial de 5 estrelas 90+ OVR (1 de cada posição) liberado pelo ADM.',
    };
    this.spawnPostTournamentSuperstarAuctions(fakeTour, now, {
      customBuyoutClause: validBuyout,
      bypassCooldown: true,
    });
    this.recordAdminLog(
      adminEmail,
      'Soltar Leilão 90+ (5 Posições)',
      `5 superestrelas 90+ OVR (1 por posição) lançadas em leilão${validBuyout ? ` · Multa $${validBuyout.toLocaleString('pt-BR')}` : ''}`
    );
    this.saveNow();
    return { ok: true, activeAuctions: (this.world.auctions ?? []).filter((a) => a.status === 'active').slice(0, 8) };
  }

  public adminCreateShowmatch(
    adminEmail: string,
    params: {
      teamAId: string;
      teamBId: string;
      format: 'MD1' | 'MD3';
      isLanStage?: boolean;
      mapName?: CSMap;
      label?: string;
    }
  ) {
    const now = Date.now();
    const tA = this.world.teams[params.teamAId];
    const tB = this.world.teams[params.teamBId];
    if (!tA || !tB || tA.id === tB.id) {
      throw new Error('Selecione dois clubes diferentes para o Showmatch.');
    }
    const format: 'MD1' | 'MD3' = params.format === 'MD3' ? 'MD3' : 'MD1';
    const title = params.label?.trim() || `Showmatch Especial: ${tA.tag} vs ${tB.tag}`;
    const tourId = uid('show');
    const chosenMaps: CSMap[] =
      format === 'MD1'
        ? [params.mapName && OFFICIAL_MAPS.includes(params.mapName) ? params.mapName : pick(OFFICIAL_MAPS)]
        : ([...OFFICIAL_MAPS].sort(() => Math.random() - 0.5).slice(0, 3) as CSMap[]);
    const matchId = uid('m');
    const maps: MatchMapState[] = chosenMaps.map((mName, idx) => ({
      mapName: mName,
      pickedByTeamId: idx === 0 ? tA.id : idx === 1 ? tB.id : 'Decider',
      scoreA: 0,
      scoreB: 0,
      currentRound: 0,
      sideA: Math.random() < 0.5 ? 'CT' : 'TR',
      economyA: 800,
      economyB: 800,
      lossStreakA: 0,
      lossStreakB: 0,
      overtimeCount: 0,
      status: idx === 0 ? 'live' : 'pending',
      winnerId: null,
      timeoutsLeftA: 3,
      timeoutsLeftB: 3,
      timeoutBoostRoundsA: 0,
      timeoutBoostRoundsB: 0,
      consecutiveLossesA: 0,
      consecutiveLossesB: 0,
    }));

    const match: Match = {
      id: matchId,
      tournamentId: tourId,
      tournamentName: title,
      tournamentTier: 'Masters',
      stageLabel: params.isLanStage ? 'Showmatch LAN Stage' : 'Showmatch Especial',
      format,
      teamAId: tA.id,
      teamBId: tB.id,
      status: 'live',
      scheduledAt: now,
      startedAt: now,
      finishedAt: null,
      lastRoundAt: now - this.getRoundDurationMs() + 3000,
      maps,
      currentMapIndex: 0,
      mapsWonA: 0,
      mapsWonB: 0,
      winnerId: null,
      vrsDeltaA: 0,
      vrsDeltaB: 0,
      roundLogs: [],
      playerStats: {},
      vetoLog: chosenMaps.map((m, i) => ({
        step: i + 1,
        teamId: i === 0 ? tA.id : i === 1 ? tB.id : 'SYS',
        teamTag: i === 0 ? tA.tag : i === 1 ? tB.tag : 'SYS',
        action: i === 2 ? 'decider' : 'pick',
        map: m,
      })),
      isLanStage: Boolean(params.isLanStage),
      isRivalry: true,
    };

    const tour: Tournament = {
      id: tourId,
      name: title,
      tier: 'Masters',
      format: 'Knockout',
      matchFormat: format,
      maxTeams: 2,
      prizePool: 75_000,
      status: 'live',
      scheduledAt: now,
      startedAt: now,
      finishedAt: null,
      participantIds: [tA.id, tB.id],
      swissTable: [],
      swissRound: 0,
      brackets: [{ name: 'Showmatch Final', matchIds: [matchId] }],
      winnerId: null,
      description: `Showmatch especial criado via Painel ADM (${tA.tag} vs ${tB.tag}).`,
    };

    this.world.tournaments[tourId] = tour;
    this.world.matches[matchId] = match;
    this.syncMatchPlayerStats(match);

    this.pushNews(
      'TEMPORADA',
      `SHOWMATCH AO VIVO: ${tA.name} [${tA.tag}] vs ${tB.name} [${tB.tag}] (${format})!`,
      `${title} já está rolando com prêmio de $75.000${params.isLanStage ? ' em palco LAN!' : '.'}`,
      [tA.id, tB.id],
      now
    );
    this.recordAdminLog(adminEmail, 'Criar Showmatch', `${tA.tag} vs ${tB.tag} (${format}${params.isLanStage ? ' LAN' : ''})`);
    this.saveNow();
    return { tournament: tour, match };
  }

  public adminCancelTournament(adminEmail: string, tournamentId: string) {
    const now = Date.now();
    const tour = this.world.tournaments[tournamentId];
    if (!tour) throw new Error('Campeonato não encontrado.');
    if (tour.status === 'finished') throw new Error('Este campeonato já foi encerrado.');
    tour.status = 'finished';
    tour.finishedAt = now;
    for (const m of Object.values(this.world.matches)) {
      if (m.tournamentId === tour.id && m.status !== 'finished') {
        m.status = 'finished';
        m.finishedAt = now;
      }
    }
    this.recordAdminLog(adminEmail, 'Cancelar Torneio', `${tour.name} encerrado/cancelado via ADM`);
    this.saveNow();
    return { tournament: tour };
  }

  public adminAwardMatchWO(adminEmail: string, matchId: string, winnerTeamId: string) {
    const now = Date.now();
    const match = this.world.matches[matchId];
    if (!match) throw new Error('Partida não encontrada.');
    if (match.status === 'finished') throw new Error('Esta partida já foi encerrada.');
    if (winnerTeamId !== match.teamAId && winnerTeamId !== match.teamBId) {
      throw new Error('O clube vencedor precisa ser um dos participantes da partida.');
    }
    const isA = winnerTeamId === match.teamAId;
    const neededMaps = match.format === 'MD3' ? 2 : 1;
    this.syncMatchPlayerStats(match);
    match.mapsWonA = isA ? neededMaps : 0;
    match.mapsWonB = isA ? 0 : neededMaps;
    match.maps.forEach((mp, idx) => {
      if (idx < neededMaps) {
        mp.scoreA = isA ? 13 : 0;
        mp.scoreB = isA ? 0 : 13;
        mp.currentRound = 13;
        mp.winnerId = winnerTeamId;
        mp.status = 'finished';
      } else {
        mp.status = 'finished';
      }
    });
    match.winnerId = winnerTeamId;
    match.status = 'finished';
    match.finishedAt = now;
    this.finalizeMatch(match, now);
    const wTeam = this.world.teams[winnerTeamId];
    this.recordAdminLog(adminEmail, 'Declarar W.O.', `Vitória por W.O. para [${wTeam?.tag ?? winnerTeamId}] em ${match.tournamentName}`);
    this.saveNow();
    return { match };
  }

  public adminTriggerGlobalSalesBoom(adminEmail: string) {
    const now = Date.now();
    let totalBonus = 0;
    for (const t of Object.values(this.world.teams)) {
      t.fanStore = t.fanStore ?? createDefaultFanStore(t, now);
      const totalLvls = Object.values(t.fanStore.productLevels).reduce((a, b) => a + b, 0);
      const boomRev = Math.round((8_000 + totalLvls * 1_650) * (1 + (t.fanbase ?? 3000) / 80_000));
      t.cash += boomRev;
      t.fanStore.seasonRevenue += boomRev;
      t.fanStore.totalRevenue += boomRev;
      t.fanStore.lastDayRevenue = (t.fanStore.lastDayRevenue ?? 0) + boomRev;
      t.fanStore.unitsSoldTotal = (t.fanStore.unitsSoldTotal ?? 0) + Math.max(25, Math.round(boomRev / 48));
      totalBonus += boomRev;
    }
    this.pushNews(
      'TEMPORADA',
      'BLACK FRIDAY GLOBAL DO CIRCUITO: Explosão de vendas nas Lojas da Torcida!',
      `Todos os clubes registraram forte pico de vendas de camisas, sócio-torcedor, skins e ingressos VIP (+$${totalBonus.toLocaleString('pt-BR')} movimentados globalmente).`,
      [],
      now
    );
    this.recordAdminLog(adminEmail, 'Boom Global Lojas', `+$${totalBonus.toLocaleString('pt-BR')} distribuídos nas lojas`);
    this.saveNow();
    return { ok: true, totalBonus };
  }

  public adminCreateCompany(
    adminEmail: string,
    params: {
      name: string;
      tag: string;
      sector: string;
      hqCityId: string;
      officeCityIds: string[];
      presidentName: string;
      presidentStyle: CompanyPresidentStyle;
      cash: number;
      level?: number;
      accentColor?: string;
    }
  ) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const name = params.name.trim().slice(0, 42);
    const tag = params.tag.trim().toUpperCase().slice(0, 5);
    if (name.length < 2 || tag.length < 2) {
      throw new Error('Informe nome e sigla válidos para a empresa.');
    }
    const hqCityId = CITIES_BY_ID[params.hqCityId] ? params.hqCityId : 'sao_paulo';
    const validOffices = Array.from(
      new Set((params.officeCityIds ?? []).filter((c) => c !== hqCityId && Boolean(CITIES_BY_ID[c])))
    ).slice(0, 4);
    const cash = clamp(Math.round(Number(params.cash) || 1_500_000), 50_000, 500_000_000);
    const level = clamp(Math.round(Number(params.level) || 2), 1, 15);
    const comp: CompanyEntity = {
      id: uid('comp'),
      name,
      tag,
      sector: params.sector?.trim().slice(0, 36) || 'Esports & Holding Global',
      hqCityId,
      officeCityIds: validOffices,
      presidentName: params.presidentName?.trim().slice(0, 36) || 'Presidente Executivo',
      presidentStyle: params.presidentStyle || 'Agressivo',
      cash,
      level,
      totalInvested: 0,
      totalReturns: 0,
      sponsoredTeamIds: [],
      arenaNamingTeamIds: [],
      reliefContributions: 0,
      investmentsLog: [],
      createdAt: now,
    };
    this.world.companies = this.world.companies ?? {};
    this.world.companies[comp.id] = comp;
    const hqSpec = CITIES_BY_ID[hqCityId];
    this.pushNews(
      'MERCADO',
      `NOVA HOLDING GLOBAL: ${comp.name} [${comp.tag}] entra no circuito com $${comp.cash.toLocaleString('pt-BR')}!`,
      `Sede em ${hqSpec?.name ?? hqCityId} + ${validOffices.length} escritórios regionais. Presidente ${comp.presidentName} (${comp.presidentStyle}) já analisa aportes em clubes, arenas e cidades.`,
      [],
      now
    );
    this.recordAdminLog(adminEmail, 'Criar Empresa', `${comp.name} [${comp.tag}] · Pres. ${comp.presidentName} · $${comp.cash.toLocaleString('pt-BR')}`);
    this.saveNow();
    return { company: comp };
  }

  public adminManageCompany(
    adminEmail: string,
    params: {
      companyId: string;
      cashDelta?: number;
      upgradeLevel?: boolean;
      triggerRound?: boolean;
    }
  ) {
    const now = Date.now();
    this.ensureV10SystemsInitialized(now);
    const comp = this.world.companies?.[params.companyId];
    if (!comp) throw new Error('Empresa não encontrada.');
    const notes: string[] = [];

    if (params.cashDelta !== undefined && Number.isFinite(Number(params.cashDelta)) && Number(params.cashDelta) !== 0) {
      const delta = clamp(Math.round(Number(params.cashDelta)), -100_000_000, 200_000_000);
      comp.cash = Math.max(0, comp.cash + delta);
      notes.push(`Caixa ${delta >= 0 ? '+' : ''}$${delta.toLocaleString('pt-BR')}`);
    }
    if (params.upgradeLevel) {
      if (comp.level >= 15) throw new Error('Esta empresa já está no nível máximo (Nv.15).');
      const cost = getCompanyLevelUpgradeCost(comp.level);
      if (comp.cash >= cost) {
        comp.cash -= cost;
      }
      comp.level += 1;
      notes.push(`Evoluída para Nv.${comp.level}`);
    }
    let actionsExecuted = 0;
    if (params.triggerRound) {
      actionsExecuted = runAutonomousCompanyTick({
        companies: { [comp.id]: comp },
        teams: this.world.teams,
        cities: this.world.cities ?? {},
        now,
        pushNews: (headline, body, teamIds) => this.pushNews('MERCADO', headline, body, teamIds, now),
      });
      const latest = comp.investmentsLog[0];
      notes.push(
        actionsExecuted > 0 && latest
          ? `Investiu: ${latest.targetLabel} ($${latest.amount.toLocaleString('pt-BR')})`
          : 'Presidente manteve caixa em reserva'
      );
    }

    this.recordAdminLog(adminEmail, 'Gerenciar Empresa', `[${comp.tag}] ${comp.name}: ${notes.join(' · ') || 'Atualizada'}`);
    this.saveNow();
    return { company: comp, actionsExecuted };
  }
}

export const worldEngine = new CSWorldEngine();
