import {
  COACH_SPECIALTY_META,
  ClubFanStoreState,
  CoachProfile,
  CoachSpecialty,
  DAILY_WEAPON_META_CATALOG,
  DailyWeaponMeta,
  FAN_STORE_CATALOG,
  FanStorePriceTier,
  FanStoreProductKey,
  FanStoreSalesRankRow,
  HeadToHeadRecord,
  MANAGER_STYLE_META,
  ManagerCareerProfile,
  ManagerJobOffer,
  ManagerStyleBonus,
  Match,
  Player,
  Team,
} from '../types/game.ts';
import { getVrsMacroRegion } from '../lib/regions.ts';
import { getCityById } from '../lib/cities.ts';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const MANAGER_STYLES: ManagerStyleBonus[] = [
  'Tático',
  'Gestor Financeiro',
  'Formador de Base',
  'Caçador de Títulos',
  'Estrategista LAN',
];

const COACH_SPECIALTIES: CoachSpecialty[] = [
  'Tático',
  'Motivador',
  'Especialista CT',
  'Especialista TR',
  'Desenvolvimento',
  'Anti-Strat',
];

const COACH_FIRST_NAMES = [
  'Andrey', 'Danny', 'Remy', 'Filip', 'Dennis', 'Eetu', 'Sergey', 'Bruno',
  'Rafael', 'Lucas', 'Mikhail', 'Torbjorn', 'Nicolas', 'Wilton', 'Ashley',
  'Jamie', 'Alexander', 'Damian', 'Lukas', 'Henrik', 'Tomasz', 'Kamil',
  'Kieran', 'Mateusz', 'Gustavo', 'Rodrigo', 'Breno', 'Tarik', 'Emre', 'Kenji',
];

const COACH_NICKS = [
  'B1ad3r', 'zonicX', 'XTQZZ', 'sAwX', 'sycroneZ', 'ashhh', 'grooveX', 'guerriX',
  'apokaZ', 'zewsX', 'kubenZ', 'RobbaN', 'Ruggah', 'mithR', 'siddeX', 'djlX',
  'NEO_T', 'TaZ_C', 'LMBT', 'KaneX', 'hallyZ', 'XiztC', 'peacemakerX', 'deadX',
  'kassadX', 'ynkX', 'dapsX', 'valensX', 'adreNX', 'loWelC', 'seang', 'pitaX',
  'Rejin', 'jumpy', 'threatX', 'vuggo', 'starix', 'Johnta', 'devilwalk', 'pronaxC',
];

const COACH_LAST_NAMES = [
  'Gorodensky', 'Sorensen', 'Quoniam', 'Saha', 'Nielsen', 'Kubski', 'Pinto',
  'Silva', 'Oliveira', 'Volkov', 'Kowalski', 'Lindholm', 'Dupont', 'Batty',
  'Vargas', 'Mendez', 'Yilmaz', 'Sato', 'Novak', 'Petrov', 'Hansen', 'Meyer',
];

const COACH_NATIONALITIES = [
  'BR', 'DK', 'FR', 'UA', 'RU', 'SE', 'FI', 'PL', 'US', 'GB', 'DE', 'AR', 'TR', 'AU', 'KR', 'NO',
];

export function managerXpForNextLevel(level: number): number {
  return Math.max(180, level * 260);
}

