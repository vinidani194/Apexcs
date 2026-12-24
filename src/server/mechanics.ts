import {
  AgentProfileType,
  BombsiteDuo,
  ClubAmbassadorSpec,
  GlobalCircuitEvent,
  GlobalCircuitEventId,
  Player,
  PlayerAgent,
  PlayerInquiryReport,
  PlayerPersonality,
  SeasonAwardPlayerSummary,
  SeasonAwardsEntry,
  Team,
} from '../types/game.js';

export const AMBASSADOR_CATALOG: ClubAmbassadorSpec[] = [
  {
    id: 'amb_gaules_br',
    handle: 'TriboCast',
    realName: 'Alexandre Monteiro',
    nationality: 'BR',
    specialty: 'Watch Party & Narração de Torneios',
    tier: 'Lenda CS',
    signingFee: 220000,
    weeklyRetainer: 18500,
    matchMediaBonus: 7200,
    fanbasePerMatch: 210,
    sponsorAppealBonusPct: 12,
    description: 'Transmite todos os jogos do clube com audiência massiva, explodindo torcida e apelo comercial.',
  },
  {
    id: 'amb_ohne_de',
    handle: 'PixelSkinz',
    realName: 'Mark Zimmermann',
    nationality: 'DE',
    specialty: 'Co-Stream Europeu & Skins',
    tier: 'Lenda CS',
    signingFee: 195000,
    weeklyRetainer: 16500,
    matchMediaBonus: 6500,
    fanbasePerMatch: 185,
    sponsorAppealBonusPct: 10,
    description: 'Co-streamer europeu de altíssimo alcance em Masters, Copas Regionais e Majors.',
  },
  {
    id: 'amb_fl0m_us',
    handle: 'ScopeNA',
    realName: 'Erik Callahan',
    nationality: 'US',
    specialty: 'Análise Tática & Comunidade NA',
    tier: 'Internacional',
    signingFee: 135000,
    weeklyRetainer: 11500,
    matchMediaBonus: 4600,
    fanbasePerMatch: 135,
    sponsorAppealBonusPct: 8,
    description: 'Ex-pro norte-americano focado em conteúdo de bastidores e engajamento constante nas divisões.',
  },
  {
    id: 'amb_pasha_pl',
    handle: 'BicepsLegend',
    realName: 'Jarosław Kowalski',
    nationality: 'PL',
    specialty: 'Ex-Campeão de Major & Acampamento CS',
    tier: 'Lenda CS',
    signingFee: 180000,
    weeklyRetainer: 15000,
    matchMediaBonus: 5800,
    fanbasePerMatch: 170,
    sponsorAppealBonusPct: 11,
    description: 'Ícone carismático da velha guarda que eleva o prestígio da marca e atrai contratos globais.',
  },
  {
    id: 'amb_mch_br',
    handle: 'TaticoLive',
    realName: 'Jean-Michel Dias',
    nationality: 'BR',
    specialty: 'Mesa Redonda & Demo Review',
    tier: 'Internacional',
    signingFee: 115000,
    weeklyRetainer: 9800,
    matchMediaBonus: 4100,
    fanbasePerMatch: 120,
    sponsorAppealBonusPct: 7,
    description: 'Analista carismático que amplia a exposição diária do clube nas transmissões das divisões.',
  },
  {
    id: 'amb_ksc_ar',
    handle: 'LatamClutch',
    realName: 'Tomás Villalba',
    nationality: 'AR',
    specialty: 'Highlights & Comunidade LATAM',
    tier: 'Regional',
    signingFee: 62000,
    weeklyRetainer: 5200,
    matchMediaBonus: 2400,
    fanbasePerMatch: 85,
    sponsorAppealBonusPct: 5,
    description: 'Criador de conteúdo ágil com ótimo custo-benefício para clubes em ascensão nas Divisões 3 a 5.',
  },
  {
    id: 'amb_sakura_jp',
    handle: 'KitsuneFPS',
    realName: 'Haruka Takahashi',
    nationality: 'JP',
    specialty: 'Streaming Ásia & Merchandising',
    tier: 'Internacional',
    signingFee: 125000,
    weeklyRetainer: 10400,
    matchMediaBonus: 4400,
    fanbasePerMatch: 140,
    sponsorAppealBonusPct: 8,
    description: 'Impulsiona vendas de camisas e audiência asiática durante o circuito inteiro.',
  },
  {
    id: 'amb_nato_dk',
    handle: 'NordicDemo',
    realName: 'Niels Lindholm',
    nationality: 'DK',
    specialty: 'Conteúdo Educacional & Scrims',
    tier: 'Regional',
    signingFee: 58000,
    weeklyRetainer: 4800,
    matchMediaBonus: 2200,
    fanbasePerMatch: 75,
    sponsorAppealBonusPct: 4,
    description: 'Entrada acessível para clubes menores construírem receita de mídia constante todos os dias.',
  },
];

