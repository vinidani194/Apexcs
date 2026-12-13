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

export interface PeripheralSpec {
  id: string;
  slot: GearSlot;
  tier: 1 | 2 | 3;
  name: string;
  price: number;
  bonuses: Partial<PlayerAttributes>;
  bonusSummary: string;
}

export interface PlayerGear {
  mouseId: string;
  keyboardId: string;
  headsetId: string;
  monitorId: string;
}

export const PERIPHERAL_CATALOG: PeripheralSpec[] = [
  // Mouse
  { id: 'mouse_t1', slot: 'mouse', tier: 1, name: 'Mouse Óptico Padrão', price: 0, bonuses: {}, bonusSummary: 'Base padrão' },
  { id: 'mouse_t2', slot: 'mouse', tier: 2, name: 'Pro Wireless 4K', price: 6500, bonuses: { aim: 2, reflex: 1 }, bonusSummary: '+2 Mira · +1 Reflexo' },
  { id: 'mouse_t3', slot: 'mouse', tier: 3, name: 'Apex Carbon Superlight 8K', price: 18500, bonuses: { aim: 4, reflex: 3 }, bonusSummary: '+4 Mira · +3 Reflexo' },
  // Keyboard
  { id: 'kb_t1', slot: 'keyboard', tier: 1, name: 'Teclado Mecânico Base', price: 0, bonuses: {}, bonusSummary: 'Base padrão' },
  { id: 'kb_t2', slot: 'keyboard', tier: 2, name: 'Optical Rapid Trigger', price: 5500, bonuses: { reflex: 2, utility: 1 }, bonusSummary: '+2 Reflexo · +1 Util.' },
  { id: 'kb_t3', slot: 'keyboard', tier: 3, name: 'Hall-Effect 0.1mm Pro', price: 16000, bonuses: { reflex: 4, aim: 2, utility: 2 }, bonusSummary: '+4 Reflexo · +2 Mira · +2 Util.' },
  // Headset
  { id: 'hs_t1', slot: 'headset', tier: 1, name: 'Headset Estéreo Base', price: 0, bonuses: {}, bonusSummary: 'Base padrão' },
  { id: 'hs_t2', slot: 'headset', tier: 2, name: 'Spatial LAN 7.1', price: 5000, bonuses: { gameSense: 2, clutch: 2 }, bonusSummary: '+2 Noção · +2 Clutch' },
  { id: 'hs_t3', slot: 'headset', tier: 3, name: 'Acoustic Arena Isolation', price: 15000, bonuses: { gameSense: 4, clutch: 4 }, bonusSummary: '+4 Noção · +4 Clutch' },
  // Monitor
  { id: 'mon_t1', slot: 'monitor', tier: 1, name: 'Monitor 144Hz Base', price: 0, bonuses: {}, bonusSummary: 'Base padrão' },
  { id: 'mon_t2', slot: 'monitor', tier: 2, name: '240Hz DyAc Competitivo', price: 7500, bonuses: { aim: 2, gameSense: 1 }, bonusSummary: '+2 Mira · +1 Noção' },
  { id: 'mon_t3', slot: 'monitor', tier: 3, name: '540Hz Major Esports TN', price: 21000, bonuses: { aim: 4, reflex: 3, gameSense: 2 }, bonusSummary: '+4 Mira · +3 Reflexo · +2 Noção' },
];