export function createManagerCareerForTeam(
  team: Team,
  now: number,
  uidFactory: (prefix: string) => string
): ManagerCareerProfile {
  const baseLevel = clamp(6 - team.division + randInt(1, 3), 1, 14);
  const baseRep = clamp(32 + (5 - team.division) * 11 + randInt(-5, 9), 22, 88);
  const styleBonus = team.managerStyle ?? pick(MANAGER_STYLES);
  const id = team.managerId ?? (team.isHuman && team.ownerUid ? `mgr_h_${team.ownerUid}` : uidFactory('mgr'));

  team.managerId = id;
  team.managerLevel = baseLevel;
  team.managerReputation = baseRep;
  team.managerStyle = styleBonus;

  return {
    id,
    name: team.managerName || `Manager ${team.tag}`,
    isHuman: team.isHuman,
    ownerUid: team.ownerUid,
    currentTeamId: team.id,
    level: baseLevel,
    xp: randInt(0, 120),
    reputation: baseRep,
    styleBonus,
    matchesManaged: team.divisionPlayed ?? 0,
    wins: team.divisionWins ?? 0,
    losses: team.divisionLosses ?? 0,
    titlesWon: team.titlesWon ?? 0,
    clubsHistory: [
      {
        teamId: team.id,
        teamName: team.name,
        teamTag: team.tag,
        division: team.division,
        joinedAt: team.createdAt || now,
        leftAt: null,
        wins: team.divisionWins ?? 0,
        titles: team.titlesWon ?? 0,
      },
    ],
    createdAt: team.createdAt || now,
  };
}

export function grantManagerCareerXp(
  career: ManagerCareerProfile,
  team: Team,
  params: { xpGain: number; repDelta: number; won?: boolean; titleWon?: boolean }
) {
  career.xp += Math.max(0, Math.round(params.xpGain));
  while (career.level < 30 && career.xp >= managerXpForNextLevel(career.level)) {
    career.xp -= managerXpForNextLevel(career.level);
    career.level += 1;
  }
  career.reputation = clamp(Math.round(career.reputation + params.repDelta), 10, 100);

  if (typeof params.won === 'boolean') {
    career.matchesManaged += 1;
    if (params.won) career.wins += 1;
    else career.losses += 1;
  }
  if (params.titleWon) {
    career.titlesWon += 1;
  }

  const currentTenure = career.clubsHistory.find((h) => h.teamId === team.id && !h.leftAt);
  if (currentTenure) {
    if (params.won) currentTenure.wins += 1;
    if (params.titleWon) currentTenure.titles += 1;
    currentTenure.division = team.division;
  }

  // Keep denormalized fields on Team synced
  team.managerId = career.id;
  team.managerName = career.name;
  team.managerLevel = career.level;
  team.managerReputation = career.reputation;
  team.managerStyle = career.styleBonus;
}

export function getManagerMatchBonus(
  team: Team,
  match: Match
): number {
  const lvl = team.managerLevel ?? 1;
  const rep = team.managerReputation ?? 35;
  const style = team.managerStyle ?? 'Tático';

  let bonus = lvl * 0.08 + Math.max(0, rep - 40) * 0.018; // ~0.1 to ~3.4
  if (style === 'Tático') {
    bonus += 1.2;
  } else if (
    style === 'Estrategista LAN' &&
    (match.isLanStage ||
      match.tournamentTier === 'Masters' ||
      match.tournamentTier === 'Regional' ||
      match.tournamentTier === 'RMR' ||
      match.tournamentTier === 'Major')
  ) {
    bonus += 1.8;
  } else if (
    style === 'Caçador de Títulos' &&
    (match.stageLabel.toLowerCase().includes('final') ||
      match.stageLabel.toLowerCase().includes('playoff') ||
      match.stageLabel.toLowerCase().includes('semi'))
  ) {
    bonus += 1.6;
  }
  return Number(bonus.toFixed(2));
}

