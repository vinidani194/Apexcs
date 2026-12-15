import { PlayerRole, TeamSponsor } from '../types/game.ts';

export const TEAM_TEMPLATES: {
  name: string;
  tag: string;
  region: string;
  primary: string;
  secondary: string;
}[] = [
  // Div 1 (16)
  { name: 'Fúria Austral', tag: 'FURA', region: 'BR', primary: '#F59E0B', secondary: '#1E293B' },
  { name: 'Imperial Vanguard', tag: 'IMPV', region: 'BR', primary: '#10B981', secondary: '#064E3B' },
  { name: 'Nordik Five', tag: 'NRDK', region: 'EU', primary: '#38BDF8', secondary: '#0C4A6E' },
  { name: 'Apex Obsidian', tag: 'APXO', region: 'EU', primary: '#E11D48', secondary: '#4C0519' },
  { name: 'BlackMesa CS', tag: 'BMSA', region: 'NA', primary: '#EA580C', secondary: '#431407' },
  { name: 'Valência Esports', tag: 'VLNC', region: 'EU', primary: '#FBBF24', secondary: '#451A03' },
  { name: 'Aurora Tactical', tag: 'AURT', region: 'CIS', primary: '#22D3EE', secondary: '#164E63' },
  { name: 'Imperium BR', tag: 'IMPB', region: 'BR', primary: '#2563EB', secondary: '#1E3A8A' },
  { name: 'Zenith Ops', tag: 'ZNTH', region: 'EU', primary: '#A3E635', secondary: '#365314' },
  { name: 'Crimson Legion', tag: 'CRMS', region: 'CIS', primary: '#DC2626', secondary: '#450A0A' },
  { name: 'Atlas Gaming', tag: 'ATLS', region: 'NA', primary: '#0EA5E9', secondary: '#0F172A' },
  { name: 'Soberania Five', tag: 'SBRN', region: 'BR', primary: '#059669', secondary: '#022C22' },
  { name: 'Valkyrie Force', tag: 'VLKF', region: 'EU', primary: '#F43F5E', secondary: '#4C0519' },
  { name: 'Kodiak Esports', tag: 'KODK', region: 'NA', primary: '#D97706', secondary: '#451A03' },
  { name: 'Titan Protocol', tag: 'TITN', region: 'ASIA', primary: '#14B8A6', secondary: '#134E4A' },
  { name: 'Ouro Preto CS', tag: 'OPCS', region: 'BR', primary: '#CA8A04', secondary: '#1C1917' },

  // Div 2 (16)
  { name: 'Paulista Squad', tag: 'PLST', region: 'BR', primary: '#EF4444', secondary: '#18181B' },
  { name: 'Boreal Rush', tag: 'BORL', region: 'EU', primary: '#06B6D4', secondary: '#083344' },
  { name: 'Sertão Aim', tag: 'SRTA', region: 'BR', primary: '#F97316', secondary: '#27272A' },
  { name: 'Vanguardia Sul', tag: 'VGDS', region: 'SA', primary: '#3B82F6', secondary: '#172554' },
  { name: 'IronClad Five', tag: 'IRON', region: 'NA', primary: '#64748B', secondary: '#0F172A' },
  { name: 'Báltico Gaming', tag: 'BLTC', region: 'EU', primary: '#0284C7', secondary: '#0C4A6E' },
  { name: 'Krakow Strike', tag: 'KRKW', region: 'EU', primary: '#E11D48', secondary: '#27272A' },
  { name: 'Andes Wolves', tag: 'ANDS', region: 'SA', primary: '#10B981', secondary: '#0F172A' },
  { name: 'Mirage Syndicate', tag: 'MRGS', region: 'CIS', primary: '#F59E0B', secondary: '#292524' },
  { name: 'Delta Carioca', tag: 'DLTC', region: 'BR', primary: '#22C55E', secondary: '#052E16' },
  { name: 'Phoenix Foundry', tag: 'PHNX', region: 'NA', primary: '#EA580C', secondary: '#18181B' },
  { name: 'Norte Tactical', tag: 'NRTE', region: 'BR', primary: '#14B8A6', secondary: '#042F2E' },
  { name: 'Rheinland Esports', tag: 'RHNL', region: 'EU', primary: '#FBBF24', secondary: '#18181B' },
  { name: 'Banzai Protocol', tag: 'BNZI', region: 'ASIA', primary: '#F43F5E', secondary: '#1E293B' },
  { name: 'Catarina Aces', tag: 'CTRN', region: 'BR', primary: '#0EA5E9', secondary: '#0F172A' },
  { name: 'Estrela Vermelha', tag: 'ESTV', region: 'SA', primary: '#DC2626', secondary: '#1C1917' },

  // Div 3 (16)
  { name: 'Minas Clutch', tag: 'MNCL', region: 'BR', primary: '#D97706', secondary: '#18181B' },
  { name: 'Pampa Hunters', tag: 'PMPH', region: 'SA', primary: '#059669', secondary: '#0F172A' },
  { name: 'Siberian Peak', tag: 'SBRP', region: 'CIS', primary: '#38BDF8', secondary: '#0F172A' },
  { name: 'Recife Pirates', tag: 'RCFP', region: 'BR', primary: '#E11D48', secondary: '#18181B' },
  { name: 'Lisboa Lions', tag: 'LSBL', region: 'EU', primary: '#16A34A', secondary: '#052E16' },
  { name: 'Bahia Troopers', tag: 'BHTR', region: 'BR', primary: '#2563EB', secondary: '#172554' },
  { name: 'Texas Outlaws', tag: 'TXSO', region: 'NA', primary: '#B45309', secondary: '#1C1917' },
  { name: 'Helsinki Frost', tag: 'HLKF', region: 'EU', primary: '#06B6D4', secondary: '#0F172A' },
  { name: 'Cerrado Fire', tag: 'CRDF', region: 'BR', primary: '#F97316', secondary: '#18181B' },
  { name: 'Curitiba Eagles', tag: 'CRTB', region: 'BR', primary: '#6366F1', secondary: '#1E1B4B' },
  { name: 'Praga Knights', tag: 'PRGK', region: 'EU', primary: '#DC2626', secondary: '#0F172A' },
  { name: 'Seoul Phantoms', tag: 'SLPH', region: 'ASIA', primary: '#14B8A6', secondary: '#0F172A' },
  { name: 'Pantanal Vipers', tag: 'PNTV', region: 'BR', primary: '#84CC16', secondary: '#1A2E05' },
  { name: 'Bogotá Strikers', tag: 'BGTS', region: 'SA', primary: '#EAB308', secondary: '#1C1917' },
  { name: 'Veneza Corsairs', tag: 'VNZC', region: 'EU', primary: '#F43F5E', secondary: '#0F172A' },
  { name: 'Fortaleza Core', tag: 'FRTC', region: 'BR', primary: '#0284C7', secondary: '#082F49' },

  // Div 4 (16)
  { name: 'Manaus Jaguars', tag: 'MNJG', region: 'BR', primary: '#10B981', secondary: '#022C22' },
  { name: 'Goiânia Sparks', tag: 'GNSP', region: 'BR', primary: '#F59E0B', secondary: '#18181B' },
  { name: 'Porto Griffins', tag: 'PRTGF', region: 'EU', primary: '#3B82F6', secondary: '#0F172A' },
  { name: 'Cordoba Raiders', tag: 'CRDR', region: 'SA', primary: '#06B6D4', secondary: '#083344' },
  { name: 'Floripa Waves', tag: 'FLPW', region: 'BR', primary: '#0EA5E9', secondary: '#0C4A6E' },
  { name: 'Campinas Titans', tag: 'CMPT', region: 'BR', primary: '#EF4444', secondary: '#18181B' },
  { name: 'Belém Cobras', tag: 'BLMC', region: 'BR', primary: '#22C55E', secondary: '#052E16' },
  { name: 'Chicago BullsCS', tag: 'CHGB', region: 'NA', primary: '#DC2626', secondary: '#18181B' },
  { name: 'Lima Condors', tag: 'LMCD', region: 'SA', primary: '#D97706', secondary: '#1C1917' },
  { name: 'Vitoria Hawks', tag: 'VTRH', region: 'BR', primary: '#14B8A6', secondary: '#0F172A' },
  { name: 'Sofia Falcons', tag: 'SFFL', region: 'EU', primary: '#E11D48', secondary: '#18181B' },
  { name: 'Sydney Dingos', tag: 'SYDN', region: 'AU', primary: '#FBBF24', secondary: '#27272A' },
  { name: 'Osaka Ronin', tag: 'OSKR', region: 'JP', primary: '#F43F5E', secondary: '#0F172A' },
  { name: 'Ulaanbaatar Steppe', tag: 'UBST', region: 'MN', primary: '#2563EB', secondary: '#0F172A' },
  { name: 'Montevidéu Owls', tag: 'MTVO', region: 'UY', primary: '#0284C7', secondary: '#0F172A' },
  { name: 'Oslo Wolves', tag: 'OSLW', region: 'NO', primary: '#64748B', secondary: '#0F172A' },

  // Div 5 (16)
  { name: 'Santos Rushers', tag: 'SNTR', region: 'BR', primary: '#F59E0B', secondary: '#0F172A' },
  { name: 'Londrina Foxes', tag: 'LNDF', region: 'BR', primary: '#EA580C', secondary: '#18181B' },
  { name: 'Joinville Steel', tag: 'JNVL', region: 'BR', primary: '#94A3B8', secondary: '#0F172A' },
  { name: 'Maceió Sharks', tag: 'MCSH', region: 'BR', primary: '#06B6D4', secondary: '#083344' },
  { name: 'Sorocaba Knights', tag: 'SRCK', region: 'BR', primary: '#10B981', secondary: '#064E3B' },
  { name: 'Ribeirão Aces', tag: 'RBRA', region: 'BR', primary: '#EF4444', secondary: '#18181B' },
  { name: 'Osasco Panthers', tag: 'OSCP', region: 'BR', primary: '#2563EB', secondary: '#172554' },
  { name: 'Aracaju Flames', tag: 'ARCJ', region: 'BR', primary: '#F97316', secondary: '#1C1917' },
  { name: 'Cuiabá Rangers', tag: 'CBAR', region: 'BR', primary: '#84CC16', secondary: '#1A2E05' },
  { name: 'Uberlândia Core', tag: 'UBRL', region: 'BR', primary: '#0EA5E9', secondary: '#0F172A' },
  { name: 'Niterói Blazers', tag: 'NTRB', region: 'BR', primary: '#E11D48', secondary: '#18181B' },
  { name: 'Maringá Strikers', tag: 'MRGS2', region: 'BR', primary: '#14B8A6', secondary: '#042F2E' },
  { name: 'Shanghai Dragons', tag: 'SHDG', region: 'CN', primary: '#D97706', secondary: '#18181B' },
  { name: 'Auckland Kiwis', tag: 'AKKW', region: 'NZ', primary: '#DC2626', secondary: '#1C1917' },
  { name: 'Tokyo DriftCS', tag: 'TKDR', region: 'JP', primary: '#3B82F6', secondary: '#0F172A' },
  { name: 'Almaty Nomads', tag: 'ALMN', region: 'KZ', primary: '#64748B', secondary: '#18181B' },
];

