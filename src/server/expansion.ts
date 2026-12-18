import crypto from 'crypto';
import {
  CityEconomyState,
  JerseyPattern,
  ManagerDilemma,
  NamingRightsDeal,
  Player,
  PlayerPerkId,
  PlayerPersonality,
  PlayerRole,
  PresidentProfile,
  SponsorSlot,
  Team,
  TeamJersey,
  TeamSponsor,
} from '../types/game.ts';
import { CitySpec, GLOBAL_CITIES, getCityById } from '../lib/cities.ts';

export const COACH_NAMES: string[] = [
  'Rafael "Tatico" Mendes',
  'Kael "Vektor" Novak',
  'Henrik "Nord" Lind',
  'Lukas "Krieg" Brandt',
  'Mateus "Cobra" Silva',
  'Soren "Haze" Holm',
  'Igor "Sokol" Volkov',
  'Tarik "Pulse" Haddad',
  'Kenji "Ronin" Sato',
  'Diego "Muro" Castro',
  'Tomas "Aegis" Kral',
  'Alex "Echo" Mercer',
  'Bruno "Fenix" Rocha',
  'Niko "Tundra" Laine',
  'Victor "Hex" Moreau',
  'Jonas "Rift" Weber',
  'Caio "Mirage" Duarte',
  'Marek "Bunker" Kowalski',
  'Liam "Zero" Gallagher',
  'Yuki "Kitsune" Tanaka',
];

export const INVESTOR_GROUPS: { name: string; sector: string }[] = [
  { name: 'Vanguard Esports Holdings', sector: 'Fundo Global de Esports' },
  { name: 'Nordic Gaming Ventures', sector: 'Venture Capital Escandinavo' },
  { name: 'Latam Pro Capital', sector: 'Grupo de Investimento Esportivo' },
  { name: 'Kurogane Media Group', sector: 'Conglomerado de Entretenimento' },
  { name: 'Obsidian Arena Partners', sector: 'Holding de Arenas & Mídia' },
  { name: 'Atlas Sports Syndicate', sector: 'Agência Internacional de Talentos' },
  { name: 'Hyperion Tech Fund', sector: 'Investidora de Hardware & Cloud' },
  { name: 'Solstice Esports Partners', sector: 'Consórcio de Patrocinadores' },
];

const PERSONALITIES: PlayerPersonality[] = [
  'Profissional',
  'Competitivo',
  'Frio',
  'Carismático',
  'Instável',
  'Veterano',
];

const JERSEY_PATTERNS: JerseyPattern[] = [
  'classic',
  'stripes',
  'chevron',
  'diagonal',
  'split',
  'gradient',
];

function pickOne<T>(arr: readonly T[]): T {
  return arr[crypto.randomInt(0, arr.length)];
}

export function pickCoachName(exclude?: string): string {
  const pool = exclude ? COACH_NAMES.filter((n) => n !== exclude) : COACH_NAMES;
  return pickOne(pool.length > 0 ? pool : COACH_NAMES);
}

export function assignPlayerPersonalityAndPerks(params: {
  role: PlayerRole;
  overall: number;
  age: number;
  potential: number;
}): { personality: PlayerPersonality; perks: PlayerPerkId[] } {
  const { role, overall, age, potential } = params;
  let personality: PlayerPersonality = pickOne(PERSONALITIES);
  if (age >= 27 && Math.random() < 0.45) personality = 'Veterano';
  else if (overall >= 84 && Math.random() < 0.35) personality = 'Competitivo';

  const pool: PlayerPerkId[] = [];
  if (role === 'IGL') pool.push('igl_mentor', 'ice_veins', 'eco_cobra');
  if (role === 'AWPer') pool.push('clutch_minister', 'lan_monster', 'ice_veins', 'fan_favorite');
  if (role === 'Entry') pool.push('entry_fragger', 'pistol_king', 'tilt_prone', 'eco_cobra');
  if (role === 'Lurker') pool.push('clutch_minister', 'ice_veins', 'eco_cobra');
  if (role === 'Rifler') pool.push('pistol_king', 'lan_monster', 'fan_favorite', 'entry_fragger');

  if (age <= 20 && potential >= 4) pool.push('prodigy', 'prodigy');
  if (personality === 'Carismático') pool.push('fan_favorite');
  if (personality === 'Instável') pool.push('tilt_prone');
  if (personality === 'Frio') pool.push('ice_veins');
  if (overall >= 85) pool.push('lan_monster', 'clutch_minister');

  const perks: PlayerPerkId[] = [];
  const targetCount = overall >= 83 || (age <= 19 && potential === 5) ? 2 : 1;
  let attempts = 0;
  while (perks.length < targetCount && attempts < 12) {
    attempts++;
    const candidate = pickOne(pool.length > 0 ? pool : (['pistol_king', 'clutch_minister', 'ice_veins'] as PlayerPerkId[]));
    if (perks.includes(candidate)) continue;
    // Prevent contradictory perks
    if (candidate === 'tilt_prone' && perks.includes('ice_veins')) continue;
    if (candidate === 'ice_veins' && perks.includes('tilt_prone')) continue;
    perks.push(candidate);
  }

  return { personality, perks };
}