export function generateCoachProfile(
  params: {
    id: string;
    teamId: string | null;
    divisionHint: number;
    existingName?: string;
    forceElite?: boolean;
  }
): CoachProfile {
  const minR = params.forceElite
    ? 85
    : params.divisionHint === 1
    ? 80
    : params.divisionHint === 2
    ? 75
    : params.divisionHint === 3
    ? 70
    : params.divisionHint === 4
    ? 66
    : 62;
  const maxR = params.forceElite
    ? 95
    : params.divisionHint === 1
    ? 94
    : params.divisionHint === 2
    ? 87
    : params.divisionHint === 3
    ? 82
    : params.divisionHint === 4
    ? 77
    : 73;

  const rating = randInt(minR, maxR);
  const tacticalSkill = clamp(rating + randInt(-6, 6), 55, 99);
  const motivationSkill = clamp(rating + randInt(-7, 7), 55, 99);
  const scoutingSkill = clamp(rating + randInt(-8, 6), 55, 99);
  const specialty = pick(COACH_SPECIALTIES);
  const salary = Math.round((2500 + Math.pow(Math.max(1, rating - 58), 1.88) * 34) / 250) * 250;
  const buyoutFee = Math.round((salary * randInt(16, 26)) / 5000) * 5000;
  const name =
    params.existingName && params.existingName.trim().length > 2
      ? params.existingName.trim()
      : `${pick(COACH_FIRST_NAMES)} "${pick(COACH_NICKS)}" ${pick(COACH_LAST_NAMES)}`;

  return {
    id: params.id,
    name,
    nationality: pick(COACH_NATIONALITIES),
    age: randInt(28, 49),
    rating,
    tacticalSkill,
    motivationSkill,
    scoutingSkill,
    specialty,
    salary,
    buyoutFee,
    teamId: params.teamId,
    contractSeasonsLeft: randInt(1, 3),
    titlesWon: rating >= 86 ? randInt(2, 9) : rating >= 78 ? randInt(0, 3) : 0,
    reputation: clamp(rating - randInt(0, 6), 25, 99),
  };
}

export function getCoachMatchBonus(
  coach: CoachProfile | null | undefined,
  side: 'CT' | 'TR',
  roundNumber: number
): number {
  if (!coach) return 0;
  let bonus = Math.max(0, coach.rating - 64) * 0.11; // 0 to ~3.5
  if (coach.specialty === 'Tático') bonus += 1.05;
  if (coach.specialty === 'Especialista CT' && side === 'CT') bonus += 1.65;
  if (coach.specialty === 'Especialista TR' && side === 'TR') bonus += 1.65;
  if (coach.specialty === 'Motivador' && (roundNumber >= 19 || roundNumber > 24)) bonus += 1.75;
  if (coach.specialty === 'Anti-Strat' && roundNumber <= 12) bonus += 1.2;
  return Number(bonus.toFixed(2));
}

export function getBrtDateKeyAndNextMidnight(now: number): { dateKey: string; nextMidnightMs: number } {
  const brtMs = now - 3 * 3600 * 1000;
  const d = new Date(brtMs);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateKey = `${y}-${pad(m + 1)}-${pad(day)}`;
  const nextMidnightBrtUtc = Date.UTC(y, m, day + 1, 3, 0, 0); // 00:00 BRT = 03:00 UTC
  return { dateKey, nextMidnightMs: nextMidnightBrtUtc };
}

export function buildDailyWeaponMetaForDate(
  now: number,
  seasonNumber: number,
  previousId?: string
): DailyWeaponMeta {
  const { dateKey, nextMidnightMs } = getBrtDateKeyAndNextMidnight(now);
  const hash = dateKey.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
  const candidates = DAILY_WEAPON_META_CATALOG.filter((c) => c.id !== previousId);
  const pool = candidates.length > 0 ? candidates : DAILY_WEAPON_META_CATALOG;
  const chosen = pool[Math.abs(hash + seasonNumber) % pool.length];
  const dayNum = Number(dateKey.slice(8, 10)) || 1;
  return {
    ...chosen,
    patchVersion: `Patch ${seasonNumber}.${dayNum}`,
    dateKey,
    activatedAt: now,
    nextPatchAt: nextMidnightMs,
  };
}

export function getDailyWeaponMetaBonus(
  meta: DailyWeaponMeta | null | undefined,
  team: Team,
  starters: Player[]
): number {
  if (!meta || starters.length === 0) return 0;
  let bonus = 0;
  if (meta.favoredStyles.includes(team.tactics.style)) {
    bonus += meta.styleBoostPct;
  }
  const favoredCount = starters.filter((p) => meta.favoredRoles.includes(p.role)).length;
  if (favoredCount > 0) {
    bonus += Math.min(meta.roleBoostPct, (favoredCount / 2) * meta.roleBoostPct);
  }
  const avgFocusAttr =
    starters.reduce((sum, p) => sum + (p.attributes[meta.attributeFocus] ?? 75), 0) /
    starters.length;
  bonus += clamp((avgFocusAttr - 75) * 0.06, -0.8, 1.4);
  return Number(bonus.toFixed(2));
}