export const NICK_PREFIXES = [
  'ksc', 'fall', 'cold', 'fer', 'taco', 'arT', 'yuurih', 'chelo', 'skullz', 'snow',
  'insani', 'exit', 'lux', 'bigu', 'drop', 'saffee', 'VINI', 'dumau', 'latto', 'nqz',
  'try', 'dav1d', 'leo', 'kauez', 'brnz', 'zevy', 'story', 'stadodo', 'mut', 'niko',
  'm0NESY', 'donk', 'zywoo', 'ropz', 'twistzz', 'frozen', 'broky', 'karrigan', 'b1t',
  'jL', 'w0nderful', 'iM', 'aleksib', 'xertioN', 'torzsi', 'siuhy', 'jimphat', 'spinx',
  'flameZ', 'mezii', 'device', 'stavn', 'jabbi', 'cadiaN', 'electronic', 'sh1ro', 'chopper',
  'magixx', 'zont1x', 'el1ge', 'NertZ', 'malbsMd', 'huNter', 'heavygod', 'senzu', 'blitz',
  'techno', '910', 'mzinho', 'jks', 'ultimate', 'naf', 'kye', 'noway', 'history', 'venom',
  'kaze', 'vortex', 'kobra', 'tundra', 'lynx', 'razer', 'falko', 'drako', 'zera', 'kyro',
  'nexus', 'strix', 'nyx', 'breno', 'guiga', 'rafax', 'pedrok', 'luccas', 'thiagx', 'dudu',
];

