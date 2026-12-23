export type CSMap =
  | 'Mirage'
  | 'Inferno'
  | 'Nuke'
  | 'Ancient'
  | 'Anubis'
  | 'Dust2'
  | 'Vertigo';

export const OFFICIAL_MAPS: CSMap[] = [
  'Mirage',
  'Inferno',
  'Nuke',
  'Ancient',
  'Anubis',
  'Dust2',
  'Vertigo',
];

export type PlayerRole = 'IGL' | 'AWPer' | 'Entry' | 'Rifler' | 'Lurker';

export const MAX_ROSTER_SIZE = 10;

export type BuyType =
  | 'Pistol'
  | 'Eco'
  | 'Forçado'
  | 'Meia-Compra'
  | 'Armado Completo';

export type TacticalStyle =
  | 'Equilibrado'
  | 'Execute Rápido'
  | 'Default Controlado'
  | 'Retake Coordenado'
  | 'Double AWP';

export type PreMatchStance =
  | 'Padrão'
  | 'Anti-Eco Agressivo'
  | 'Stack no Bombsite'
  | 'Lurker Tático'
  | 'Controle de Meio'
  | 'Ritmo Lento & Late Execute';

export type CTFocus =
  | 'Equilibrado'
  | 'Retake Rápido'
  | 'Crossfire Fechado'
  | 'Agressão Avançada';

export type TRFocus =
  | 'Default & Pickoff'
  | 'Split Bomb'
  | 'Rush Coordenado'
  | 'Fake & Rotação';

export type TrainingFocus =
  | 'Mira & Reflexo'
  | 'Utilitários & Execuções'
  | 'Noção & Demo Review'
  | 'Recuperação & Descanso';

export interface PlayerAttributes {
  aim: number;
  reflex: number;
  gameSense: number;
  utility: number;
  clutch: number;
}

export type GearSlot = 'mouse' | 'keyboard' | 'headset' | 'monitor';

export type GearRarity = 'Base' | 'Normal' | 'Incomum' | 'Raro' | 'Épico' | 'Lendário';

export type GearTier = 0 | 1 | 2 | 3 | 4 | 5;

export interface PeripheralSpec {
  id: string;
  slot: GearSlot;
  tier: GearTier;
  rarity: GearRarity;
  name: string;
  price: number;
  bonuses: Partial<PlayerAttributes>;
  bonusSummary: string;
  crateOnly?: boolean;
}

export interface PlayerGear {
  mouseId: string;
  keyboardId: string;
  headsetId: string;
  monitorId: string;
}

export interface GearInventoryItem {
  uid: string;
  specId: string;
  acquiredAt: number;
  sourceCrateLevel?: 1 | 2 | 3 | 4 | 5;
}

export interface GearCrateSpec {
  id: 'crate_normal' | 'crate_uncommon' | 'crate_rare' | 'crate_epic' | 'crate_legendary';
  level: 1 | 2 | 3 | 4 | 5;
  rarity: Exclude<GearRarity, 'Base'>;
  name: string;
  description: string;
  price: number;
  odds: Record<1 | 2 | 3 | 4 | 5, number>; // percentage 0..100 summing to 100
}

export const GEAR_RARITY_LABELS: Record<GearTier, GearRarity> = {
  0: 'Base',
  1: 'Normal',
  2: 'Incomum',
  3: 'Raro',
  4: 'Épico',
  5: 'Lendário',
};