export function canonicalH2HKey(teamId1: string, teamId2: string): {
  key: string;
  teamAId: string;
  teamBId: string;
} {
  return teamId1 < teamId2
    ? { key: `${teamId1}__${teamId2}`, teamAId: teamId1, teamBId: teamId2 }
    : { key: `${teamId2}__${teamId1}`, teamAId: teamId2, teamBId: teamId1 };
}

export function updateHeadToHeadWithMatch(
  store: Record<string, HeadToHeadRecord>,
  match: Match
) {
  if (match.status !== 'finished' || !match.winnerId || match.tournamentTier === 'Scrim') return;
  const { key, teamAId, teamBId } = canonicalH2HKey(match.teamAId, match.teamBId);
  let rec = store[key];
  if (!rec) {
    rec = {
      key,
      teamAId,
      teamBId,
      winsA: 0,
      winsB: 0,
      mapsWonA: 0,
      mapsWonB: 0,
      roundsWonA: 0,
      roundsWonB: 0,
      currentStreakTeamId: null,
      currentStreakCount: 0,
      lastPlayedAt: match.finishedAt ?? Date.now(),
      recentMatches: [],
    };
    store[key] = rec;
  }

  // Prevent double-counting the exact same match
  if (rec.recentMatches.some((item) => item.matchId === match.id)) return;

  const isNaturalOrder = match.teamAId === teamAId;
  const winnerIsCanonicalA = match.winnerId === teamAId;
  if (winnerIsCanonicalA) rec.winsA += 1;
  else rec.winsB += 1;

  const mapsA = isNaturalOrder ? match.mapsWonA : match.mapsWonB;
  const mapsB = isNaturalOrder ? match.mapsWonB : match.mapsWonA;
  rec.mapsWonA += mapsA;
  rec.mapsWonB += mapsB;

  const rA = match.maps.reduce((s, mp) => s + (isNaturalOrder ? mp.scoreA : mp.scoreB), 0);
  const rB = match.maps.reduce((s, mp) => s + (isNaturalOrder ? mp.scoreB : mp.scoreA), 0);
  rec.roundsWonA += rA;
  rec.roundsWonB += rB;

  if (rec.currentStreakTeamId === match.winnerId) {
    rec.currentStreakCount += 1;
  } else {
    rec.currentStreakTeamId = match.winnerId;
    rec.currentStreakCount = 1;
  }
  rec.lastPlayedAt = match.finishedAt ?? Date.now();

  const scoreA =
    match.format === 'MD3' ? match.mapsWonA : (match.maps[0]?.scoreA ?? match.mapsWonA);
  const scoreB =
    match.format === 'MD3' ? match.mapsWonB : (match.maps[0]?.scoreB ?? match.mapsWonB);
  const mapsSummary = match.maps
    .filter((mp) => mp.status === 'finished' || mp.scoreA > 0 || mp.scoreB > 0)
    .map((mp) => `${mp.mapName} ${mp.scoreA}-${mp.scoreB}`)
    .join(', ');

  rec.recentMatches.unshift({
    matchId: match.id,
    tournamentName: match.tournamentName,
    tournamentTier: match.tournamentTier,
    format: match.format,
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    scoreA,
    scoreB,
    mapsSummary: mapsSummary || `${scoreA}-${scoreB}`,
    winnerId: match.winnerId,
    finishedAt: match.finishedAt ?? Date.now(),
  });
  rec.recentMatches = rec.recentMatches.slice(0, 8);
}