export interface GlobalEventTemplate {
  id: GlobalCircuitEventId;
  title: string;
  category: 'Patch CS' | 'Evento Global';
  shortBadge: string;
  description: string;
  effectsSummary: string;
}

export const GLOBAL_EVENT_CATALOG: GlobalEventTemplate[] = [
  {
    id: 'patch_awp_buff',
    title: 'Patch CS — Meta Sniper & AWP',
    category: 'Patch CS',
    shortBadge: 'Patch AWP',
    description: 'Atualização de balanceamento acelerou o scope e a mobilidade da AWP no servidor competitivo.',
    effectsSummary: 'AWPers recebem +4% impacto em duelo · Posturas Defensivas ganham +1.5% no lado CT',
  },
  {
    id: 'patch_rifle_entry_meta',
    title: 'Patch CS — Meta Rifles & Entry',
    category: 'Patch CS',
    shortBadge: 'Patch Entry',
    description: 'Ajustes de spray em AK-47/M4 e smokes mais curtas favorecem entradas explosivas e trocas rápidas.',
    effectsSummary: 'Entry Fraggers e Riflers +3.5% impacto · Estilo Agressivo e Rush B/A +1.8% no lado TR',
  },
  {
    id: 'patch_force_buy_meta',
    title: 'Patch CS — Meta Eco & Force-Buy',
    category: 'Patch CS',
    shortBadge: 'Patch Force',
    description: 'Submetralhadoras e pistolas receberam bônus de precisão em movimento, deixando rounds armados mais perigosos.',
    effectsSummary: 'Rounds de Eco e Force-Buy têm +4.5% chance de zebra · Pistols & Clutches mais decisivos',
  },
  {
    id: 'event_hardware_expo',
    title: 'Global Hardware Expo',
    category: 'Evento Global',
    shortBadge: 'Hardware -15%',
    description: 'Feira internacional de periféricos reduz temporariamente o preço de equipamentos e caixas.',
    effectsSummary: '-15% no custo de periféricos individuais e caixas de equipamentos na Loja do Clube',
  },
  {
    id: 'event_viewership_boom',
    title: 'Boom de Audiência Global',
    category: 'Evento Global',
    shortBadge: 'Mídia +30%',
    description: 'Explosão de audiência nas transmissões do circuito impulsiona merch, watch parties e embaixadores.',
    effectsSummary: '+30% receita de Merch, Watch Parties e bônus de mídia dos Embaixadores em todos os jogos',
  },
  {
    id: 'event_academy_week',
    title: 'Semana Global de Olheiros',
    category: 'Evento Global',
    shortBadge: 'Base +25%',
    description: 'Peneiras mundiais acontecem simultaneamente, facilitando a descoberta de jovens Wonderkids.',
    effectsSummary: '-20% custo de Prospecção da Base · +25% chance de revelar jovens Wonderkids',
  },
];

export const PERSONALITY_META: Record<
  PlayerPersonality,
  {
    label: string;
    shortEffect: string;
    bigStageBonus: number; // Applied in Playoffs, Relegation, Masters, Regional, RMR, Major
    divisionBonus: number; // Applied in regular Division matches
    fatigueMult: number;
    moraleDecayShield: number; // 0..1 reduces morale loss
    clutchBonus: number;
  }