export const PERIPHERAL_CATALOG: PeripheralSpec[] = [
  // Mouse
  { id: 'mouse_t1', slot: 'mouse', tier: 0, rarity: 'Base', name: 'Mouse Óptico Padrão', price: 0, bonuses: {}, bonusSummary: 'Equipamento base' },
  { id: 'mouse_n1', slot: 'mouse', tier: 1, rarity: 'Normal', name: 'Mouse Precision 1K', price: 20000, bonuses: { aim: 1, reflex: 1 }, bonusSummary: '+1 Mira · +1 Reflexo', crateOnly: true },
  { id: 'mouse_t2', slot: 'mouse', tier: 2, rarity: 'Incomum', name: 'Pro Wireless 4K', price: 68000, bonuses: { aim: 2, reflex: 1 }, bonusSummary: '+2 Mira · +1 Reflexo' },
  { id: 'mouse_t3', slot: 'mouse', tier: 3, rarity: 'Raro', name: 'Apex Carbon Superlight 8K', price: 210000, bonuses: { aim: 4, reflex: 3 }, bonusSummary: '+4 Mira · +3 Reflexo' },
  { id: 'mouse_t4', slot: 'mouse', tier: 4, rarity: 'Épico', name: 'Magnesium Pro Major 8K', price: 510000, bonuses: { aim: 6, reflex: 4, clutch: 2 }, bonusSummary: '+6 Mira · +4 Reflexo · +2 Clutch', crateOnly: true },
  { id: 'mouse_t5', slot: 'mouse', tier: 5, rarity: 'Lendário', name: 'Valkyrie Titanium 16K Signature', price: 1250000, bonuses: { aim: 8, reflex: 6, clutch: 4 }, bonusSummary: '+8 Mira · +6 Reflexo · +4 Clutch', crateOnly: true },
  // Keyboard
  { id: 'kb_t1', slot: 'keyboard', tier: 0, rarity: 'Base', name: 'Teclado Mecânico Base', price: 0, bonuses: {}, bonusSummary: 'Equipamento base' },
  { id: 'kb_n1', slot: 'keyboard', tier: 1, rarity: 'Normal', name: 'Teclado Switch Linear Pro', price: 19000, bonuses: { reflex: 1, utility: 1 }, bonusSummary: '+1 Reflexo · +1 Util.', crateOnly: true },
  { id: 'kb_t2', slot: 'keyboard', tier: 2, rarity: 'Incomum', name: 'Optical Rapid Trigger', price: 64000, bonuses: { reflex: 2, utility: 1 }, bonusSummary: '+2 Reflexo · +1 Util.' },
  { id: 'kb_t3', slot: 'keyboard', tier: 3, rarity: 'Raro', name: 'Hall-Effect 0.1mm Pro', price: 198000, bonuses: { reflex: 4, aim: 2, utility: 2 }, bonusSummary: '+4 Reflexo · +2 Mira · +2 Util.' },
  { id: 'kb_t4', slot: 'keyboard', tier: 4, rarity: 'Épico', name: 'Magnetic Zero-Delay 0.05mm', price: 495000, bonuses: { reflex: 6, aim: 3, utility: 3 }, bonusSummary: '+6 Reflexo · +3 Mira · +3 Util.', crateOnly: true },
  { id: 'kb_t5', slot: 'keyboard', tier: 5, rarity: 'Lendário', name: 'Quantum Hall-Effect Legend', price: 1180000, bonuses: { reflex: 8, aim: 5, utility: 5 }, bonusSummary: '+8 Reflexo · +5 Mira · +5 Util.', crateOnly: true },
  // Headset
  { id: 'hs_t1', slot: 'headset', tier: 0, rarity: 'Base', name: 'Headset Estéreo Base', price: 0, bonuses: {}, bonusSummary: 'Equipamento base' },
  { id: 'hs_n1', slot: 'headset', tier: 1, rarity: 'Normal', name: 'Headset Studio Surround', price: 18000, bonuses: { gameSense: 1, clutch: 1 }, bonusSummary: '+1 Noção · +1 Clutch', crateOnly: true },
  { id: 'hs_t2', slot: 'headset', tier: 2, rarity: 'Incomum', name: 'Spatial LAN 7.1', price: 62000, bonuses: { gameSense: 2, clutch: 2 }, bonusSummary: '+2 Noção · +2 Clutch' },
  { id: 'hs_t3', slot: 'headset', tier: 3, rarity: 'Raro', name: 'Acoustic Arena Isolation', price: 190000, bonuses: { gameSense: 4, clutch: 4 }, bonusSummary: '+4 Noção · +4 Clutch' },
  { id: 'hs_t4', slot: 'headset', tier: 4, rarity: 'Épico', name: 'Planar Stage ANC Pro', price: 480000, bonuses: { gameSense: 6, clutch: 5, utility: 2 }, bonusSummary: '+6 Noção · +5 Clutch · +2 Util.', crateOnly: true },
  { id: 'hs_t5', slot: 'headset', tier: 5, rarity: 'Lendário', name: 'Sovereign LAN IEM Master', price: 1150000, bonuses: { gameSense: 8, clutch: 7, utility: 4 }, bonusSummary: '+8 Noção · +7 Clutch · +4 Util.', crateOnly: true },
  // Monitor
  { id: 'mon_t1', slot: 'monitor', tier: 0, rarity: 'Base', name: 'Monitor 144Hz Base', price: 0, bonuses: {}, bonusSummary: 'Equipamento base' },
  { id: 'mon_n1', slot: 'monitor', tier: 1, rarity: 'Normal', name: 'Monitor 180Hz Fast IPS', price: 22000, bonuses: { aim: 1, gameSense: 1 }, bonusSummary: '+1 Mira · +1 Noção', crateOnly: true },
  { id: 'mon_t2', slot: 'monitor', tier: 2, rarity: 'Incomum', name: '240Hz DyAc Competitivo', price: 78000, bonuses: { aim: 2, gameSense: 1 }, bonusSummary: '+2 Mira · +1 Noção' },
  { id: 'mon_t3', slot: 'monitor', tier: 3, rarity: 'Raro', name: '540Hz Major Esports TN', price: 240000, bonuses: { aim: 4, reflex: 3, gameSense: 2 }, bonusSummary: '+4 Mira · +3 Reflexo · +2 Noção' },
  { id: 'mon_t4', slot: 'monitor', tier: 4, rarity: 'Épico', name: '600Hz OLED Zero-Blur LAN', price: 560000, bonuses: { aim: 6, reflex: 5, gameSense: 3 }, bonusSummary: '+6 Mira · +5 Reflexo · +3 Noção', crateOnly: true },
  { id: 'mon_t5', slot: 'monitor', tier: 5, rarity: 'Lendário', name: '720Hz Apex Micro-OLED Legend', price: 1350000, bonuses: { aim: 8, reflex: 7, gameSense: 5 }, bonusSummary: '+8 Mira · +7 Reflexo · +5 Noção', crateOnly: true },
];

export const GEAR_CRATE_CATALOG: GearCrateSpec[] = [
  {
    id: 'crate_normal',
    level: 1,
    rarity: 'Normal',
    name: 'Caixa de Equipamento Normal',
    description: 'Caixa de entrada para equipar a line inicial com chance de drops Incomuns e Raros.',
    price: 35000,
    odds: { 1: 62, 2: 28, 3: 8, 4: 2, 5: 0 },
  },
  {
    id: 'crate_uncommon',
    level: 2,
    rarity: 'Incomum',
    name: 'Caixa de Equipamento Incomum',
    description: 'Focada em periféricos competitivos Pro com chance real de itens Raros, Épicos e até Lendário.',
    price: 90000,
    odds: { 1: 15, 2: 55, 3: 22, 4: 7, 5: 1 },
  },
  {
    id: 'crate_rare',
    level: 3,
    rarity: 'Raro',
    name: 'Caixa de Equipamento Raro',
    description: 'Hardware padrão LAN Elite com alta probabilidade de Raros e Épicos exclusivos de caixa.',
    price: 240000,
    odds: { 1: 0, 2: 20, 3: 52, 4: 22, 5: 6 },
  },
  {
    id: 'crate_epic',
    level: 4,
    rarity: 'Épico',
    name: 'Caixa de Equipamento Épico',
    description: 'Edição Major Stage: entrega garantida de Raro para cima com foco em peças Épicas e Lendárias.',
    price: 580000,
    odds: { 1: 0, 2: 0, 3: 22, 4: 56, 5: 22 },
  },
  {
    id: 'crate_legendary',
    level: 5,
    rarity: 'Lendário',
    name: 'Caixa de Equipamento Lendário',
    description: 'Cofre Hall of Fame: apenas periféricos Épicos e Lendários Signature de altíssimo impacto.',
    price: 1350000,
    odds: { 1: 0, 2: 0, 3: 0, 4: 35, 5: 65 },
  },
];

export interface PlayerInjury {
  type: string;
  severity: 'Leve' | 'Moderada';
  recoveryAt: number; // timestamp ms
}

export type PlayerPersonality =
  | 'Profissional'
  | 'Competitivo'
  | 'Frio'
  | 'Carismático'
  | 'Instável'
  | 'Veterano';