export function createDefaultFanStore(team: Team, now: number): ClubFanStoreState {
  const baseLvl = team.isHuman ? 1 : clamp(4 - Math.floor((team.division - 1) / 2), 1, 3);
  const fan = team.fanbase ?? 2200;
  const socioMembers = Math.max(120, Math.round(fan * (0.06 + baseLvl * 0.015)));
  const productLevels: Record<FanStoreProductKey, number> = {
    socio_torcedor: Math.max(1, baseLvl),
    jerseys: Math.max(1, baseLvl),
    caps_hoodies: team.division <= 3 && !team.isHuman ? Math.max(1, baseLvl - 1) : 0,
    weapon_skins: team.division <= 2 && !team.isHuman ? Math.max(1, baseLvl - 1) : 0,
    match_tickets: team.division <= 3 && !team.isHuman ? Math.max(1, baseLvl - 1) : 0,
    collector_box: team.division === 1 && !team.isHuman ? 1 : 0,
    vip_watchparty: team.division === 1 && !team.isHuman ? 1 : 0,
  };
  const emptyCats: Record<FanStoreProductKey, number> = {
    socio_torcedor: 0,
    jerseys: 0,
    caps_hoodies: 0,
    weapon_skins: 0,
    match_tickets: 0,
    collector_box: 0,
    vip_watchparty: 0,
  };

  return {
    productLevels,
    priceTier: 'padrao',
    socioMembers,
    totalRevenue: 0,
    seasonRevenue: 0,
    lastDayRevenue: 0,
    unitsSoldTotal: 0,
    revenueByCategory: { ...emptyCats },
    revenueByRegion: { AMERICAS: 0, EUROPE: 0, APAC: 0 },
    lastSettlementAt: now,
  };
}

export function computeRegionDemandShares(team: Team): {
  AMERICAS: number;
  EUROPE: number;
  APAC: number;
} {
  const home = getVrsMacroRegion(team.region);
  const weights = {
    AMERICAS: home === 'AMERICAS' ? 68 : 16,
    EUROPE: home === 'EUROPE' ? 68 : 18,
    APAC: home === 'APAC' ? 68 : 14,
  };

  // Global offices pull real buyer demand from their macro-region!
  for (const off of team.offices ?? []) {
    const city = getCityById(off.cityId);
    if (!city) continue;
    const macro = getVrsMacroRegion(city.countryCode);
    weights[macro] += 24;
  }

  // Div 1 / titled clubs attract stronger global buyers
  if (team.division === 1 || team.titlesWon >= 2) {
    weights.AMERICAS += 8;
    weights.EUROPE += 10;
    weights.APAC += 8;
  }

  const total = weights.AMERICAS + weights.EUROPE + weights.APAC;
  return {
    AMERICAS: weights.AMERICAS / total,
    EUROPE: weights.EUROPE / total,
    APAC: weights.APAC / total,
  };
}