> = {
  Profissional: {
    label: 'Profissional (Grinder)',
    shortEffect: '-15% fadiga por jogo · Consistência máxima nas divisões',
    bigStageBonus: 0.6,
    divisionBonus: 1.0,
    fatigueMult: 0.85,
    moraleDecayShield: 0.3,
    clutchBonus: 0.5,
  },
  Competitivo: {
    label: 'Competitivo (Online Hero)',
    shortEffect: '+2.0% impacto em jogos de Divisão e +1.0% em finais',
    bigStageBonus: 1.0,
    divisionBonus: 2.0,
    fatigueMult: 1.0,
    moraleDecayShield: 0.15,
    clutchBonus: 1.0,
  },
  Frio: {
    label: 'Frio (Clutch de Arena)',
    shortEffect: '+2.6% impacto em Playoffs, Relegation, Masters, Regional, RMR e Major',
    bigStageBonus: 2.6,
    divisionBonus: 0.4,
    fatigueMult: 0.95,
    moraleDecayShield: 0.35,
    clutchBonus: 2.5,
  },
  Carismático: {
    label: 'Carismático (Líder de Vestiário)',
    shortEffect: 'Protege o elenco contra queda de moral e impulsiona torcida',
    bigStageBonus: 0.8,
    divisionBonus: 0.8,
    fatigueMult: 0.92,
    moraleDecayShield: 0.5,
    clutchBonus: 0.8,
  },
  Instável: {
    label: 'Instável (Temperamental)',
    shortEffect: 'Alto pico de impacto (+3%) quando moral >= 75, cai sob pressão baixa',
    bigStageBonus: 0.0,
    divisionBonus: 0.5,
    fatigueMult: 1.08,
    moraleDecayShield: 0.0,
    clutchBonus: 0.0,
  },
  Veterano: {
    label: 'Veterano (Âncora de Palco)',
    shortEffect: '+1.8% em jogos eliminatórios e estabilidade em Overtime',
    bigStageBonus: 1.8,
    divisionBonus: 0.6,
    fatigueMult: 0.94,
    moraleDecayShield: 0.45,
    clutchBonus: 1.8,
  },
};

export function pickNextGlobalEvent(
  currentEventId: GlobalCircuitEventId | null | undefined,
  now: number,
  triggerSource: GlobalCircuitEvent['triggerSource']
): GlobalCircuitEvent {
  const pool = GLOBAL_EVENT_CATALOG.filter((e) => e.id !== currentEventId);
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? GLOBAL_EVENT_CATALOG[0];
  return {
    ...picked,
    startedAt: now,
    rotatesAfterLabel: 'Rotaciona diariamente após a final do Masters (21h BRT)',
    triggerSource,
  };
}

export function computeDuoSynergyTier(synergy: number): {
  label: string;
  bonusPct: number;
  tone: 'slate' | 'sky' | 'emerald' | 'amber';
} {
  if (synergy >= 85) return { label: 'Lendários', bonusPct: 2.4, tone: 'amber' };
  if (synergy >= 60) return { label: 'Dupla Letal', bonusPct: 1.6, tone: 'emerald' };
  if (synergy >= 30) return { label: 'Entrosados', bonusPct: 0.9, tone: 'sky' };
  return { label: 'Em Formação', bonusPct: 0.3, tone: 'slate' };
}

export function getTeamActiveDuosBonusPct(team: Team, starterIds: Set<string>): number {
  const duos = team.duos ?? [];
  let total = 0;
  for (const duo of duos) {
    if (starterIds.has(duo.playerAId) && starterIds.has(duo.playerBId) && duo.synergy >= 20) {
      total += computeDuoSynergyTier(duo.synergy).bonusPct * 0.35;
    }
  }
  return Math.min(4.2, Number(total.toFixed(2)));
}