export interface PlayerInjury {
  type: string;
  severity: 'Leve' | 'Moderada';
  recoveryAt: number; // timestamp ms
}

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
  gear?: PlayerGear;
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
    baseCost: 28000,
    costMultiplier: 1.65,
    effectPerLevel: '+1 ponto extra em treinos e -15% custo de Bootcamp',
  },
  {
    key: 'warRoom',
    name: 'Sala de Análise & Tática',
    subtitle: 'Estação de demo review e anti-strat ao vivo',
    maxLevel: 5,
    baseCost: 32000,
    costMultiplier: 1.65,
    effectPerLevel: '+1.5% bônus tático por nível e +Maestria de Mapa após jogos',
  },
  {
    key: 'bioLab',
    name: 'Bio-Lab & Psicologia',
    subtitle: 'Fisioterapia, ergonomia e foco mental',
    maxLevel: 5,
    baseCost: 24000,
    costMultiplier: 1.6,
    effectPerLevel: '-15% fadiga acumulada por partida e cura acelerada de lesões',
  },
  {
    key: 'academyHub',
    name: 'Campus da Base',
    subtitle: 'Alojamento e estrutura para jovens talentos',
    maxLevel: 5,
    baseCost: 26000,
    costMultiplier: 1.6,
    effectPerLevel: '+2 OVR base nos prospectos da base e -10% custo de olheiros',
  },
  {
    key: 'mediaHouse',
    name: 'Complexo Comercial & Estúdio',
    subtitle: 'Arena de mídia, conteúdo e receita de marca',
    maxLevel: 5,
    baseCost: 35000,
    costMultiplier: 1.7,
    effectPerLevel: '+$3.500 receita passiva por partida e +10% bônus de patrocínio',
  },
];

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
    price: 24000,
  },
  {
    id: 'full_recovery',
    name: 'Clínica Médica & Fisioterapia VIP',
    category: 'Saúde & Recuperação',
    description: 'Recuperação física imediata com tratamento especializado para fadiga acumulada e lesões.',
    effectSummary: '-45% Fadiga em todos os atletas · Cura todas as lesões · +8% Moral',
    price: 19500,
  },
  {
    id: 'map_boot_pack',
    name: 'Pacote de Demo Review & Anti-Strat',
    category: 'Map Pool',
    description: 'Pacote completo de utilitários, pixels e protocolos táticos para os mapas prioritários.',
    effectSummary: '+4 Maestria no Mapa de Treino · +3 Maestria no Pick #1 (máx. 99)',
    price: 27000,
  },
  {
    id: 'attribute_camp',
    name: 'Clínica Individual Intensiva',
    category: 'Performance',
    description: 'Treinamento particular com coach de mira e leitura sem gerar fadiga ou cooldown de treino.',
    effectSummary: '+1 Mira, +1 Noção de Jogo e +1 Utilitários em todos os 5 titulares',
    price: 42000,
  },
];

export const FUNDS_TRANSFER_URL = 'https://diplomacia.com.tr/player/42793';

export interface FundsPackageOption {
  id: string;
  label: string;
  amountUsd: number;
  highlight: string;
}

export const CLUB_FUNDS_PACKAGES: FundsPackageOption[] = [
  { id: 'funds_5m', label: '$5.000.000 (5M)', amountUsd: 5_000_000, highlight: 'Impulso Inicial' },
  { id: 'funds_10m', label: '$10.000.000 (10M)', amountUsd: 10_000_000, highlight: 'Mais Procurado' },
  { id: 'funds_25m', label: '$25.000.000 (25M)', amountUsd: 25_000_000, highlight: 'Elenco Tier-1' },
];

export interface TeamStaff {
  coachLevel: number; // 0..3
  analystLevel: number; // 0..3
  psychologistLevel: number; // 0..3
}

export interface TeamSponsor {
  id: string;
  name: string;
  sector: string;
  signingBonus: number;
  weeklyPayout: number;
  objectiveLabel: string;
  objectiveType: 'matches_played' | 'wins' | 'top_vrs';
  targetValue: number;
  currentValue: number;
  completed: boolean;
  signedAt: number;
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
  weeklyMatchesPlayed: number;
  weeklyWins: number;
  titlesWon: number;
  createdAt: number;
  hq?: TeamHQ;
  staff?: TeamStaff;
  rivalries?: Record<string, number>; // teamId -> intensity 0..100
  lastScrimAt?: number;
}

export interface VetoStep {
  step: number;
  teamId: string;
  teamTag: string;
  action: 'ban' | 'pick' | 'decider';
  map: CSMap;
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
  roundLogs: RoundEvent[];
  playerStats: Record<string, PlayerMatchStat>;
}

export type TournamentTier =
  | 'Open'
  | 'Brawl'
  | 'Showdown'
  | 'Masters'
  | 'RMR'
  | 'Major'
  | 'Scrim'
  | 'Divisão';

export type TournamentFormat = 'RoundRobin' | 'SwissKnockout' | 'DoubleElim' | 'Knockout';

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
  divisionFilter?: number; // 1..5 for Division league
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
  brackets: BracketRound[];
  winnerId: string | null;
  description: string;
  isFixedDaily?: boolean;
  dailyHourBrt?: number;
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
  scheduledAt: number | null;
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

export interface WorldSnapshot {
  serverTime: number;
  brtClockLabel: string;
  seasonNumber: number;
  seasonStartedAt: number;
  seasonEndsAt: number;
  roundDurationMs: number;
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
  isAdmin?: boolean;
  adminLogs?: AdminActionLog[];
}

export interface TeamFullDetail {
  team: Team;
  players: Player[];
  recentMatches: Match[];
  upcomingMatches: Match[];
}