export function calculatePlayerMarketValue(params: {
  overall: number;
  age: number;
  potential: number;
  perks?: PlayerPerkId[];
  isWonderkid?: boolean;
}): number {
  const ovr = Math.max(50, Math.min(99, params.overall));

  // Smooth exponential curve tied tightly to OVR tier:
  // 65 -> ~$32k | 72 -> ~$80k | 78 -> ~$245k | 83 -> ~$700k
  // 86 -> ~$1.45M | 88 -> ~$2.4M | 90 -> ~$4.1M | 92 -> ~$6.8M | 94 -> ~$10.6M
  let baseValue: number;
  if (ovr <= 74) {
    baseValue = 16_000 * Math.pow(1.135, Math.max(0, ovr - 58));
  } else if (ovr <= 83) {
    const anchor74 = 16_000 * Math.pow(1.135, 16); // ~121k
    baseValue = anchor74 * Math.pow(1.22, ovr - 74);
  } else if (ovr <= 90) {
    const anchor83 = 16_000 * Math.pow(1.135, 16) * Math.pow(1.22, 9); // ~725k
    baseValue = anchor83 * Math.pow(1.28, ovr - 83);
  } else {
    const anchor90 =
      16_000 * Math.pow(1.135, 16) * Math.pow(1.22, 9) * Math.pow(1.28, 7); // ~4.08M
    baseValue = anchor90 * Math.pow(1.25, ovr - 90);
  }

  // Age & Potential multiplier
  let ageFactor = 1.0;
  if (params.age <= 18) ageFactor = 1.24;
  else if (params.age <= 20) ageFactor = 1.16;
  else if (params.age <= 23) ageFactor = 1.06;
  else if (params.age >= 29) ageFactor = 0.84;
  else if (params.age >= 27) ageFactor = 0.92;

  const potFactor =
    params.potential >= 5
      ? 1.28
      : params.potential === 4
      ? 1.1
      : params.potential === 3
      ? 1.0
      : 0.9;

  // Wonderkid ("Joia da Base") generational valuation premium
  let wonderkidFactor = 1.0;
  if (params.isWonderkid) {
    wonderkidFactor = params.age <= 21 ? 1.55 : 1.32;
  } else if (params.age <= 19 && params.potential === 5 && ovr >= 76) {
    wonderkidFactor = 1.28;
  }

  // Perks premium
  const perks = params.perks ?? [];
  let perkFactor = 1 + perks.length * 0.05;
  if (perks.includes('prodigy')) perkFactor += 0.1;
  if (perks.includes('lan_monster') || perks.includes('clutch_minister')) perkFactor += 0.06;

  const raw = baseValue * ageFactor * potFactor * wonderkidFactor * perkFactor;
  const roundingStep = raw >= 1_000_000 ? 25_000 : raw >= 200_000 ? 5_000 : 1_000;
  return Math.max(15_000, Math.round(raw / roundingStep) * roundingStep);
}

export function calculatePlayerSalary(
  marketValue: number,
  overall: number,
  isAcademy = false
): number {
  const baseWeekly =
    overall >= 90
      ? 16_000 + (overall - 90) * 3_500
      : overall >= 84
      ? 7_500 + (overall - 84) * 1_400
      : overall >= 76
      ? 2_800 + (overall - 76) * 550
      : 900 + Math.max(0, overall - 60) * 115;
  const valueShare = Math.min(22_000, Math.round(marketValue * 0.0022));
  const raw = (baseWeekly + valueShare) * (isAcademy ? 0.45 : 1);
  return Math.max(600, Math.round(raw / 100) * 100);
}

export function computeBuyoutClause(
  player: Pick<Player, 'overall' | 'marketValue' | 'potential' | 'perks' | 'contractSeasonsLeft' | 'isWonderkid'>
): number {
  const ovr = player.overall;
  const mult =
    ovr >= 90 ? 1.95 : ovr >= 85 ? 1.8 : ovr >= 80 ? 1.68 : ovr >= 74 ? 1.55 : 1.45;
  const wonderkidBoost = player.isWonderkid ? 1.25 : 1.0;
  const contractFactor = 1 + Math.max(0, (player.contractSeasonsLeft ?? 2) - 1) * 0.1;
  const raw = player.marketValue * mult * wonderkidBoost * contractFactor;
  const step = raw >= 1_000_000 ? 25_000 : 5_000;
  return Math.max(45_000, Math.round(raw / step) * step);
}

export function createDefaultJersey(primaryColor: string, secondaryColor: string, sponsorText?: string): TeamJersey {
  return {
    pattern: pickOne(JERSEY_PATTERNS),
    primaryColor: /^#[0-9A-Fa-f]{6}$/.test(primaryColor) ? primaryColor : '#F59E0B',
    secondaryColor: /^#[0-9A-Fa-f]{6}$/.test(secondaryColor) ? secondaryColor : '#0F172A',
    accentColor: '#F8FAFC',
    collarColor: '#1E293B',
    sponsorText: sponsorText ? sponsorText.slice(0, 22) : undefined,
  };
}