export type PlayerPerkId =
  | 'clutch_minister'
  | 'lan_monster'
  | 'pistol_king'
  | 'igl_mentor'
  | 'entry_fragger'
  | 'ice_veins'
  | 'fan_favorite'
  | 'tilt_prone'
  | 'prodigy'
  | 'eco_cobra';

export interface PlayerPerkSpec {
  id: PlayerPerkId;
  name: string;
  shortLabel: string;
  description: string;
  tone: 'gold' | 'emerald' | 'sky' | 'violet' | 'rose';
}

export const PLAYER_PERKS_CATALOG: Record<PlayerPerkId, PlayerPerkSpec> = {
  clutch_minister: {
    id: 'clutch_minister',
    name: 'Rei do Clutch',
    shortLabel: 'Clutch',
    description: '+6 Clutch efetivo em rounds decisivos, 1vX e Overtime.',
    tone: 'gold',
  },
  lan_monster: {
    id: 'lan_monster',
    name: 'Monstro de LAN',
    shortLabel: 'LAN',
    description: '+3.5 OVR efetivo em Masters, Copas Regionais, RMR e Major.',
    tone: 'violet',
  },
  pistol_king: {
    id: 'pistol_king',
    name: 'Rei do Pistol',
    shortLabel: 'Pistol',
    description: '+12% impacto nos rounds 1 e 13 (Pistol Rounds).',
    tone: 'sky',
  },
  igl_mentor: {
    id: 'igl_mentor',
    name: 'Líder Nato',
    shortLabel: 'Mentor',
    description: '+4% força tática da lineup e bônus de entrosamento.',
    tone: 'emerald',
  },
  entry_fragger: {
    id: 'entry_fragger',
    name: 'Abridor Explosivo',
    shortLabel: 'Entry',
    description: '+9% impacto em duelos de abertura (First Kills) no lado TR.',
    tone: 'gold',
  },
  ice_veins: {
    id: 'ice_veins',
    name: 'Sangue Frio',
    shortLabel: 'Frio',
    description: 'Imune à queda de performance por pressão de palco ou moral baixa.',
    tone: 'sky',
  },
  fan_favorite: {
    id: 'fan_favorite',
    name: 'Ídolo da Torcida',
    shortLabel: 'Ídolo',
    description: '+20% crescimento de torcida e receita de merchandising.',
    tone: 'violet',
  },
  tilt_prone: {
    id: 'tilt_prone',
    name: 'Pavio Curto',
    shortLabel: 'Volátil',
    description: 'Brilha com moral alta (+3 OVR acima de 85%), mas sofre se cair abaixo de 55%.',
    tone: 'rose',
  },
  prodigy: {
    id: 'prodigy',
    name: 'Prodígio',
    shortLabel: 'Prodígio',
    description: 'Evolução acelerada (+35%) em treinos e partidas oficiais.',
    tone: 'emerald',
  },
  eco_cobra: {
    id: 'eco_cobra',
    name: 'Terror de Eco',
    shortLabel: 'Eco',
    description: '+14% impacto em rounds Eco e Forçado (Deagle/MP9).',
    tone: 'gold',
  },
};

export interface Player {
  id: string;
  nickname: string;
  realName: string;
  nationality: string;
  age: number;
  role: PlayerRole;
  attributes: PlayerAttributes;
  overall: number;
  potential: number; // 1 to 5 stars
  salary: number; // weekly USD
  marketValue: number;
  morale: number; // 0 to 100
  fatigue: number; // 0 to 100
  injury: PlayerInjury | null;
  teamId: string | null; // null = Free Agent / Market
  isStarter: boolean;
  listedForTransfer: boolean;
  askingPrice: number;
  isAcademy: boolean;
  isWonderkid?: boolean;
  originTeamId?: string | null;
  sellOnTeamId?: string | null;
  sellOnPct?: number;
  benchMatchesStreak?: number;
  gear?: PlayerGear;
  personality?: PlayerPersonality;
  perks?: PlayerPerkId[];
  contractSeasonsLeft?: number; // 1..4 seasons remaining
  buyoutClause?: number; // USD buyout fee to sign directly from current club
  loanAvailable?: boolean; // Available on the Loan Market
  loanedFromTeamId?: string | null; // Parent club if currently loaned out
  loanFeePaid?: number; // Flat fee paid for the season loan
  loanWageSharePct?: number; // Percentage of weekly wage paid by borrower (e.g. 60)
  isStandIn?: boolean; // Temporary emergency stand-in
  standInExpiresAt?: number | null; // Timestamp when stand-in departs
  agent?: PlayerAgent;
  careerStats: {
    mapsPlayed: number;
    kills: number;
    deaths: number;
    assists: number;
    totalDamage: number;
    totalRounds: number;
    ratingSum: number;
    clutchesWon: number;
  };
  recentRatings: number[];
}

export type AgentProfileType = 'shark' | 'loyal' | 'spotlight' | 'developer';

export interface PlayerAgent {
  name: string;
  profile: AgentProfileType;
  commissionPct: number; // 4..18%
  reputation: number; // 1..5
}

export const AGENT_PROFILE_META: Record<
  AgentProfileType,
  { label: string; shortTag: string; summary: string }
> = {
  shark: {
    label: 'Tubarão de Mercado',
    shortTag: 'Tubarão',
    summary: 'Cobra comissão alta (12–18%), mas força transferência rápido para clubes mais ricos ou de divisão superior.',
  },
  loyal: {
    label: 'Fiel ao Projeto',
    shortTag: 'Fiel',
    summary: 'Comissão baixa (4–6%), dificulta sondagens quando o atleta está feliz e exige propostas próximas à multa.',
  },
  spotlight: {
    label: 'Caça-Holofote',
    shortTag: 'Holofote',
    summary: 'Facilita negócios para clubes da Div 1–2, Top VRS ou com grande torcida/embaixadores.',
  },
  developer: {
    label: 'Formador de Carreira',
    shortTag: 'Formador',
    summary: 'Prioriza clubes com Bio-Lab/Base evoluídos e boa rotação de elenco para desenvolver o jogador.',
  },
};

export type TransferOfferStatus = 'pending' | 'countered' | 'accepted' | 'rejected' | 'expired';