export const FIRST_NAMES = [
  'Gabriel', 'Marcelo', 'Lucas', 'Rafael', 'Matheus', 'Felipe', 'Bruno', 'Vinícius',
  'Kaike', 'Yuri', 'Rodrigo', 'Eduardo', 'Henrique', 'Thiago', 'André', 'Gustavo',
  'Nikola', 'Ilya', 'Mathieu', 'Robin', 'Danil', 'Finn', 'Aleksi', 'Jonas',
  'Tomas', 'Martin', 'Lukas', 'David', 'Emil', 'Casper', 'Viktor', 'Dmitry',
];

export const LAST_NAMES = [
  'Toledo', 'David', 'Almeida', 'Cerato', 'Oliveira', 'Santos', 'Costa', 'Mendes',
  'Ferreira', 'Cardoso', 'Ribeiro', 'Pereira', 'Nogueira', 'Silveira', 'Martins',
  'Kovač', 'Osipov', 'Herbaut', 'Kool', 'Kryshkovets', 'Andersen', 'Virolainen',
  'Brolin', 'Jørgensen', 'Sokolov', 'Novák', 'Kowalski', 'Vargas', 'Morales',
];

export const NATIONALITIES = [
  'BR', 'BR', 'BR', 'BR', 'BR', 'AR', 'CL', 'UY', 'US', 'SE', 'DK', 'FI', 'FR', 'RU', 'UA', 'PL', 'DE', 'PT',
];