export function createDefaultFanbase(division: number, titlesWon: number): number {
  const baseByDiv: Record<number, [number, number]> = {
    1: [44_000, 96_000],
    2: [18_000, 44_000],
    3: [7_500, 19_000],
    4: [2_800, 7_800],
    5: [1_200, 3_400],
  };
  const [min, max] = baseByDiv[division] ?? [1_500, 4_000];
  return crypto.randomInt(min, max) + titlesWon * 3_500;
}

export function generateManagerDilemma(team: Team, now: number): ManagerDilemma {
  const id = `dil_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const expiresAt = now + 12 * 60 * 60 * 1000;

  // Special Millionaire Investor offer for lower-division human clubs (Div 3-5) without backing yet
  if (team.division >= 3 && !team.investorBacking && Math.random() < 0.32) {
    const inv = pickOne(INVESTOR_GROUPS);
    const megaAmount = team.division === 5 ? 1_450_000 : team.division === 4 ? 1_850_000 : 2_300_000;
    const safeAmount = Math.round(megaAmount * 0.52);
    return {
      id,
      title: `Proposta de Aporte: ${inv.name}`,
      category: 'Investidor',
      description: `Olheiros da ${inv.name} (${inv.sector}) estão buscando projetos promissores fora da elite para transformar em potência. Eles oferecem um aporte milionário para o [${team.tag}] disputar leilões e subir de divisão.`,
      createdAt: now,
      expiresAt,
      choices: [
        {
          id: 'accept_full',
          label: `Aceitar aporte agressivo (+$${(megaAmount / 1_000_000).toFixed(2)}M)`,
          effectPreview: `+$${megaAmount.toLocaleString('pt-BR')} em caixa · +1.800 torcedores · -4% Moral (pressão por resultados)`,
          cashDelta: megaAmount,
          fanbaseDelta: 1800,
          moraleDelta: -4,
        },
        {
          id: 'accept_balanced',
          label: `Acordo de parceria controlada (+$${(safeAmount / 1_000_000).toFixed(2)}M)`,
          effectPreview: `+$${safeAmount.toLocaleString('pt-BR')} em caixa · +900 torcedores · +4% Entrosamento`,
          cashDelta: safeAmount,
          fanbaseDelta: 900,
          chemistryDelta: 4,
        },
        {
          id: 'decline_independent',
          label: 'Recusar e manter 100% de independência',
          effectPreview: '+6% Moral do elenco · +500 torcedores fiéis',
          moraleDelta: 6,
          fanbaseDelta: 500,
        },
      ],
    };
  }

  const templates: Omit<ManagerDilemma, 'id' | 'createdAt' | 'expiresAt'>[] = [
    {
      title: 'Convite para Showmatch com Streamer Famoso',
      category: 'Mídia',
      description: `Um dos maiores streamers de CS da região convidou a lineup do [${team.tag}] para um showmatch beneficente hoje à noite. A visibilidade é enorme, mas o elenco pode cansar um pouco antes dos jogos oficiais.`,
      choices: [
        {
          id: 'play_showmatch',
          label: 'Participar com a lineup titular',
          effectPreview: '+2.400 torcedores · +$45.000 de mídia · +10% Fadiga',
          fanbaseDelta: 2400,
          cashDelta: 45000,
          fatigueDelta: 10,
        },
        {
          id: 'send_content',
          label: 'Fazer apenas uma live curta de Q&A',
          effectPreview: '+950 torcedores · +3% Moral',
          fanbaseDelta: 950,
          moraleDelta: 3,
        },
        {
          id: 'focus_scrim',
          label: 'Recusar e focar em revisão de demos',
          effectPreview: '+2 Maestria no Mapa Foco · +3% Entrosamento',
          mapMasteryDelta: 2,
          chemistryDelta: 3,
        },
      ],
    },
    {
      title: 'Estrela do Elenco Pede Folga do Bootcamp',
      category: 'Elenco',
      description: 'Um dos titulares reclamou da rotina intensa de treinos e pediu 24h de descanso longe do servidor para voltar com a cabeça limpa.',
      choices: [
        {
          id: 'grant_rest',
          label: 'Conceder folga para o elenco inteiro',
          effectPreview: '-22% Fadiga · +7% Moral · -2% Entrosamento',
          fatigueDelta: -22,
          moraleDelta: 7,
          chemistryDelta: -2,
        },
        {
          id: 'keep_training',
          label: 'Manter a rotina focada na temporada',
          effectPreview: '+2 Maestria no Mapa Foco · +3% Entrosamento · -6% Moral',
          mapMasteryDelta: 2,
          chemistryDelta: 3,
          moraleDelta: -6,
        },
      ],
    },
    {
      title: 'Patrocinador Relâmpago de Energético',
      category: 'Patrocínio',
      description: 'Uma marca de energéticos quer estampar o peito da camisa do clube em uma campanha viral de 48h com pagamento imediato.',
      choices: [
        {
          id: 'sign_flash',
          label: 'Fechar campanha completa (+$140.000)',
          effectPreview: '+$140.000 em caixa · +1.100 torcedores · +6% Fadiga (gravações)',
          cashDelta: 140000,
          fanbaseDelta: 1100,
          fatigueDelta: 6,
        },
        {
          id: 'light_post',
          label: 'Apenas ação digital nas redes (+$65.000)',
          effectPreview: '+$65.000 em caixa · +450 torcedores',
          cashDelta: 65000,
          fanbaseDelta: 450,
        },
      ],
    },
    {
      title: 'Divergência Tática entre IGL e Coach',
      category: 'Elenco',
      description: 'O capitão quer adotar um ritmo mais solto nos rounds armados, enquanto a comissão técnica prefere execuções cronometradas com utilitários.',
      choices: [
        {
          id: 'back_igl',
          label: 'Dar liberdade ao IGL dentro do servidor',
          effectPreview: '+6% Moral · +4% Entrosamento · -$15.000 ajuste de rotina',
          moraleDelta: 6,
          chemistryDelta: 4,
          cashDelta: -15000,
        },
        {
          id: 'back_coach',
          label: 'Reforçar o plano tático estruturado do Coach',
          effectPreview: '+3 Maestria no Mapa Foco · -3% Moral',
          mapMasteryDelta: 3,
          moraleDelta: -3,
        },
      ],
    },
    {
      title: 'Lançamento de Edição Limitada da Jersey',
      category: 'Mídia',
      description: 'A fornecedora esportiva sugeriu lançar um lote limitado da camisa atual com patch especial dos torcedores fundadores.',
      choices: [
        {
          id: 'invest_drop',
          label: 'Investir no drop especial (-$55.000 agora)',
          effectPreview: '-$55.000 investimento · +3.200 torcedores · +5% Moral',
          cashDelta: -55000,
          fanbaseDelta: 3200,
          moraleDelta: 5,
        },
        {
          id: 'standard_drop',
          label: 'Fazer pré-venda sob demanda (sem risco)',
          effectPreview: '+$75.000 em caixa · +900 torcedores',
          cashDelta: 75000,
          fanbaseDelta: 900,
        },
      ],
    },
    {
      title: 'Convite de Bootcamp Internacional',
      category: 'Bootcamp',
      description: 'Um centro de treinamento europeu abriu vaga de última hora para uma semana de treinos contra equipes de topo mundial.',
      choices: [
        {
          id: 'book_bootcamp',
          label: 'Pagar a viagem e ir para o bootcamp (-$95.000)',
          effectPreview: '-$95.000 · +4 Maestria Mapa Foco · +5% Entrosamento · +8 VRS',
          cashDelta: -95000,
          mapMasteryDelta: 4,
          chemistryDelta: 5,
          vrsDelta: 8,
        },
        {
          id: 'local_practice',
          label: 'Treinar no QG local e poupar caixa',
          effectPreview: '+1 Maestria Mapa Foco · -10% Fadiga',
          mapMasteryDelta: 1,
          fatigueDelta: -10,
        },
      ],
    },
    {
      title: 'Entrevista Polêmica Antes do Campeonato',
      category: 'Mídia',
      description: 'Um portal de esports pediu uma entrevista provocativa mirando os rivais diretos da sua divisão para aquecer a audiência.',
      choices: [
        {
          id: 'trash_talk',
          label: 'Assumir o trash-talk e chamar a atenção',
          effectPreview: '+2.600 torcedores · +6% Moral · +4 VRS (hype)',
          fanbaseDelta: 2600,
          moraleDelta: 6,
          vrsDelta: 4,
        },
        {
          id: 'humble_pr',
          label: 'Manter postura profissional e respeitosa',
          effectPreview: '+$50.000 bônus de imagem · +700 torcedores · +2% Entrosamento',
          cashDelta: 50000,
          fanbaseDelta: 700,
          chemistryDelta: 2,
        },
      ],
    },
  ];

  // Add Bet-specific or City-specific dilemmas when relevant
  const activeSponsors = Object.values(team.sponsors ?? {}).filter(Boolean) as TeamSponsor[];
  const hasBet = activeSponsors.some((s) => s.isBet) || Boolean(team.activeSponsor?.isBet);
  if (hasBet) {
    templates.push({
      title: 'Polêmica com Patrocinador de Apostas (Bet)',
      category: 'Patrocínio',
      description:
        'Parte da comunidade criticou uma campanha agressiva da sua casa de apostas parceira. A marca oferece um bônus milionário para dobrar a exposição na transmissão.',
      choices: [
        {
          id: 'bet_double_down',
          label: 'Aceitar campanha agressiva da Bet (+$220.000)',
          effectPreview: '+$220.000 em caixa · -2.400 torcedores · -3% Moral',
          cashDelta: 220000,
          fanbaseDelta: -2400,
          moraleDelta: -3,
        },
        {
          id: 'bet_responsible',
          label: 'Exigir campanha de jogo responsável (postura firme)',
          effectPreview: '+$65.000 · +1.800 torcedores · +3% Moral',
          cashDelta: 65000,
          fanbaseDelta: 1800,
          moraleDelta: 3,
        },
      ],
    });
  }

  const citySpec = getCityById(team.hqCityId);
  templates.push({
    title: `Watch Party Oficial em ${citySpec.name}`,
    category: 'Mídia',
    description: `A prefeitura e bares parceiros de ${citySpec.name} propuseram montar um telão oficial para o próximo grande campeonato do clube.`,
    choices: [
      {
        id: 'city_festival',
        label: `Patrocinar fanfest completa em ${citySpec.name} (-$60.000)`,
        effectPreview: '-$60.000 · +3.800 torcedores · +5% Moral · aquece Hype da cidade',
        cashDelta: -60000,
        fanbaseDelta: 3800,
        moraleDelta: 5,
      },
      {
        id: 'city_partner_split',
        label: 'Dividir bilheteria com parceiros locais (sem custo)',
        effectPreview: '+$85.000 bilheteria · +1.200 torcedores',
        cashDelta: 85000,
        fanbaseDelta: 1200,
      },
    ],
  });

  const chosen = pickOne(templates);
  return {
    ...chosen,
    id,
    createdAt: now,
    expiresAt,
  };
}

// ===================== CITIES, MULTI-SPONSORS, OFFICES & PARITY =====================

export const PAYROLL_LUXURY_THRESHOLD = 260000; // Weekly payroll USD threshold before Luxury Tax kicks in
export const MAX_INTERNATIONAL_OFFICES = 3;

export interface SponsorOfferTemplate {
  id: string;
  slot: SponsorSlot;
  name: string;
  sector: string;
  isBet?: boolean;
  signingBonus: number;
  weeklyPayout: number;
  gearDiscountPct?: number;
  trainingAimBonus?: number;
  merchBonusPct?: number;
  resaleBonusPct?: number;
  cityId?: string;
  objectiveLabel: string;
  objectiveType: 'matches_played' | 'wins' | 'top_vrs';
  targetValue: number;
  perkSummary: string;
  riskWarning?: string;
}

export const MULTI_SPONSOR_BASE_CATALOG: SponsorOfferTemplate[] = [
  // MAIN SLOT — BETS (High cash & signing bonus, tougher targets, image/dilemma trade-off)
  {
    id: 'sp_bet_apex',
    slot: 'main',
    name: 'ApexBet Global',
    sector: 'Casa de Apostas (Bet)',
    isBet: true,
    signingBonus: 420000,
    weeklyPayout: 210000,
    objectiveLabel: 'Vencer 6 partidas oficiais na temporada',
    objectiveType: 'wins',
    targetValue: 6,
    perkSummary: 'Maior aporte imediato e bônus agressivo por vitórias',
    riskWarning: 'Cláusula de queda de divisão + pode gerar dilemas de imagem com a torcida',
  },
  {
    id: 'sp_bet_clutch',
    slot: 'main',
    name: 'ClutchGG Bet',
    sector: 'Casa de Apostas (Bet)',
    isBet: true,
    signingBonus: 290000,
    weeklyPayout: 145000,
    objectiveLabel: 'Disputar 8 partidas oficiais na temporada',
    objectiveType: 'matches_played',
    targetValue: 8,
    perkSummary: 'Ótima opção para clubes em ascensão financiarem elenco e escritórios',
    riskWarning: 'Leve cobrança de mídia e risco de rescisão em caso de rebaixamento',
  },
  // MAIN SLOT — MASTER BRANDS (Stable prestige, fanbase friendly)
  {
    id: 'sp_master_hyperion',
    slot: 'main',
    name: 'Hyperion Cloud',
    sector: 'Master · Tecnologia & Cloud',
    isBet: false,
    signingBonus: 220000,
    weeklyPayout: 135000,
    objectiveLabel: 'Alcançar Top 25 no Ranking Mundial VRS',
    objectiveType: 'top_vrs',
    targetValue: 25,
    perkSummary: 'Marca premium estável · fortalece imagem e torcida sem risco ético',
  },
  {
    id: 'sp_master_nordicpay',
    slot: 'main',
    name: 'NordicPay Fintech',
    sector: 'Master · Fintech & Banco Digital',
    isBet: false,
    signingBonus: 175000,
    weeklyPayout: 110000,
    objectiveLabel: 'Vencer 4 partidas oficiais na temporada',
    objectiveType: 'wins',
    targetValue: 4,
    perkSummary: 'Receita previsível e meta acessível para qualquer divisão',
  },
  {
    id: 'sp_master_pulse',
    slot: 'main',
    name: 'Pulse Zero Energy',
    sector: 'Master · Bebidas & Energia',
    isBet: false,
    signingBonus: 145000,
    weeklyPayout: 95000,
    objectiveLabel: 'Disputar 6 partidas oficiais na temporada',
    objectiveType: 'matches_played',
    targetValue: 6,
    perkSummary: 'Contrato seguro para clubes iniciantes construírem caixa',
  },

  // PERIPHERALS SLOT (Gear store discount + training aim boost)
  {
    id: 'sp_periph_vektor',
    slot: 'peripherals',
    name: 'Vektor Pro Gear',
    sector: 'Periféricos & Mouses Pro',
    signingBonus: 130000,
    weeklyPayout: 75000,
    gearDiscountPct: 20,
    trainingAimBonus: 1,
    objectiveLabel: 'Vencer 5 partidas oficiais',
    objectiveType: 'wins',
    targetValue: 5,
    perkSummary: '20% de desconto na Loja de Periféricos + bônus em treino de mira',
  },
  {
    id: 'sp_periph_aegis',
    slot: 'peripherals',
    name: 'Aegis Monitors 540Hz',
    sector: 'Monitores & Hardware',
    signingBonus: 95000,
    weeklyPayout: 60000,
    gearDiscountPct: 14,
    trainingAimBonus: 1,
    objectiveLabel: 'Disputar 5 partidas oficiais',
    objectiveType: 'matches_played',
    targetValue: 5,
    perkSummary: '14% de desconto em periféricos/caixas + suporte de treino',
  },

  // AGENCY SLOT (Merch multiplier + resale value boost on sold players!)
  {
    id: 'sp_agency_atlas',
    slot: 'agency',
    name: 'Atlas Talent Syndicate',
    sector: 'Agência Internacional de Talentos',
    signingBonus: 150000,
    weeklyPayout: 85000,
    merchBonusPct: 22,
    resaleBonusPct: 14,
    objectiveLabel: 'Vencer 4 partidas oficiais',
    objectiveType: 'wins',
    targetValue: 4,
    perkSummary: '+22% lucro em Merchandising/Camisas + +14% valor na venda de atletas',
  },
  {
    id: 'sp_agency_latam',
    slot: 'agency',
    name: 'Vanguard Image & Media',
    sector: 'Agência Comercial & Imagem',
    signingBonus: 105000,
    weeklyPayout: 65000,
    merchBonusPct: 16,
    resaleBonusPct: 10,
    objectiveLabel: 'Disputar 5 partidas oficiais',
    objectiveType: 'matches_played',
    targetValue: 5,
    perkSummary: '+16% lucro em camisas + +10% valor de revenda de joias da base',
  },
];

export interface NamingRightsOffer {
  id: string;
  sponsorName: string;
  arenaSuffix: string;
  baseLumpSum: number;
  baseSeasonalPayout: number;
  seasons: number;
}

export const NAMING_RIGHTS_CATALOG: NamingRightsOffer[] = [
  {
    id: 'nr_hyperion',
    sponsorName: 'Hyperion',
    arenaSuffix: 'Hyperion Arena',
    baseLumpSum: 420000,
    baseSeasonalPayout: 95000,
    seasons: 3,
  },
  {
    id: 'nr_obsidian',
    sponsorName: 'Obsidian Bank',
    arenaSuffix: 'Obsidian House',
    baseLumpSum: 580000,
    baseSeasonalPayout: 120000,
    seasons: 4,
  },
  {
    id: 'nr_voltbet',
    sponsorName: 'VoltBet',
    arenaSuffix: 'VoltBet Gaming Center',
    baseLumpSum: 740000,
    baseSeasonalPayout: 145000,
    seasons: 3,
  },
];

const PRESIDENT_FIRST = [
  'Eduardo',
  'Ricardo',
  'Henrique',
  'Soren',
  'Viktor',
  'Marcus',
  'Kenji',
  'Daniel',
  'André',
  'Tomasz',
  'Mikhail',
  'Lucas',
];
const PRESIDENT_LAST = [
  'Menezes',
  'Albuquerque',
  'Lindqvist',
  'Kowalski',
  'Vance',
  'Takahashi',
  'Ferraz',
  'Holm',
  'Novak',
  'Sato',
  'Costa',
  'Brandt',
];

export function createPresidentProfile(
  division: number,
  isHuman: boolean,
  managerName?: string
): PresidentProfile {
  const baseWealth =
    division === 1
      ? 5_200_000
      : division === 2
      ? 3_200_000
      : division === 3
      ? 2_200_000
      : division === 4
      ? 1_650_000
      : 1_350_000;
  const variance = Math.round(baseWealth * (0.85 + Math.random() * 0.45));
  const personalWealth = isHuman ? Math.max(1_800_000, variance) : variance;
  const seasonalCap = Math.round(personalWealth * 0.45);
  return {
    name:
      isHuman && managerName
        ? `Pres. ${managerName}`
        : `${pickOne(PRESIDENT_FIRST)} ${pickOne(PRESIDENT_LAST)}`,
    personalWealth,
    injectedThisSeason: 0,
    seasonalCap,
    pressure: 18,
  };
}

export function createInitialCityStates(now: number): Record<string, CityEconomyState> {
  const map: Record<string, CityEconomyState> = {};
  for (const c of GLOBAL_CITIES) {
    map[c.id] = {
      cityId: c.id,
      economyIndex: c.baseEconomy,
      hypeIndex: c.baseHype,
      titlesWonHere: 0,
      lastUpdatedAt: now,
    };
  }
  return map;
}

/**
 * Blue-Ocean competition bonus:
 * Cities with only 1-2 clubs let a smart club monopolize local sponsors (+35% / +20%).
 * Overcrowded metropolises (6+ clubs) dilute local sponsorships (-12%).
 */
export function computeCityCompetitionFactor(clubsInCity: number): {
  multiplier: number;
  label: 'Oceano Azul' | 'Mercado Equilibrado' | 'Dérbi Local' | 'Mercado Saturado';
} {
  if (clubsInCity <= 1) return { multiplier: 1.35, label: 'Oceano Azul' };
  if (clubsInCity === 2) return { multiplier: 1.2, label: 'Dérbi Local' };
  if (clubsInCity <= 4) return { multiplier: 1.0, label: 'Mercado Equilibrado' };
  if (clubsInCity === 5) return { multiplier: 0.94, label: 'Mercado Equilibrado' };
  return { multiplier: 0.88, label: 'Mercado Saturado' };
}

export function getOfficeOpeningCost(citySpec: CitySpec, currentOfficeCount: number): number {
  const stepMult = 1 + currentOfficeCount * 0.45;
  const base = Math.round((420000 + citySpec.baseEconomy * 5500) * citySpec.costIndex * stepMult);
  return Math.round(base / 5000) * 5000;
}

export function getOfficeWeeklyUpkeep(citySpec: CitySpec): number {
  return Math.round((14000 + citySpec.baseEconomy * 240) * citySpec.costIndex);
}

export function getRelocationCost(targetCity: CitySpec): number {
  const base = Math.round((320000 + targetCity.baseEconomy * 4200) * targetCity.costIndex);
  return Math.round(base / 5000) * 5000;
}

export function getCityHqWeeklyUpkeep(citySpec: CitySpec, division: number): number {
  const divBase = division === 1 ? 38000 : division === 2 ? 26000 : division === 3 ? 17000 : division === 4 ? 11000 : 7500;
  return Math.round(divBase * citySpec.costIndex);
}

export function buildDynamicSponsorOffersForTeam(
  team: Team,
  cityState: CityEconomyState,
  clubsInCity: number
): SponsorOfferTemplate[] {
  const citySpec = getCityById(team.hqCityId);
  const divMult =
    team.division === 1 ? 1.45 : team.division === 2 ? 1.15 : team.division === 3 ? 0.92 : team.division === 4 ? 0.78 : 0.68;
  const econFactor = 0.65 + (cityState.economyIndex / 100) * 0.55;
  const hypeFactor = 0.72 + (cityState.hypeIndex / 100) * 0.48;
  const fanBonus = 1 + Math.min(0.45, Math.log10(Math.max(1000, team.fanbase ?? 3000) / 1000) * 0.18);
  const comp = computeCityCompetitionFactor(clubsInCity);
  // Anti-snowball boost: Bets & growth agencies specifically court ambitious Div 3-5 underdog projects!
  const underdogBonus = team.division >= 3 ? 1.18 : 1.0;

  const offers: SponsorOfferTemplate[] = MULTI_SPONSOR_BASE_CATALOG.map((tpl) => {
    const slotScale =
      tpl.slot === 'main'
        ? divMult * (tpl.isBet ? underdogBonus : 1) * (0.85 + econFactor * 0.25) * fanBonus
        : tpl.slot === 'agency'
        ? divMult * underdogBonus * fanBonus
        : divMult * (0.9 + econFactor * 0.15);
    return {
      ...tpl,
      signingBonus: Math.round((tpl.signingBonus * slotScale) / 1000) * 1000,
      weeklyPayout: Math.round((tpl.weeklyPayout * slotScale) / 1000) * 1000,
    };
  });

  // Dynamic Local City Sponsor (100% driven by City Economy + Hype + Blue-Ocean competition!)
  const localScale = econFactor * hypeFactor * comp.multiplier * (0.85 + (6 - team.division) * 0.12);
  offers.push({
    id: `sp_local_${citySpec.id}_commerce`,
    slot: 'local',
    name: `${citySpec.name} Arena & Telecom`,
    sector: `Patrocinador Local · ${citySpec.name} (${comp.label})`,
    signingBonus: Math.round((130000 * localScale) / 1000) * 1000,
    weeklyPayout: Math.round((88000 * localScale) / 1000) * 1000,
    cityId: citySpec.id,
    objectiveLabel: 'Disputar 5 partidas oficiais representando a cidade',
    objectiveType: 'matches_played',
    targetValue: 5,
    perkSummary: `Valor varia com Economia (${cityState.economyIndex}) & Hype (${cityState.hypeIndex}) de ${citySpec.name} · ${comp.label} (${Math.round(comp.multiplier * 100)}%)`,
  });

  offers.push({
    id: `sp_local_${citySpec.id}_cityfund`,
    slot: 'local',
    name: `Consórcio Comercial ${citySpec.name}`,
    sector: `Fomento Municipal · ${citySpec.name}`,
    signingBonus: Math.round((165000 * localScale) / 1000) * 1000,
    weeklyPayout: Math.round((72000 * localScale) / 1000) * 1000,
    cityId: citySpec.id,
    objectiveLabel: 'Vencer 4 partidas oficiais na temporada',
    objectiveType: 'wins',
    targetValue: 4,
    perkSummary: `Luva inicial maior para expandir sede ou escritório · bônus local de ${citySpec.name}`,
  });

  return offers;
}

export function computeTeamActiveSponsorEffects(team: Team): {
  gearDiscountPct: number;
  trainingAimBonus: number;
  merchBonusPct: number;
  resaleBonusPct: number;
  hasBetSponsor: boolean;
  activeList: TeamSponsor[];
} {
  const map = team.sponsors ?? {};
  const list: TeamSponsor[] = [];
  (['main', 'peripherals', 'agency', 'local'] as SponsorSlot[]).forEach((slot) => {
    const sp = map[slot];
    if (sp) list.push(sp);
  });
  if (list.length === 0 && team.activeSponsor) {
    list.push(team.activeSponsor);
  }
  let gearDiscountPct = 0;
  let trainingAimBonus = 0;
  let merchBonusPct = 0;
  let resaleBonusPct = 0;
  let hasBetSponsor = false;
  for (const sp of list) {
    if (sp.gearDiscountPct) gearDiscountPct = Math.max(gearDiscountPct, sp.gearDiscountPct);
    if (sp.trainingAimBonus) trainingAimBonus = Math.max(trainingAimBonus, sp.trainingAimBonus);
    if (sp.merchBonusPct) merchBonusPct += sp.merchBonusPct;
    if (sp.resaleBonusPct) resaleBonusPct += sp.resaleBonusPct;
    if (sp.isBet) hasBetSponsor = true;
  }
  return {
    gearDiscountPct,
    trainingAimBonus,
    merchBonusPct,
    resaleBonusPct,
    hasBetSponsor,
    activeList: list,
  };
}

export function computeTeamFinancialSnapshot(
  team: Team,
  roster: Player[],
  citiesMap: Record<string, CityEconomyState>,
  allTeams: Team[]
) {
  const weeklyPayroll = roster.reduce((s, p) => s + (p.salary || 0), 0);
  const excessPayroll = Math.max(0, weeklyPayroll - PAYROLL_LUXURY_THRESHOLD);
  // Progressive luxury tax: 35% of payroll above $260k/wk + extra 15% if > $450k/wk
  const luxuryTax =
    excessPayroll > 0
      ? Math.round(excessPayroll * 0.35 + Math.max(0, weeklyPayroll - 450000) * 0.15)
      : 0;

  const hqSpec = getCityById(team.hqCityId);
  const hqState = citiesMap[hqSpec.id] ?? {
    cityId: hqSpec.id,
    economyIndex: hqSpec.baseEconomy,
    hypeIndex: hqSpec.baseHype,
    titlesWonHere: 0,
    lastUpdatedAt: Date.now(),
  };
  const hqUpkeep = getCityHqWeeklyUpkeep(hqSpec, team.division);
  const offices = team.offices ?? [];
  const officesUpkeep = offices.reduce((s, o) => s + (o.weeklyUpkeep || getOfficeWeeklyUpkeep(getCityById(o.cityId))), 0);

  const equityPctTotal = (team.equityInvestors ?? []).reduce((s, inv) => s + inv.equityPct, 0);
  const totalLoanDebt = (team.loans ?? []).reduce((s, l) => s + l.remainingBalance, 0);
  const clubsInHqCity = allTeams.filter((t) => (t.hqCityId || 'sao_paulo') === hqSpec.id).length;
  const comp = computeCityCompetitionFactor(clubsInHqCity);

  // International offices in other macro-regions reduce travel fatigue in big events (8% each, max 24%)
  const intlOfficesCount = offices.filter((o) => getCityById(o.cityId).macroRegion !== hqSpec.macroRegion).length;
  const travelFatigueReductionPct = Math.min(24, intlOfficesCount * 8 + Math.min(1, offices.length) * 4);

  const sponsorEffects = computeTeamActiveSponsorEffects(team);
  const cityMerchMult = (0.78 + (hqState.economyIndex / 100) * 0.42) * (1 + offices.length * 0.12) * (1 + sponsorEffects.merchBonusPct / 100);

  return {
    weeklyPayroll,
    luxuryTax,
    hqSpec,
    hqState,
    hqUpkeep,
    officesUpkeep,
    equityPctTotal,
    totalLoanDebt,
    clubsInHqCity,
    cityCompetition: comp,
    travelFatigueReductionPct,
    cityMerchMult,
    sponsorEffects,
  };
}

export function buildNamingRightsOffersForTeam(team: Team, cityState: CityEconomyState): (NamingRightsOffer & { lumpSum: number; seasonalPayout: number; arenaLabel: string })[] {
  const citySpec = getCityById(team.hqCityId);
  const scale = (0.65 + (cityState.economyIndex / 100) * 0.5) * (0.75 + (cityState.hypeIndex / 100) * 0.45) * (team.division === 1 ? 1.4 : team.division === 2 ? 1.1 : team.division === 3 ? 0.9 : 0.78);
  return NAMING_RIGHTS_CATALOG.map((nr) => ({
    ...nr,
    lumpSum: Math.round((nr.baseLumpSum * scale) / 5000) * 5000,
    seasonalPayout: Math.round((nr.baseSeasonalPayout * scale) / 1000) * 1000,
    arenaLabel: `${nr.arenaSuffix} ${citySpec.name}`,
  }));
}