export interface TransferOffer {
  id: string;
  playerId: string;
  playerNickname: string;
  playerRole: PlayerRole;
  playerOverall: number;
  fromTeamId: string;
  fromTeamTag: string;
  fromTeamName: string;
  toTeamId: string;
  toTeamTag: string;
  toTeamName: string;
  offeredFee: number;
  buyoutClause: number;
  agentCommission: number;
  agentProfile: AgentProfileType;
  agentName: string;
  agentVerdict: 'Facilitando' | 'Neutro' | 'Dificultando';
  agentNote: string;
  counterFee?: number;
  isBiddingWar?: boolean;
  status: TransferOfferStatus;
  createdAt: number;
  expiresAt: number;
}

export interface PlayerInquiryReport {
  playerId: string;
  playerNickname: string;
  playerRole: PlayerRole;
  playerOverall: number;
  ownerTeamId: string;
  ownerTeamTag: string;
  ownerTeamName: string;
  agent: PlayerAgent;
  interestLevel: 'Alto' | 'Moderado' | 'Baixo' | 'Recusado';
  interestScore: number; // 0..100
  agentVerdict: 'Facilitando' | 'Neutro' | 'Dificultando';
  agentQuote: string;
  estimatedClubAsk: number;
  buyoutClause: number;
  agentCommissionPct: number;
  suggestedSalary: number;
  hasBiddingWar: boolean;
}

export interface TeamTactics {
  style: TacticalStyle;
  aggression: number; // 1 to 100
  mapFocus: CSMap;
  trainingFocus: TrainingFocus;
  lastTrainedAt: number;
  preMatchStance?: PreMatchStance;
  ctFocus?: CTFocus;
  trFocus?: TRFocus;
  vetoBanPriority?: CSMap;
  vetoPickPriority?: CSMap;
}

export type HQBuildingKey = 'bootcamp' | 'warRoom' | 'bioLab' | 'academyHub' | 'mediaHouse';

export interface HQBuildingSpec {
  key: HQBuildingKey;
  name: string;
  subtitle: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  effectPerLevel: string;
}

export const HQ_BUILDINGS_CATALOG: HQBuildingSpec[] = [
  {
    key: 'bootcamp',
    name: 'Centro de Treinamento',
    subtitle: 'Cabines LAN e servidor de treino dedicado',
    maxLevel: 5,
    baseCost: 95000,
    costMultiplier: 2.35,
    effectPerLevel: '+1 ponto extra em treinos e -15% custo de Bootcamp',
  },
  {
    key: 'warRoom',
    name: 'Sala de Análise & Tática',
    subtitle: 'Estação de demo review e anti-strat ao vivo',
    maxLevel: 5,
    baseCost: 110000,
    costMultiplier: 2.35,
    effectPerLevel: '+1.5% bônus tático por nível e +Maestria de Mapa após jogos',
  },
  {
    key: 'bioLab',
    name: 'Bio-Lab & Psicologia',
    subtitle: 'Fisioterapia, ergonomia e foco mental',
    maxLevel: 5,
    baseCost: 85000,
    costMultiplier: 2.3,
    effectPerLevel: '-15% fadiga acumulada por partida e cura acelerada de lesões',
  },
  {
    key: 'academyHub',
    name: 'Campus da Base',
    subtitle: 'Alojamento e estrutura para jovens talentos',
    maxLevel: 5,
    baseCost: 90000,
    costMultiplier: 2.3,
    effectPerLevel: '+2 OVR base nos prospectos da base e -10% custo de olheiros',
  },
  {
    key: 'mediaHouse',
    name: 'Complexo Comercial & Estúdio',
    subtitle: 'Arena de mídia, conteúdo e receita de marca',
    maxLevel: 5,
    baseCost: 120000,
    costMultiplier: 2.4,
    effectPerLevel: '+$3.500 receita passiva por partida e +10% bônus de patrocínio',
  },
];

export const STAFF_LEVEL_COSTS = [120000, 480000, 1450000] as const;

export const TRAINING_BASE_COSTS = {
  standard: 8000,
  bootcamp: 45000,
} as const;

export const ACADEMY_SCOUT_BASE_COSTS = {
  standard: 65000,
  elite: 240000,
} as const;

export type TeamHQ = Record<HQBuildingKey, number>;

export type ClubStoreItemId =
  | 'chemistry_retreat'
  | 'full_recovery'
  | 'map_boot_pack'
  | 'attribute_camp';

export interface ClubStoreItem {
  id: ClubStoreItemId;
  name: string;
  category: string;
  description: string;
  effectSummary: string;
  price: number;
}

export const CLUB_STORE_CATALOG: ClubStoreItem[] = [
  {
    id: 'chemistry_retreat',
    name: 'Imersão de Entrosamento',
    category: 'Química & Sinergia',
    description: 'Retiro tático e sessões de comunicação fora do servidor para alinhar chamadas da line.',
    effectSummary: '+8% Entrosamento do clube · +6% Moral em todo o elenco',
    price: 180000,
  },
  {
    id: 'full_recovery',
    name: 'Clínica Médica & Fisioterapia VIP',
    category: 'Saúde & Recuperação',
    description: 'Recuperação física imediata com tratamento especializado para fadiga acumulada e lesões.',
    effectSummary: '-45% Fadiga em todos os atletas · Cura todas as lesões · +8% Moral',
    price: 95000,
  },
  {
    id: 'map_boot_pack',
    name: 'Pacote de Demo Review & Anti-Strat',
    category: 'Map Pool',
    description: 'Pacote completo de utilitários, pixels e protocolos táticos para os mapas prioritários.',
    effectSummary: '+4 Maestria no Mapa de Treino · +3 Maestria no Pick #1 (máx. 99)',
    price: 320000,
  },
  {
    id: 'attribute_camp',
    name: 'Clínica Individual Intensiva',
    category: 'Performance',
    description: 'Treinamento particular com coach de mira e leitura sem gerar fadiga ou cooldown de treino.',
    effectSummary: '+1 Mira, +1 Noção de Jogo e +1 Utilitários em todos os 5 titulares',
    price: 1450000,
  },
];

export const FUNDS_TRANSFER_URL = 'https://wa.me/5511966274965?s=t';

export interface FundsPackageOption {
  id: string;
  label: string;
  amountUsd: number;
  priceBrl: string;
  highlight: string;
}

export const CLUB_FUNDS_PACKAGES: FundsPackageOption[] = [
  { id: 'funds_5m', label: '$5.000.000 (5M)', amountUsd: 5_000_000, priceBrl: 'R$ 10,00', highlight: 'Impulso Inicial' },
  { id: 'funds_10m', label: '$10.000.000 (10M)', amountUsd: 10_000_000, priceBrl: 'R$ 15,00', highlight: 'Mais Procurado' },
  { id: 'funds_20m', label: '$20.000.000 (20M)', amountUsd: 20_000_000, priceBrl: 'R$ 25,00', highlight: 'Elenco Tier-1' },
];