export const ROLES: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

export const INJURY_TYPES = [
  'Tendinite no Pulso',
  'Fadiga Ocular Aguda',
  'Distensão Cervical',
  'Estresse Competitivo',
];

export const SPONSOR_CATALOG: Omit<TeamSponsor, 'currentValue' | 'completed' | 'signedAt'>[] = [
  {
    id: 'sp_hyperpulse',
    name: 'HyperPulse Peripherals',
    sector: 'Hardware & Mousepads',
    signingBonus: 25000,
    weeklyPayout: 18000,
    objectiveLabel: 'Disputar 4 partidas oficiais na semana',
    objectiveType: 'matches_played',
    targetValue: 4,
  },
  {
    id: 'sp_nordik_energy',
    name: 'Nordik Zero Energy',
    sector: 'Bebidas Energéticas',
    signingBonus: 35000,
    weeklyPayout: 28000,
    objectiveLabel: 'Vencer 3 confrontos oficiais na semana',
    objectiveType: 'wins',
    targetValue: 3,
  },
  {
    id: 'sp_steelframe',
    name: 'SteelFrame Cockpit',
    sector: 'Cadeiras & Mobiliário Pro',
    signingBonus: 45000,
    weeklyPayout: 36000,
    objectiveLabel: 'Alcançar Top 40 do Ranking Mundial VRS',
    objectiveType: 'top_vrs',
    targetValue: 40,
  },
  {
    id: 'sp_apex_fiber',
    name: 'Apex Fiber Backbone',
    sector: 'Telecom & Baixa Latência',
    signingBonus: 65000,
    weeklyPayout: 55000,
    objectiveLabel: 'Alcançar Top 16 do Ranking Mundial VRS',
    objectiveType: 'top_vrs',
    targetValue: 16,
  },
];