export function settleFanStoreForMatch(
  team: Team,
  match: Match,
  won: boolean,
  starters: Player[],
  now: number
): { revenue: number; units: number; newSocios: number } {
  team.fanStore = team.fanStore ?? createDefaultFanStore(team, now);
  const fs = team.fanStore;

  const isImportantMatch =
    match.isRivalry ||
    match.isLanStage ||
    match.tournamentTier === 'Masters' ||
    match.tournamentTier === 'Regional' ||
    match.tournamentTier === 'RMR' ||
    match.tournamentTier === 'Major' ||
    match.stageLabel.toLowerCase().includes('final') ||
    match.stageLabel.toLowerCase().includes('playoff');

  const tierMult =
    match.tournamentTier === 'Major'
      ? 3.1
      : match.tournamentTier === 'RMR'
      ? 2.2
      : match.tournamentTier === 'Masters'
      ? 2.0
      : match.tournamentTier === 'Regional'
      ? 1.75
      : match.isRivalry
      ? 1.5
      : 1.0;

  const priceMult =
    fs.priceTier === 'acessivel'
      ? { price: 0.82, volume: 1.32, socioGrowth: 1.35 }
      : fs.priceTier === 'premium'
      ? { price: 1.28, volume: 0.78, socioGrowth: 0.75 }
      : { price: 1.0, volume: 1.0, socioGrowth: 1.0 };

  const fanFactor = 0.5 + Math.sqrt(Math.max(500, team.fanbase ?? 2000)) / 38;
  const mediaBoost = 1 + (team.hq?.mediaHouse ?? 0) * 0.14;
  const fanFavBoost = starters.some((p) => p.perks?.includes('fan_favorite')) ? 1.18 : 1.0;
  const managerFinBoost = team.managerStyle === 'Gestor Financeiro' ? 1.12 : 1.0;
  const resultMult = won ? 1.24 : 0.78;

  let totalRev = 0;
  let totalUnits = 0;

  // Update Sócio-Torcedor subscriber base organically
  const socioLvl = fs.productLevels.socio_torcedor || 1;
  const socioDelta = Math.round(
    (won ? randInt(6, 22) : randInt(-4, 6)) *
      (0.7 + socioLvl * 0.25) *
      tierMult *
      priceMult.socioGrowth
  );
  const maxSocios = Math.round((team.fanbase ?? 2000) * (0.14 + socioLvl * 0.04));
  fs.socioMembers = clamp(fs.socioMembers + socioDelta, 80, Math.max(250, maxSocios));

  for (const spec of FAN_STORE_CATALOG) {
    const lvl = fs.productLevels[spec.key] ?? 0;
    if (lvl <= 0) continue;

    let rev = 0;
    let units = 0;
    const lvlMult = 0.75 + lvl * 0.34;

    if (spec.key === 'socio_torcedor') {
      // Recurring per-match subscription slice from active Sócios
      units = Math.max(8, Math.round(fs.socioMembers * 0.055));
      rev = Math.round(units * spec.unitPrice * priceMult.price * (0.9 + lvl * 0.15) * managerFinBoost);
    } else if (spec.key === 'match_tickets') {
      // Spikes hugely on important matches, rivalries, playoffs, Masters, Regionais, RMR & Major!
      const ticketImportance = isImportantMatch ? 2.45 : 0.75;
      units = Math.max(
        4,
        Math.round(randInt(14, 34) * fanFactor * lvlMult * tierMult * ticketImportance * priceMult.volume)
      );
      rev = Math.round(units * spec.unitPrice * priceMult.price * mediaBoost * managerFinBoost);
    } else {
      const baseUnits =
        spec.key === 'jerseys'
          ? randInt(10, 24)
          : spec.key === 'weapon_skins'
          ? randInt(16, 40)
          : spec.key === 'caps_hoodies'
          ? randInt(9, 22)
          : spec.key === 'collector_box'
          ? randInt(4, 12)
          : randInt(5, 14);
      units = Math.max(
        2,
        Math.round(
          baseUnits *
            fanFactor *
            lvlMult *
            tierMult *
            resultMult *
            priceMult.volume *
            fanFavBoost
        )
      );
      rev = Math.round(units * spec.unitPrice * priceMult.price * mediaBoost * managerFinBoost);
    }

    rev = Math.min(85_000, Math.max(0, rev));
    fs.revenueByCategory[spec.key] = (fs.revenueByCategory[spec.key] ?? 0) + rev;
    totalRev += rev;
    totalUnits += units;
  }

  // Attribute revenue to Geographic Regions (Américas / Europa / APAC)
  const shares = computeRegionDemandShares(team);
  const revAm = Math.round(totalRev * shares.AMERICAS);
  const revEu = Math.round(totalRev * shares.EUROPE);
  const revAp = Math.max(0, totalRev - revAm - revEu);
  fs.revenueByRegion.AMERICAS += revAm;
  fs.revenueByRegion.EUROPE += revEu;
  fs.revenueByRegion.APAC += revAp;

  fs.totalRevenue += totalRev;
  fs.seasonRevenue += totalRev;
  fs.lastDayRevenue = totalRev;
  fs.unitsSoldTotal += totalUnits;
  fs.lastSettlementAt = now;

  return { revenue: totalRev, units: totalUnits, newSocios: Math.max(0, socioDelta) };
}