export interface TeamStaff {
  coachLevel: number; // 0..3
  analystLevel: number; // 0..3
  psychologistLevel: number; // 0..3
}

export type SponsorSlot = 'main' | 'peripherals' | 'agency' | 'local';

export type ExpansionFundingSource = 'cash' | 'president' | 'investor' | 'loan';

export interface CityEconomyState {
  cityId: string;
  economyIndex: number; // 45..100 dynamic city economic power
  hypeIndex: number; // 30..100 dynamic esports passion & attendance
  titlesWonHere: number;
  lastUpdatedAt: number;
}

export interface TeamOffice {
  cityId: string;
  countryCode: string;
  openedAt: number;
  level: number; // 1..2
  fundedBy: ExpansionFundingSource;
  weeklyUpkeep: number;
}

export interface PresidentProfile {
  name: string;
  personalWealth: number;
  injectedThisSeason: number;
  seasonalCap: number;
  pressure: number; // 0..100 expectations from president's pocket injections
}

export interface ClubEquityInvestor {
  id: string;
  investorName: string;
  equityPct: number; // 10..25
  amountRaised: number;
  buybackCost: number;
  signedAt: number;
}

export interface ClubLoan {
  id: string;
  bankName: string;
  principal: number;
  remainingBalance: number;
  installmentPerSeason: number;
  interestRatePct: number;
  takenAt: number;
}

export interface NamingRightsDeal {
  id: string;
  sponsorName: string;
  arenaLabel: string;
  lumpSum: number;
  seasonalPayout: number;
  seasonsLeft: number;
  signedAt: number;
}

export interface TeamSponsor {
  id: string;
  slot?: SponsorSlot; // 'main' | 'peripherals' | 'agency' | 'local'
  name: string;
  sector: string;
  isBet?: boolean; // Bets pay higher cash/bonuses but carry stricter goals & image/dilemma trade-offs
  signingBonus: number;
  weeklyPayout: number;
  gearDiscountPct?: number; // Peripherals sponsor discount on gear/crates
  trainingAimBonus?: number; // Peripherals sponsor training bonus
  merchBonusPct?: number; // Agency sponsor merch multiplier
  resaleBonusPct?: number; // Agency sponsor resale value boost
  cityId?: string; // Local sponsor tied to HQ city
  objectiveLabel: string;
  objectiveType: 'matches_played' | 'wins' | 'top_vrs';
  targetValue: number;
  currentValue: number;
  completed: boolean;
  signedAt: number;
}

export interface TeamTournamentRecord {
  tournamentId: string;
  tournamentName: string;
  tier: TournamentTier;
  seasonNumber: number;
  placement: number; // 1 = champion, 2 = runner-up, etc.
  placementLabel: string; // e.g. '1º (Campeão)', '2º (Vice)', '3º–4º', '5º–8º'
  totalTeams: number;
  isTitle: boolean;
  prizeWon: number;
  finishedAt: number;
}

export type JerseyPattern = 'classic' | 'stripes' | 'chevron' | 'diagonal' | 'split' | 'gradient';

export interface TeamJersey {
  pattern: JerseyPattern;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  collarColor: string;
  sponsorText?: string;
}

export interface MajorStickerCapsule {
  id: string;
  seasonNumber: number;
  tournamentId: string;
  tournamentName: string;
  tier: 'Contenders' | 'Challengers' | 'Legends' | 'Champions';
  royaltyEarned: number;
  awardedAt: number;
}

export interface InvestorBacking {
  investorName: string;
  sector: string;
  amountInvested: number;
  investedAt: number;
  seasonNumber: number;
}

export interface ManagerDilemmaChoice {
  id: string;
  label: string;
  effectPreview: string;
  cashDelta?: number;
  fanbaseDelta?: number;
  moraleDelta?: number;
  fatigueDelta?: number;
  chemistryDelta?: number;
  mapMasteryDelta?: number;
  vrsDelta?: number;
}

export interface ManagerDilemma {
  id: string;
  title: string;
  category: 'Elenco' | 'Mídia' | 'Patrocínio' | 'Bootcamp' | 'Investidor';
  description: string;
  createdAt: number;
  expiresAt: number;
  choices: ManagerDilemmaChoice[];
}

export interface Team {
  id: string;
  name: string;
  tag: string;
  region: string;
  primaryColor: string;
  secondaryColor: string;
  emblemStyle: number; // 0..11
  isHuman: boolean;
  ownerUid: string | null;
  managerName: string;
  division: number; // 1..5
  divisionPoints: number;
  divisionPlayed: number;
  divisionWins: number;
  divisionLosses: number;
  divisionRegWins?: number;
  divisionOtWins?: number;
  divisionOtLosses?: number;
  divisionRoundsWon: number;
  divisionRoundsLost: number;
  vrsPoints: number;
  vrsRank: number;
  vrsDelta: number;
  vrsHistory: number[];
  cash: number;
  chemistry: number; // 0..100
  mapMastery: Record<CSMap, number>; // 50..100
  tactics: TeamTactics;
  academyPipeline: Player[];
  activeSponsor: TeamSponsor | null;
  sponsors?: Partial<Record<SponsorSlot, TeamSponsor>>;
  hqCityId?: string;
  offices?: TeamOffice[];
  president?: PresidentProfile;
  equityInvestors?: ClubEquityInvestor[];
  loans?: ClubLoan[];
  namingRights?: NamingRightsDeal | null;
  watchPartyRevenueTotal?: number;
  luxuryTaxPaidTotal?: number;
  solidarityReceivedTotal?: number;
  weeklyMatchesPlayed: number;
  weeklyWins: number;
  titlesWon: number;
  tournamentHistory?: TeamTournamentRecord[];
  gearInventory?: GearInventoryItem[];
  createdAt: number;
  hq?: TeamHQ;
  staff?: TeamStaff;
  rivalries?: Record<string, number>; // teamId -> intensity 0..100
  lastScrimAt?: number;
  promotedAt?: number;
  fanbase?: number; // Number of fans supporting the org
  jersey?: TeamJersey;
  merchRevenueTotal?: number;
  lastMerchPayout?: number;
  stickerCapsules?: MajorStickerCapsule[];
  activeDilemma?: ManagerDilemma | null;
  lastDilemmaAt?: number;
  coachName?: string;
  coachChangesCount?: number;
  recentForm?: ('W' | 'L')[];
  poorTournamentsStreak?: number;
  investorBacking?: InvestorBacking | null;
  lastSeenOnlineAt?: number;
  offlineAutopilot?: OfflineAutopilotSettings;
  activeAntiStrat?: TeamAntiStrat | null;
  lastTournamentReview?: TournamentPostStudy | null;
  duos?: BombsiteDuo[];
  ambassadors?: TeamAmbassador[];
}