export function updateTeamDuosAfterMatch(team: Team, starterIds: string[], won: boolean, now: number): void {
  if (starterIds.length < 2) return;
  const existing = team.duos ?? [];
  const duoMap = new Map<string, BombsiteDuo>();
  for (const d of existing) {
    const key = [d.playerAId, d.playerBId].sort().join('::');
    duoMap.set(key, d);
  }

  for (let i = 0; i < starterIds.length; i++) {
    for (let j = i + 1; j < starterIds.length; j++) {
      const [a, b] = [starterIds[i], starterIds[j]].sort();
      const key = `${a}::${b}`;
      const cur = duoMap.get(key) ?? {
        playerAId: a,
        playerBId: b,
        matchesTogether: 0,
        synergy: 10,
        lastPlayedAt: now,
      };
      cur.matchesTogether += 1;
      cur.synergy = Math.min(100, Math.round((cur.synergy + (won ? 4.5 : 2.5)) * 10) / 10);
      cur.lastPlayedAt = now;
      duoMap.set(key, cur);
    }
  }

  // Keep top 12 duos by recency & synergy so state remains compact
  team.duos = Array.from(duoMap.values())
    .sort((x, y) => y.synergy - x.synergy || y.lastPlayedAt - x.lastPlayedAt)
    .slice(0, 12);
}

export function getAntiStratCost(team: Team): number {
  const analystLvl = team.staff?.analystLevel ?? 0;
  const warRoomLvl = team.hq?.warRoom ?? 0;
  const discount = Math.min(0.45, analystLvl * 0.1 + warRoomLvl * 0.04);
  return Math.round(12000 * (1 - discount));
}

export function getAntiStratEdgePct(team: Team): number {
  const analystLvl = team.staff?.analystLevel ?? 0;
  const warRoomLvl = team.hq?.warRoom ?? 0;
  return Number(Math.min(6.5, 3.5 + analystLvl * 0.65 + warRoomLvl * 0.25).toFixed(2));
}

export function getLoanTerms(player: Player): { loanFee: number; wageSharePct: number; weeklyBorrowerWage: number } {
  const loanFee = Math.max(8000, Math.round(player.marketValue * 0.12));
  const wageSharePct = 60;
  const weeklyBorrowerWage = Math.max(800, Math.round((player.salary * wageSharePct) / 100));
  return { loanFee, wageSharePct, weeklyBorrowerWage };
}

