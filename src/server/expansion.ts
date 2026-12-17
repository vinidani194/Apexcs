import crypto from 'crypto';
import {
  JerseyPattern,
  ManagerDilemma,
  Player,
  PlayerPerkId,
  PlayerPersonality,
  PlayerRole,
  Team,
  TeamJersey,
} from '../types/game.ts';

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

  const chosen = pickOne(templates);
  return {
    ...chosen,
    id,
    createdAt: now,
    expiresAt,
  };
}