export interface TournamentPostStudy {
  tournamentId: string;
  tournamentName: string;
  tier: TournamentTier;
  placement: number;
  totalTeams: number;
  wins: number;
  losses: number;
  grade: 'Crítico' | 'Abaixo' | 'Sólido' | 'Excelente';
  focusLesson: string;
  weakestRole: PlayerRole | null;
  mapToImprove: CSMap | null;
  tacticalEdgePct: number;
  studiedAt: number;
}

export interface OfflineAutopilotSettings {
  autoLineupAndTactics: boolean;
  autoTransfers: boolean;
  autoUpgradesAndSponsors: boolean;
  autoRotateWhenOnline?: boolean;
  lastRunAt?: number;
  lastSummary?: string | null;
}

export interface TeamAntiStrat {
  targetTeamId: string;
  targetTeamTag: string;
  targetTeamName: string;
  edgePct: number; // 3.5..6.5
  preparedAt: number;
  expiresAt: number;
}

export interface BombsiteDuo {
  playerAId: string;
  playerBId: string;
  matchesTogether: number;
  synergy: number; // 0..100
  lastPlayedAt: number;
}

export interface ClubAmbassadorSpec {
  id: string;
  handle: string;
  realName: string;
  nationality: string;
  specialty: string;
  tier: 'Regional' | 'Internacional' | 'Lenda CS';
  signingFee: number;
  weeklyRetainer: number;
  matchMediaBonus: number;
  fanbasePerMatch: number;
  sponsorAppealBonusPct: number;
  description: string;
}

export interface TeamAmbassador {
  ambassadorId: string;
  handle: string;
  tier: ClubAmbassadorSpec['tier'];
  signedAt: number;
  weeklyRetainer: number;
  matchMediaBonus: number;
  fanbasePerMatch: number;
  sponsorAppealBonusPct: number;
  totalRevenueGenerated: number;
  totalFansBrought: number;
}

export type GlobalCircuitEventId =
  | 'patch_awp_buff'
  | 'patch_rifle_entry_meta'
  | 'patch_force_buy_meta'
  | 'event_hardware_expo'
  | 'event_viewership_boom'
  | 'event_academy_week';

export interface GlobalCircuitEvent {
  id: GlobalCircuitEventId;
  title: string;
  category: 'Patch CS' | 'Evento Global';
  shortBadge: string;
  description: string;
  effectsSummary: string;
  startedAt: number;
  rotatesAfterLabel: string;
  triggerSource: 'boot' | 'post_masters' | 'daily_rotation';
}

export interface GrandSlamWinRecord {
  tournamentId: string;
  tournamentName: string;
  tier: 'Masters' | 'Major';
  teamId: string;
  teamTag: string;
  teamName: string;
  wonAt: number;
}

export interface GrandSlamState {
  editionNumber: number;
  recentWinners: GrandSlamWinRecord[]; // rolling last 10 Masters/Major titles
  championsHistory: {
    editionNumber: number;
    teamId: string;
    teamTag: string;
    teamName: string;
    prizeAwarded: number;
    wonAt: number;
  }[];
  regionalKingSeasonCounts: Record<string, number>; // teamId -> Regional Cups won in current season
  regionalKingWinners: {
    seasonNumber: number;
    teamId: string;
    teamTag: string;
    teamName: string;
    prizeAwarded: number;
    wonAt: number;
  }[];
}

export interface SeasonAwardPlayerSummary {
  rank?: number;
  playerId: string;
  nickname: string;
  role: PlayerRole;
  nationality: string;
  age: number;
  overall: number;
  teamId: string | null;
  teamTag: string;
  teamName: string;
  division: number;
  avgRating: number;
  adr: number;
  mapsPlayed: number;
  score: number;
}

export interface SeasonAwardsEntry {
  seasonNumber: number;
  generatedAt: number;
  top20: SeasonAwardPlayerSummary[];
  divisionMvps: Record<number, SeasonAwardPlayerSummary | null>;
  rookieOfSeason: SeasonAwardPlayerSummary | null;
  bestIgl: SeasonAwardPlayerSummary | null;
  bestAwper: SeasonAwardPlayerSummary | null;
}

export interface VetoStep {
  step: number;
  teamId: string;
  teamTag: string;
  action: 'ban' | 'pick' | 'decider';
  map: CSMap;
}

export interface LiveVetoTurn {
  step: number;
  teamId: string;
  action: 'ban' | 'pick';
}

export interface LiveVetoState {
  status: 'active' | 'completed';
  startedAt: number;
  turnStartedAt: number;
  turnDeadlineAt: number;
  turnDurationMs: number;
  currentStepIndex: number; // 0..5
  sequence: LiveVetoTurn[];
  remainingMaps: CSMap[];
  bannedMaps: CSMap[];
  pickedMaps: { map: CSMap; pickedByTeamId: string }[];
  deciderMap: CSMap | null;
}

export interface KillfeedEvent {
  killerName: string;
  killerSide: 'CT' | 'TR';
  victimName: string;
  victimSide: 'CT' | 'TR';
  weapon: string;
  headshot: boolean;
}

export interface RoundEvent {
  roundNumber: number;
  mapIndex: number;
  mapName: CSMap;
  winnerSide: 'CT' | 'TR';
  winnerTeamId: string;
  winReason: 'Eliminação' | 'Bomba Detonada' | 'Desarmamento' | 'Tempo Esgotado';
  scoreA: number;
  scoreB: number;
  economyA: number;
  economyB: number;
  buyTypeA: BuyType;
  buyTypeB: BuyType;
  mvpName: string;
  summary: string;
  killfeed: KillfeedEvent[];
  timestamp: number;
}

export interface PlayerMatchStat {
  playerId: string;
  nickname: string;
  teamId: string;
  role: PlayerRole;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  adr: number;
  hsCount: number;
  firstKills: number;
  clutchesWon: number;
  rating: number;
}