export function buildSalesRankingRows(teams: Team[]): FanStoreSalesRankRow[] {
  return teams
    .map((t) => {
      const fs = t.fanStore;
      const cats = fs?.revenueByCategory ?? {
        socio_torcedor: 0,
        jerseys: 0,
        caps_hoodies: 0,
        weapon_skins: 0,
        match_tickets: 0,
        collector_box: 0,
        vip_watchparty: 0,
      };
      const topEntry = (Object.entries(cats) as [FanStoreProductKey, number][]).sort(
        (a, b) => b[1] - a[1]
      )[0];
      return {
        teamId: t.id,
        teamName: t.name,
        teamTag: t.tag,
        division: t.division,
        region: t.region,
        hqCityId: t.hqCityId,
        primaryColor: t.primaryColor,
        secondaryColor: t.secondaryColor,
        emblemStyle: t.emblemStyle,
        isHuman: t.isHuman,
        fanbase: t.fanbase ?? 1800,
        socioMembers: fs?.socioMembers ?? 0,
        totalRevenue: fs?.totalRevenue ?? 0,
        seasonRevenue: fs?.seasonRevenue ?? 0,
        unitsSoldTotal: fs?.unitsSoldTotal ?? 0,
        topProductKey: topEntry?.[0] ?? 'jerseys',
        revenueByCategory: cats,
        revenueByRegion: fs?.revenueByRegion ?? { AMERICAS: 0, EUROPE: 0, APAC: 0 },
      };
    })
    .sort((a, b) => b.totalRevenue - a.totalRevenue || b.socioMembers - a.socioMembers);
}

export function getFanStoreProductUpgradeCost(key: FanStoreProductKey, currentLevel: number): number {
  const spec = FAN_STORE_CATALOG.find((s) => s.key === key);
  if (!spec) return 50_000;
  if (currentLevel <= 0) return spec.unlockCost;
  return Math.round(spec.upgradeCostBase * Math.pow(1.65, currentLevel - 1));
}

export function maybeGenerateJobOfferForHuman(
  career: ManagerCareerProfile,
  currentTeam: Team,
  allTeams: Team[],
  existingOffers: ManagerJobOffer[],
  now: number,
  uidFactory: (prefix: string) => string
): ManagerJobOffer | null {
  const activeForMgr = existingOffers.filter(
    (o) => o.targetManagerId === career.id && o.status === 'pending' && o.expiresAt > now
  );
  if (activeForMgr.length >= 3) return null;

  // Target AI clubs in higher division OR wealthier clubs in same/adjacent division
  const candidates = allTeams.filter((t) => {
    if (t.isHuman || t.id === currentTeam.id) return false;
    if (activeForMgr.some((o) => o.fromTeamId === t.id)) return false;
    const higherDiv = t.division < currentTeam.division && career.reputation >= 40 + (5 - t.division) * 10;
    const lateralUpgrade =
      t.division === currentTeam.division &&
      (t.cash >= currentTeam.cash + 120_000 || t.vrsRank < currentTeam.vrsRank - 8);
    const rebuildChallenge =
      t.division === currentTeam.division + 1 && t.cash >= 300_000 && career.reputation >= 55;
    return higherDiv || lateralUpgrade || rebuildChallenge;
  });

  if (candidates.length === 0) return null;
  const chosen = pick(candidates);
  const signingBonus = Math.round(
    (45_000 + (6 - chosen.division) * 35_000 + career.level * 5_000) / 5000
  ) * 5000;

  const reason =
    chosen.division < currentTeam.division
      ? `Projeto na Divisão ${chosen.division}: diretoria impressionada com sua reputação (${career.reputation}) e nível ${career.level}.`
      : chosen.cash > currentTeam.cash
      ? `Proposta ambiciosa com maior orçamento ($${chosen.cash.toLocaleString('pt-BR')}) para brigar por títulos.`
      : `Convite para comandar reconstrução esportiva da organização ${chosen.name}.`;

  return {
    id: uidFactory('job'),
    targetManagerId: career.id,
    fromTeamId: chosen.id,
    fromTeamName: chosen.name,
    fromTeamTag: chosen.tag,
    fromRegion: chosen.region,
    fromDivision: chosen.division,
    fromCash: chosen.cash,
    fromVrsRank: chosen.vrsRank,
    signingBonus,
    reason,
    createdAt: now,
    expiresAt: now + 36 * 60 * 60 * 1000,
    status: 'pending',
  };
}

export { COACH_SPECIALTY_META, MANAGER_STYLE_META };