export function computeSeasonAwards(
  seasonNumber: number,
  teams: Map<string, Team>,
  players: Map<string, Player>,
  now: number
): SeasonAwardsEntry {
  const scored: SeasonAwardPlayerSummary[] = [];

  for (const p of players.values()) {
    if (p.isAcademy || p.isStandIn) continue;
    const team = p.teamId ? teams.get(p.teamId) : undefined;
    const maps = p.careerStats.mapsPlayed;
    const avgRating =
      maps > 0
        ? Number((p.careerStats.ratingSum / maps).toFixed(2))
        : Number((0.92 + (p.overall - 68) * 0.014).toFixed(2));
    const adr =
      p.careerStats.totalRounds > 0
        ? Number((p.careerStats.totalDamage / p.careerStats.totalRounds).toFixed(1))
        : Number((66 + (p.overall - 65) * 0.8).toFixed(1));
    const division = team?.division ?? 5;
    const divWeight = division === 1 ? 1.18 : division === 2 ? 1.1 : division === 3 ? 1.03 : division === 4 ? 0.98 : 0.94;
    const sampleWeight = Math.min(1.12, 0.88 + Math.min(maps, 20) * 0.012);
    const vrsBonus = team ? Math.min(0.18, team.vrsPoints / 12000) : 0;
    const score = Number((((avgRating * 55 + p.overall * 0.65) * divWeight * sampleWeight) + vrsBonus * 100).toFixed(2));

    scored.push({
      playerId: p.id,
      nickname: p.nickname,
      role: p.role,
      nationality: p.nationality,
      age: p.age,
      overall: p.overall,
      teamId: team?.id ?? null,
      teamTag: team?.tag ?? 'FA',
      teamName: team?.name ?? 'Agente Livre',
      division,
      avgRating,
      adr,
      mapsPlayed: maps,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score || b.avgRating - a.avgRating || b.overall - a.overall);
  const top20 = scored.slice(0, 20).map((item, idx) => ({ ...item, rank: idx + 1 }));

  const divisionMvps: Record<number, SeasonAwardPlayerSummary | null> = {
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  };
  for (let div = 1; div <= 5; div++) {
    const candidate = scored.find((s) => s.teamId !== null && s.division === div) ?? null;
    divisionMvps[div] = candidate ? { ...candidate } : null;
  }

  const rookieOfSeason = scored.find((s) => s.age <= 20 && s.teamId !== null) ?? scored.find((s) => s.age <= 21) ?? null;
  const bestIgl = scored.find((s) => s.role === 'IGL' && s.teamId !== null) ?? null;
  const bestAwper = scored.find((s) => s.role === 'AWPer' && s.teamId !== null) ?? null;

  return {
    seasonNumber,
    generatedAt: now,
    top20,
    divisionMvps,
    rookieOfSeason: rookieOfSeason ? { ...rookieOfSeason } : null,
    bestIgl: bestIgl ? { ...bestIgl } : null,
    bestAwper: bestAwper ? { ...bestAwper } : null,
  };
}

const AGENT_NAMES = [
  'Jorge Mendes-CS',
  'Mino Kjaer',
  'Rafael Fonseca',
  'Viktor Sokolov',
  'Lucas Almeida',
  'Henrik Lindqvist',
  'Marek Kowalski',
  'Camila Torres',
  'Tomás Navarro',
  'Dario Conti',
  'Sven Lindholm',
  'André Vasconcelos',
  'Nikola Petrovic',
  'Bruno Carvalho',
  'Alexei Morozov',
  'Gabriel Tavares',
];

export function createPlayerAgent(seedStr: string, playerAge: number, playerOverall: number): PlayerAgent {
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const profiles: AgentProfileType[] = ['shark', 'loyal', 'spotlight', 'developer'];
  let profile = profiles[h % profiles.length];
  if (playerAge <= 20 && (h % 10) < 4) profile = 'developer';
  else if (playerOverall >= 88 && (h % 10) < 4) profile = 'shark';
  else if (playerOverall >= 84 && (h % 10) === 5) profile = 'spotlight';

  const commissionPct =
    profile === 'shark'
      ? 12 + (h % 7) // 12..18%
      : profile === 'spotlight'
      ? 8 + (h % 5) // 8..12%
      : profile === 'developer'
      ? 5 + (h % 4) // 5..8%
      : 4 + (h % 3); // 4..6%

  const reputation = Math.min(5, Math.max(1, Math.round((playerOverall - 60) / 8) + (profile === 'shark' ? 1 : 0)));
  return {
    name: AGENT_NAMES[h % AGENT_NAMES.length],
    profile,
    commissionPct,
    reputation,
  };
}

export function evaluatePlayerInquiry(params: {
  player: Player;
  buyer: Team;
  seller: Team;
  sellerSameRoleCount: number;
  hasBiddingWar: boolean;
}): PlayerInquiryReport {
  const { player, buyer, seller, sellerSameRoleCount, hasBiddingWar } = params;
  const agent = player.agent ?? createPlayerAgent(player.id, player.age, player.overall);
  const buyoutClause = player.buyoutClause ?? Math.round(player.marketValue * 1.75);

  let score = 54;
  const divDiff = seller.division - buyer.division; // positive = buyer is in a HIGHER division
  score += Math.max(-14, Math.min(18, divDiff * 6));
  const vrsDiff = buyer.vrsPoints - seller.vrsPoints;
  score += Math.max(-10, Math.min(14, Math.round(vrsDiff / 50)));
  // Financial ambition equalizes playing field: any club (even Div 3-5) with cash to pay the fee/buyout attracts players!
  if (buyer.cash >= buyoutClause) score += 18;
  else if (buyer.cash >= player.marketValue * 1.15) score += 10;

  // Playing time & morale factor
  if (!player.isStarter) score += 14;
  if ((player.benchMatchesStreak ?? 0) >= 4) score += 10;
  if (player.morale <= 55) score += 12;
  else if (player.morale >= 88) score -= 6;

  // Agent profile impact!
  let agentDelta = 0;
  let agentQuote = '';
  if (agent.profile === 'shark') {
    const richBonus = buyer.cash > seller.cash * 1.15 || buyer.division <= seller.division ? 20 : 6;
    agentDelta = richBonus;
    agentQuote =
      richBonus >= 15
        ? `${agent.name} (Tubarão): "Meu cliente quer um contrato maior. Se colocarem dinheiro forte e minha comissão (${agent.commissionPct}%), eu destravo a saída hoje."`
        : `${agent.name} (Tubarão): "Só abro conversa se a oferta salarial e a taxa valerem muito a pena."`;
  } else if (agent.profile === 'loyal') {
    agentDelta = player.morale >= 68 && player.isStarter ? -18 : -4;
    agentQuote =
      agentDelta <= -12
        ? `${agent.name} (Fiel): "${player.nickname} está feliz no projeto da ${seller.tag}. Só sai se pagarem praticamente a multa cheia."`
        : `${agent.name} (Fiel): "Respeitamos a ${seller.tag}, mas se o projeto de vocês for sério podemos conversar."`;
  } else if (agent.profile === 'spotlight') {
    const bigClub =
      buyer.division <= 2 ||
      buyer.vrsRank <= 16 ||
      (buyer.fanbase ?? 0) >= 25_000 ||
      (buyer.ambassadors?.length ?? 0) > 0;
    agentDelta = bigClub ? 22 : -14;
    agentQuote = bigClub
      ? `${agent.name} (Holofote): "A vitrine da ${buyer.tag} é exatamente o que queremos! Vou pressionar a ${seller.tag} para facilitar o negócio."`
      : `${agent.name} (Holofote): "Buscamos mais mídia, torcida ou Divisão 1/2. Vai ser difícil convencer ${player.nickname} agora."`;
  } else {
    // developer
    const goodInfra =
      (buyer.hq?.bioLab ?? 0) >= 2 ||
      (buyer.hq?.bootcamp ?? 0) >= 2 ||
      (buyer.hq?.academyHub ?? 0) >= 2 ||
      (buyer.offlineAutopilot?.autoRotateWhenOnline ?? true);
    agentDelta = goodInfra && player.age <= 24 ? 20 : goodInfra ? 10 : -10;
    agentQuote =
      agentDelta >= 10
        ? `${agent.name} (Formador): "A estrutura de treino e rotação da ${buyer.tag} é ideal para a evolução de ${player.nickname}. Estou apoiando a mudança!"`
        : `${agent.name} (Formador): "Precisamos de melhor estrutura (CT/Bio-Lab) e garantia de minutos para evoluir a carreira dele."`;
  }

  score = Math.max(5, Math.min(98, score + agentDelta));

  const agentVerdict: PlayerInquiryReport['agentVerdict'] =
    agentDelta >= 10 ? 'Facilitando' : agentDelta <= -8 ? 'Dificultando' : 'Neutro';
  const interestLevel: PlayerInquiryReport['interestLevel'] =
    score >= 70 ? 'Alto' : score >= 46 ? 'Moderado' : score >= 28 ? 'Baixo' : 'Recusado';

  // Estimate what the owning club will ask for (bounded by buyoutClause!)
  let askMult = player.listedForTransfer ? 0.96 : player.isStarter ? 1.32 : 1.08;
  if (sellerSameRoleCount <= 1) askMult += 0.22; // Owning club has no backup for this role -> resists harder!
  else if (sellerSameRoleCount >= 3) askMult -= 0.14; // Excess in role -> easier to deal
  if (agentVerdict === 'Facilitando') askMult -= 0.08;
  if (agentVerdict === 'Dificultando') askMult += 0.12;
  if (hasBiddingWar) askMult += 0.14;

  const rawAsk = Math.round((player.marketValue * askMult) / 1000) * 1000;
  const estimatedClubAsk = Math.max(
    Math.round((player.marketValue * 0.85) / 1000) * 1000,
    Math.min(buyoutClause, rawAsk)
  );

  const salaryMult = agent.profile === 'shark' ? 1.15 : agent.profile === 'loyal' ? 1.03 : 1.08;
  const suggestedSalary = Math.round((player.salary * salaryMult) / 100) * 100;

  return {
    playerId: player.id,
    playerNickname: player.nickname,
    playerRole: player.role,
    playerOverall: player.overall,
    ownerTeamId: seller.id,
    ownerTeamTag: seller.tag,
    ownerTeamName: seller.name,
    agent,
    interestLevel,
    interestScore: score,
    agentVerdict,
    agentQuote,
    estimatedClubAsk,
    buyoutClause,
    agentCommissionPct: agent.commissionPct,
    suggestedSalary,
    hasBiddingWar,
  };
}