export interface MatchMapState {
  mapName: CSMap;
  pickedByTeamId: string | 'Decider';
  scoreA: number;
  scoreB: number;
  currentRound: number;
  sideA: 'CT' | 'TR';
  economyA: number;
  economyB: number;
  lossStreakA: number;
  lossStreakB: number;
  overtimeCount: number;
  status: 'pending' | 'live' | 'finished';
  winnerId: string | null;
  timeoutsLeftA?: number;
  timeoutsLeftB?: number;
  timeoutBoostRoundsA?: number;
  timeoutBoostRoundsB?: number;
  consecutiveLossesA?: number;
  consecutiveLossesB?: number;
  lastTimeoutNote?: string | null;
}

export interface Match {
  id: string;
  tournamentId: string;
  tournamentName: string;
  tournamentTier: TournamentTier;
  stageLabel: string;
  format: 'MD1' | 'MD3';
  teamAId: string;
  teamBId: string;
  status: 'scheduled' | 'live' | 'finished';
  scheduledAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  lastRoundAt: number | null;
  vetoLog: VetoStep[];
  maps: MatchMapState[];
  currentMapIndex: number;
  mapsWonA: number;
  mapsWonB: number;
  winnerId: string | null;
  vrsDeltaA: number;
  vrsDeltaB: number;
  isRivalry?: boolean;
  isLanStage?: boolean;
  stanceA?: PreMatchStance;
  stanceB?: PreMatchStance;
  antiStratActiveA?: boolean;
  antiStratActiveB?: boolean;
  liveVeto?: LiveVetoState | null;
  roundLogs: RoundEvent[];
  playerStats: Record<string, PlayerMatchStat>;
}

export type TournamentTier =
  | 'Open'
  | 'Contender'
  | 'Brawl'
  | 'Showdown'
  | 'Premier'
  | 'Relegation'
  | 'Regional'
  | 'Masters'
  | 'RMR'
  | 'Major'
  | 'Scrim'
  | 'Divisão';

export type TournamentFormat = 'RoundRobin' | 'SwissKnockout' | 'DoubleElim' | 'Knockout' | 'Argentino';

export interface ArgentineZoneRow {
  teamId: string;
  played: number;
  points: number; // 3 = V Normal, 2 = V OT, 1 = D OT, 0 = D Normal
  regWins: number;
  otWins: number;
  otLosses: number;
  regLosses: number;
  roundsWon: number;
  roundsLost: number;
}

export interface ArgentineStageState {
  phase: 'zones' | 'playoffs' | 'finished';
  currentRound: number; // 1..8 (1..7 intra-zone + 8 Interzonal Clássicos)
  totalZoneRounds: number; // 8
  zoneAIds: string[];
  zoneBIds: string[];
  zoneA: ArgentineZoneRow[];
  zoneB: ArgentineZoneRow[];
  playoffRound: number; // 0 = none, 1 = Quartas (Ouro+Prata), 2 = Semis (Ouro+Prata), 3 = Finais (Ouro MD3 + Prata MD1)
  goldBracketMatchIds: {
    qf: string[];
    sf: string[];
    final: string | null;
  };
  silverBracketMatchIds: {
    qf: string[];
    sf: string[];
    final: string | null;
  };
  goldChampionId: string | null;
  goldRunnerUpId: string | null;
  silverChampionId: string | null;
}

export interface SwissStanding {
  teamId: string;
  wins: number;
  losses: number;
  roundDiff: number;
  eliminated: boolean;
  qualified: boolean;
}

export interface BracketRound {
  name: string;
  matchIds: string[];
}

export interface BracketSlot {
  slotId: string;
  label: string;
  bracketType: 'winner' | 'lower' | 'final';
  roundIndex: number;
  teamAId: string | null;
  teamBId: string | null;
  placeholderA: string;
  placeholderB: string;
  matchId: string | null;
  winnerId: string | null;
  loserId: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  tier: TournamentTier;
  format: TournamentFormat;
  matchFormat: 'MD1' | 'MD3';
  status: 'upcoming' | 'live' | 'finished';
  divisionFilter?: number; // 1..5 for Division league or division circuit tournament
  cycleNumber?: number; // Synchronized circuit cycle index
  maxTeams: number;
  prizePool: number;
  scheduledAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  participantIds: string[];
  swissTable: SwissStanding[];
  swissRound: number;
  winsToQualify?: number;
  lossesToEliminate?: number;
  hasDoubleElim?: boolean;
  bracketSlots?: BracketSlot[];
  argentineStage?: ArgentineStageState | null;
  brackets: BracketRound[];
  winnerId: string | null;
  description: string;
  isFixedDaily?: boolean;
  dailyHourBrt?: number;
  relegationUpperDiv?: number; // 1..4 (upper division defended; lower is upperDiv + 1)
  relegationSpots?: number; // Top N stay/promote to upper division (default 3)
  regionalMacroRegion?: 'AMERICAS' | 'EUROPE' | 'APAC';
}

export interface NewsItem {
  id: string;
  category: 'MAJOR' | 'ZEBRA' | 'MERCADO' | 'RANKING' | 'TEMPORADA';
  headline: string;
  body: string;
  timestamp: number;
  relatedTeamIds: string[];
}

export interface HallOfFameEntry {
  seasonNumber: number;
  endedAt: number;
  div1ChampionId: string;
  div1ChampionName: string;
  div1ChampionTag: string;
  majorChampionId: string | null;
  majorChampionName: string | null;
  majorChampionTag: string | null;
  mvpNickname: string;
  mvpTeamTag: string;
  mvpRating: number;
  promotions: { teamName: string; fromDiv: number; toDiv: number }[];
  relegations: { teamName: string; fromDiv: number; toDiv: number }[];
}

export interface PlayerAuction {
  id: string;
  player: Player;
  currentBid: number;
  minNextBid: number;
  highestBidderTeamId: string | null;
  highestBidderTag: string | null;
  startedAt: number;
  endsAt: number;
  status: 'active' | 'closed';
  bidCount: number;
}

export interface MajorDirectorState {
  status: 'evaluating' | 'rmr_live' | 'scheduled' | 'live' | 'completed';
  regionalCupsScheduledAt?: number | null; // Fixed BRT kickoff for Regional Cups (Day 3 at 20:00 BRT)
  regionalCupsSpawnedSeason?: number | null;
  rmrScheduledAt?: number | null; // Fixed BRT kickoff for RMR Play-In (Day 5 at 20:00 BRT)
  scheduledAt: number | null; // Fixed BRT kickoff for Major Championship (Day 6 at 20:00 BRT)
  tournamentId: string | null;
  rmrTournamentId?: string | null;
  stabilityScore: number; // 0..100
  seasonProgressPct: number;
  rationale: string;
  invitedTeamIds: string[];
}

export interface AdminActionLog {
  id: string;
  adminEmail: string;
  action: string;
  details: string;
  timestamp: number;
}

export interface DivisionCycleState {
  cycleNumber: number;
  nextCycleAt: number | null;
}

export type NotificationCategory = 'match' | 'market' | 'tournament' | 'club' | 'mission' | 'message';

export interface TeamNotification {
  id: string;
  teamId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  actionTab?: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market';
  actionMatchId?: string;
  actionPeerTeamId?: string;
  actionOpenMissions?: boolean;
}

export interface DirectMessage {
  id: string;
  senderTeamId: string; // teamId or 'SYSTEM'
  senderName: string;
  senderTag: string;
  recipientTeamId: string;
  subject?: string;
  body: string;
  createdAt: number;
  readAt: number | null;
}

export type DailyMissionMetric = 'train_once' | 'win_official' | 'club_action' | 'play_matches';

export interface DailyMissionItem {
  id: DailyMissionMetric;
  title: string;
  description: string;
  progress: number;
  target: number;
  claimed: boolean;
  rewardCash: number;
  rewardSummary: string;
  rewardVrs?: number;
  rewardChemistry?: number;
  rewardMorale?: number;
  rewardFatigue?: number;
}

export interface DailyCheckInReward {
  day: number; // 1..7
  cash: number;
  label: string;
  bonusText: string;
  freeCrateId?: GearCrateSpec['id'];
  moraleDelta?: number;
  fatigueDelta?: number;
  chemistryDelta?: number;
  mapMasteryDelta?: number;
}

export const DAILY_CHECKIN_REWARDS: DailyCheckInReward[] = [
  {
    day: 1,
    cash: 18000,
    label: 'Dia 1',
    bonusText: '+$18.000 em caixa',
  },
  {
    day: 2,
    cash: 25000,
    label: 'Dia 2',
    bonusText: '+$25.000 · +2% Moral',
    moraleDelta: 2,
  },
  {
    day: 3,
    cash: 35000,
    label: 'Dia 3',
    bonusText: '+$35.000 · -10% Fadiga',
    fatigueDelta: -10,
  },
  {
    day: 4,
    cash: 45000,
    label: 'Dia 4',
    bonusText: '+$45.000 · +2% Entrosamento',
    chemistryDelta: 2,
  },
  {
    day: 5,
    cash: 60000,
    label: 'Dia 5',
    bonusText: '+$60.000 · +4% Moral',
    moraleDelta: 4,
  },
  {
    day: 6,
    cash: 75000,
    label: 'Dia 6',
    bonusText: '+$75.000 · +1 Maestria Mapa Foco',
    mapMasteryDelta: 1,
  },
  {
    day: 7,
    cash: 120000,
    label: 'Dia 7 · Baú',
    bonusText: '+$120.000 · +5% Moral · 1 Caixa Normal grátis',
    moraleDelta: 5,
    freeCrateId: 'crate_normal',
  },
];

export interface TeamDailyActivityState {
  dateKey: string; // YYYY-MM-DD in BRT
  checkInStreak: number; // 0..7
  lastCheckInDateKey: string | null;
  checkedInToday: boolean;
  missions: DailyMissionItem[];
  allCompletedClaimed: boolean;
  allCompletedRewardCash: number;
  allCompletedRewardSummary: string;
  totalCheckIns: number;
}

export type RealtimeServerEvent =
  | { type: 'auth:ok'; teamId: string | null; onlineTeamIds: string[] }
  | { type: 'auth:error'; error: string }
  | { type: 'notification:new'; notification: TeamNotification; unreadNotificationsCount: number }
  | { type: 'message:new'; message: DirectMessage; unreadMessagesCount: number }
  | { type: 'mission:updated'; activity: TeamDailyActivityState; claimableMissionsCount: number }
  | { type: 'presence:update'; onlineTeamIds: string[] }
  | { type: 'veto:update'; matchId: string; liveVeto: LiveVetoState; vetoLog: VetoStep[]; maps: MatchMapState[]; status: Match['status'] }
  | { type: 'dilemma:new'; dilemma: ManagerDilemma };

export interface WorldSnapshot {
  serverTime: number;
  brtClockLabel: string;
  seasonNumber: number;
  seasonStartedAt: number;
  seasonEndsAt: number;
  roundDurationMs: number;
  circuitCycleNumber?: number;
  nextCircuitCycleAt?: number | null;
  divisionCycles?: Record<number, DivisionCycleState>;
  nextRelegationAt?: number;
  nextMastersAt?: number;
  majorDirector: MajorDirectorState;
  teams: Team[];
  freeAgents: Player[];
  transferListed: Player[];
  allPlayersCount: number;
  tournaments: Tournament[];
  liveMatches: Match[];
  recentMatches: Match[];
  upcomingMatches: Match[];
  auctions?: PlayerAuction[];
  rosterLockActive?: boolean;
  rosterLockReason?: string | null;
  news: NewsItem[];
  hallOfFame: HallOfFameEntry[];
  myTeamId: string | null;
  myPlayers: Player[];
  unreadNotificationsCount?: number;
  unreadMessagesCount?: number;
  claimableMissionsCount?: number;
  hasActiveDilemma?: boolean;
  activeVetoMatchIds?: string[];
  onlineTeamIds?: string[];
  cities?: CityEconomyState[];
  solidarityFundPool?: number;
  payrollLuxuryThreshold?: number;
  activeGlobalEvent?: GlobalCircuitEvent | null;
  grandSlam?: GrandSlamState;
  seasonAwardsHistory?: SeasonAwardsEntry[];
  loanMarket?: Player[];
  myTransferOffers?: TransferOffer[];
  isAdmin?: boolean;
  adminLogs?: AdminActionLog[];
}

export interface TeamFullDetail {
  team: Team;
  players: Player[];
  recentMatches: Match[];
  upcomingMatches: Match[];
}
