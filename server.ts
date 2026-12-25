import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { isValidCountryCode } from './src/lib/regions.ts';
import { CITIES_BY_ID } from './src/lib/cities.ts';
import { worldEngine } from './src/server/engine.ts';
import { realtimeHub } from './src/server/realtime.ts';
import { SPONSOR_CATALOG } from './src/server/names.ts';
import { AMBASSADOR_CATALOG } from './src/server/mechanics.ts';
import {
  ArenaModuleKey,
  CLUB_STORE_CATALOG,
  ClubStoreItemId,
  CoachSpecialty,
  CompanyPresidentStyle,
  CSMap,
  DailyMissionMetric,
  ExpansionFundingSource,
  GEAR_CRATE_CATALOG,
  GearCrateSpec,
  GlobalCircuitEventId,
  HQ_BUILDINGS_CATALOG,
  HQBuildingKey,
  JerseyPattern,
  ManagerStyleBonus,
  OFFICIAL_MAPS,
  PlayerPerkId,
  PlayerPersonality,
  PlayerRole,
  PreMatchStance,
  SponsorSlot,
} from './src/types/game.ts';

function getAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || 'vinidnai6@gmail.com';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getAdminEmails().includes(email.trim().toLowerCase());
}

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        req.user = await adminAuth.verifyIdToken(token);
      } catch {
        // Ignore invalid optional token for public world view
      }
    }
  }
  next();
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão não autenticada. Faça login primeiro.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token de autenticação vazio.' });
    return;
  }
  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Sessão expirada ou inválida. Entre novamente.' });
  }
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Sessão não autenticada.' });
    return;
  }
  if (!isAdminEmail(req.user.email)) {
    res.status(403).json({ error: 'Acesso restrito a administradores.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Lightweight async gzip compression for JSON API payloads >= 1 KB (cuts /api/world transfer by ~85%+)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    if (!acceptEncoding.includes('gzip')) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      try {
        const jsonStr = JSON.stringify(body);
        if (!jsonStr || jsonStr.length < 1024) {
          return origJson(body);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Vary', 'Accept-Encoding');
        zlib.gzip(Buffer.from(jsonStr), { level: 5 }, (err, compressed) => {
          if (err || res.headersSent) {
            if (!res.headersSent) {
              res.send(jsonStr);
            }
            return;
          }
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', String(compressed.length));
          res.end(compressed);
        });
        return res;
      } catch {
        return origJson(body);
      }
    }) as Response['json'];
    next();
  });

  worldEngine.startLoop();

  app.get('/api/health', (_req: Request, res: Response) => {
    const mem = process.memoryUsage();
    res.json({
      status: 'ok',
      uptimeSec: Math.floor(process.uptime()),
      serverTime: Date.now(),
      rssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    });
  });

  // Public + optional-auth world snapshot
  app.get('/api/world', optionalAuth, (req: AuthRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const adminFlag = isAdminEmail(req.user?.email);
      const snapshot = worldEngine.getSnapshot(req.user?.uid ?? null, adminFlag);
      res.json(snapshot);
    } catch (err) {
      console.error('Error building snapshot:', err);
      res.status(500).json({ error: 'Falha ao carregar estado do servidor.' });
    }
  });

  app.get('/api/matches/:id', (req: Request, res: Response) => {
    const match = worldEngine.getMatchDetail(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: 'Partida não encontrada.' });
      return;
    }
    const h2h = worldEngine.getHeadToHead(match.teamAId, match.teamBId);
    res.json({ match, h2h });
  });

  app.get('/api/h2h', (req: Request, res: Response) => {
    const teamA = typeof req.query.teamA === 'string' ? req.query.teamA : '';
    const teamB = typeof req.query.teamB === 'string' ? req.query.teamB : '';
    const h2h = worldEngine.getHeadToHead(teamA, teamB);
    res.json({ h2h });
  });

  app.get('/api/teams/:id', optionalAuth, (req: AuthRequest, res: Response) => {
    const viewerTeam = req.user?.uid ? worldEngine.getTeamByOwnerUid(req.user.uid) : null;
    const detail = worldEngine.getTeamDetail(String(req.params.id), viewerTeam?.id ?? null);
    if (!detail) {
      res.status(404).json({ error: 'Equipe não encontrada.' });
      return;
    }
    res.json(detail);
  });

  app.get('/api/cities', (_req: Request, res: Response) => {
    res.json({ cities: worldEngine.getCities() });
  });

  app.get('/api/sponsors', optionalAuth, (req: AuthRequest, res: Response) => {
    try {
      const hub = worldEngine.getClubFinanceHub(req.user?.uid ?? null);
      res.json(hub);
    } catch (err) {
      console.error('Error loading finance hub:', err);
      res.json({ sponsors: SPONSOR_CATALOG });
    }
  });

  // Protected Manager Actions
  app.post('/api/auth/register-team', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { managerName, teamName, teamTag, primaryColor, emblemStyle, countryCode, hqCityId } = req.body ?? {};
      if (!managerName || typeof managerName !== 'string' || managerName.trim().length < 2) {
        res.status(400).json({ error: 'Informe um nome de manager válido (mínimo 2 caracteres).' });
        return;
      }
      if (!teamName || typeof teamName !== 'string' || teamName.trim().length < 2) {
        res.status(400).json({ error: 'Informe um nome de time válido (mínimo 2 caracteres).' });
        return;
      }
      if (countryCode !== undefined && !isValidCountryCode(countryCode)) {
        res.status(400).json({ error: 'País selecionado inválido.' });
        return;
      }
      if (hqCityId !== undefined && (typeof hqCityId !== 'string' || !CITIES_BY_ID[hqCityId])) {
        res.status(400).json({ error: 'Cidade-sede selecionada inválida.' });
        return;
      }
      const team = worldEngine.registerHumanTeam({
        ownerUid: req.user!.uid,
        managerName: managerName.trim(),
        teamName: teamName.trim(),
        teamTag: typeof teamTag === 'string' ? teamTag : teamName.slice(0, 4),
        primaryColor: typeof primaryColor === 'string' ? primaryColor : '#F59E0B',
        emblemStyle: Number(emblemStyle) || 0,
        countryCode: typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : undefined,
        hqCityId: typeof hqCityId === 'string' ? hqCityId : undefined,
      });
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar equipe.' });
    }
  });

  app.post('/api/team/lineup/toggle', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (!playerId || typeof playerId !== 'string') {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.toggleStarter(req.user!.uid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao alterar escalação.' });
    }
  });

  app.post('/api/team/lineup/rotate', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const result = worldEngine.autoRotateHumanLineup(req.user!.uid);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao rotacionar elenco.' });
    }
  });

  app.post('/api/team/tactics', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const {
        style,
        aggression,
        mapFocus,
        trainingFocus,
        preMatchStance,
        ctFocus,
        trFocus,
        vetoBanPriority,
        vetoPickPriority,
      } = req.body ?? {};
      const team = worldEngine.updateTactics(req.user!.uid, {
        style,
        aggression,
        mapFocus,
        trainingFocus,
        preMatchStance,
        ctFocus,
        trFocus,
        vetoBanPriority,
        vetoPickPriority,
      });
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao salvar táticas.' });
    }
  });

  app.post('/api/team/hq/upgrade', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { key } = req.body ?? {};
      if (
        typeof key !== 'string' ||
        !HQ_BUILDINGS_CATALOG.some((b) => b.key === key)
      ) {
        res.status(400).json({ error: 'Edifício do QG inválido.' });
        return;
      }
      const team = worldEngine.upgradeHQBuilding(req.user!.uid, key as HQBuildingKey);
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao melhorar edifício.' });
    }
  });

  app.post('/api/team/staff/hire', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { role } = req.body ?? {};
      if (role !== 'coachLevel' && role !== 'analystLevel' && role !== 'psychologistLevel') {
        res.status(400).json({ error: 'Cargo de comissão técnica inválido.' });
        return;
      }
      const team = worldEngine.hireStaff(req.user!.uid, role);
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar staff.' });
    }
  });

  app.post('/api/team/player/gear', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId, specId } = req.body ?? {};
      if (typeof playerId !== 'string' || typeof specId !== 'string' || !playerId || !specId) {
        res.status(400).json({ error: 'Jogador ou periférico inválido.' });
        return;
      }
      const result = worldEngine.buyPlayerGear(req.user!.uid, playerId, specId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao equipar periférico.' });
    }
  });

  app.post('/api/team/store/buy', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { itemId } = req.body ?? {};
      if (
        typeof itemId !== 'string' ||
        !CLUB_STORE_CATALOG.some((c) => c.id === itemId)
      ) {
        res.status(400).json({ error: 'Item da Loja do Clube inválido.' });
        return;
      }
      const result = worldEngine.buyClubUpgrade(req.user!.uid, itemId as ClubStoreItemId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao concluir compra na loja.' });
    }
  });

  app.post('/api/team/store/open-crate', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { crateId } = req.body ?? {};
      if (
        typeof crateId !== 'string' ||
        !GEAR_CRATE_CATALOG.some((c) => c.id === crateId)
      ) {
        res.status(400).json({ error: 'Caixa de equipamentos inválida.' });
        return;
      }
      const result = worldEngine.openGearCrate(req.user!.uid, crateId as GearCrateSpec['id']);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao abrir caixa de equipamentos.' });
    }
  });

  app.post('/api/team/inventory/equip', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { itemUid, playerId } = req.body ?? {};
      if (typeof itemUid !== 'string' || typeof playerId !== 'string' || !itemUid || !playerId) {
        res.status(400).json({ error: 'Equipamento ou atleta inválido.' });
        return;
      }
      const result = worldEngine.equipInventoryGear(req.user!.uid, itemUid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao equipar periférico do inventário.' });
    }
  });

  app.post('/api/team/inventory/sell', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { itemUid } = req.body ?? {};
      if (typeof itemUid !== 'string' || !itemUid) {
        res.status(400).json({ error: 'Equipamento inválido.' });
        return;
      }
      const result = worldEngine.sellInventoryGear(req.user!.uid, itemUid);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao vender periférico do inventário.' });
    }
  });

  app.post('/api/team/train', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const mode = req.body?.mode === 'bootcamp' ? 'bootcamp' : 'standard';
      const result = worldEngine.runTrainingSession(req.user!.uid, mode);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar treino.' });
    }
  });

  app.post('/api/market/buy', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (!playerId || typeof playerId !== 'string') {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.buyPlayer(req.user!.uid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na negociação.' });
    }
  });

  app.post('/api/market/sell', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId, mode } = req.body ?? {};
      if (!playerId || typeof playerId !== 'string') {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.sellOrReleasePlayer(
        req.user!.uid,
        playerId,
        mode === 'release' ? 'release' : 'sell'
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao negociar atleta.' });
    }
  });

  app.post('/api/academy/scout', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const tier = req.body?.tier === 'elite' ? 'elite' : 'standard';
      const team = worldEngine.scoutAcademy(req.user!.uid, tier);
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na prospecção.' });
    }
  });

  app.post('/api/academy/promote', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { prospectId } = req.body ?? {};
      if (!prospectId || typeof prospectId !== 'string') {
        res.status(400).json({ error: 'ID da promessa inválido.' });
        return;
      }
      const result = worldEngine.promoteAcademyProspect(req.user!.uid, prospectId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao promover jogador.' });
    }
  });

  app.post('/api/sponsors/sign', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { sponsorId } = req.body ?? {};
      if (!sponsorId || typeof sponsorId !== 'string') {
        res.status(400).json({ error: 'Patrocinador inválido.' });
        return;
      }
      const team = worldEngine.signSponsor(req.user!.uid, sponsorId);
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao assinar patrocínio.' });
    }
  });

  app.post('/api/sponsors/cancel', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { slot } = req.body ?? {};
      if (slot !== 'main' && slot !== 'peripherals' && slot !== 'agency' && slot !== 'local') {
        res.status(400).json({ error: 'Slot de patrocínio inválido.' });
        return;
      }
      const team = worldEngine.cancelSponsor(req.user!.uid, slot as SponsorSlot);
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao encerrar patrocínio.' });
    }
  });

  const VALID_FUNDING: ExpansionFundingSource[] = ['cash', 'president', 'investor', 'loan'];

  app.post('/api/club/offices/open', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { cityId, fundingSource } = req.body ?? {};
      if (typeof cityId !== 'string' || !CITIES_BY_ID[cityId]) {
        res.status(400).json({ error: 'Cidade internacional inválida.' });
        return;
      }
      const source: ExpansionFundingSource = VALID_FUNDING.includes(fundingSource)
        ? fundingSource
        : 'cash';
      const result = worldEngine.openInternationalOffice(req.user!.uid, cityId, source);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao abrir escritório internacional.' });
    }
  });

  app.post('/api/club/offices/close', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { cityId } = req.body ?? {};
      if (typeof cityId !== 'string' || !cityId) {
        res.status(400).json({ error: 'Cidade do escritório inválida.' });
        return;
      }
      const result = worldEngine.closeInternationalOffice(req.user!.uid, cityId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao encerrar escritório.' });
    }
  });

  app.post('/api/club/relocate', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { cityId, fundingSource } = req.body ?? {};
      if (typeof cityId !== 'string' || !CITIES_BY_ID[cityId]) {
        res.status(400).json({ error: 'Cidade-sede de destino inválida.' });
        return;
      }
      const source: ExpansionFundingSource = VALID_FUNDING.includes(fundingSource)
        ? fundingSource
        : 'cash';
      const result = worldEngine.relocateClubHq(req.user!.uid, cityId, source);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao mudar cidade-sede.' });
    }
  });

  app.post('/api/club/president/inject', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Valor de aporte presidencial inválido.' });
        return;
      }
      const result = worldEngine.injectPresidentFunds(req.user!.uid, amount);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro no aporte presidencial.' });
    }
  });

  app.post('/api/club/equity/sell', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const equityPct = Number(req.body?.equityPct);
      if (!Number.isFinite(equityPct) || equityPct < 10 || equityPct > 25) {
        res.status(400).json({ error: 'Porcentagem de participação inválida (10% a 25%).' });
        return;
      }
      const result = worldEngine.sellClubEquity(req.user!.uid, equityPct);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao vender participação.' });
    }
  });

  app.post('/api/club/equity/buyback', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { investorId } = req.body ?? {};
      if (typeof investorId !== 'string' || !investorId) {
        res.status(400).json({ error: 'Investidor inválido.' });
        return;
      }
      const result = worldEngine.buybackClubEquity(req.user!.uid, investorId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao recomprar participação.' });
    }
  });

  app.post('/api/club/naming-rights/sign', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { dealId } = req.body ?? {};
      if (typeof dealId !== 'string' || !dealId) {
        res.status(400).json({ error: 'Oferta de Naming Rights inválida.' });
        return;
      }
      const result = worldEngine.signNamingRights(req.user!.uid, dealId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao assinar Naming Rights.' });
    }
  });

  app.post('/api/club/loans/take', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Valor de empréstimo inválido.' });
        return;
      }
      const result = worldEngine.takeClubLoan(req.user!.uid, amount);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar empréstimo.' });
    }
  });

  app.post('/api/club/loans/repay', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { loanId } = req.body ?? {};
      if (typeof loanId !== 'string' || !loanId) {
        res.status(400).json({ error: 'Empréstimo inválido.' });
        return;
      }
      const result = worldEngine.repayClubLoan(req.user!.uid, loanId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao quitar empréstimo.' });
    }
  });

  app.post('/api/tournaments/join', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { tournamentId } = req.body ?? {};
      if (!tournamentId || typeof tournamentId !== 'string') {
        res.status(400).json({ error: 'Torneio inválido.' });
        return;
      }
      const tournament = worldEngine.joinUpcomingTournament(req.user!.uid, tournamentId);
      res.json({ tournament });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao inscrever equipe.' });
    }
  });

  app.post('/api/market/auction/bid', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { auctionId, amount } = req.body ?? {};
      const parsedAmount = Number(amount);
      if (!auctionId || typeof auctionId !== 'string' || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        res.status(400).json({ error: 'Leilão ou valor de lance inválido.' });
        return;
      }
      const auction = worldEngine.placeAuctionBid(req.user!.uid, auctionId, parsedAmount);
      res.json({ auction });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao registrar lance.' });
    }
  });

  app.post('/api/matches/scrim', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { targetTeamId, mapName } = req.body ?? {};
      const isLiveVeto = mapName === 'LIVE_VETO';
      const isOfficialMap =
        typeof mapName === 'string' && OFFICIAL_MAPS.includes(mapName as CSMap);
      if (
        !targetTeamId ||
        typeof targetTeamId !== 'string' ||
        (!isLiveVeto && !isOfficialMap)
      ) {
        res.status(400).json({ error: 'Equipe adversária ou mapa oficial inválido.' });
        return;
      }
      const match = worldEngine.challengeScrim(
        req.user!.uid,
        targetTeamId,
        (isLiveVeto ? 'LIVE_VETO' : mapName) as CSMap | 'LIVE_VETO'
      );
      res.json({ match });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao agendar Scrim.' });
    }
  });

  // ===================== JERSEY, DILEMMAS, CONTRACTS, BUYOUTS & LIVE VETO ROUTES =====================

  app.post('/api/team/jersey', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { pattern, primaryColor, secondaryColor, accentColor, collarColor, sponsorText } =
        req.body ?? {};
      if (
        typeof pattern !== 'string' ||
        typeof primaryColor !== 'string' ||
        typeof secondaryColor !== 'string' ||
        typeof accentColor !== 'string' ||
        typeof collarColor !== 'string'
      ) {
        res.status(400).json({ error: 'Parâmetros inválidos para a camisa do clube.' });
        return;
      }
      const result = worldEngine.updateTeamJersey(req.user!.uid, {
        pattern: pattern as JerseyPattern,
        primaryColor,
        secondaryColor,
        accentColor,
        collarColor,
        sponsorText: typeof sponsorText === 'string' ? sponsorText : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao salvar camisa.' });
    }
  });

  app.post('/api/team/dilemma/resolve', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { dilemmaId, choiceId } = req.body ?? {};
      if (
        typeof dilemmaId !== 'string' ||
        !dilemmaId.trim() ||
        typeof choiceId !== 'string' ||
        !choiceId.trim()
      ) {
        res.status(400).json({ error: 'Dilema ou opção inválida.' });
        return;
      }
      const result = worldEngine.resolveManagerDilemma(
        req.user!.uid,
        dilemmaId.trim(),
        choiceId.trim()
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao resolver dilema.' });
    }
  });

  app.post('/api/team/player/renew', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId, tier, buyoutClause } = req.body ?? {};
      if (
        typeof playerId !== 'string' ||
        !playerId.trim() ||
        (tier !== 'standard' && tier !== 'protected' && tier !== 'armored')
      ) {
        res.status(400).json({ error: 'Atleta ou plano de renovação inválido.' });
        return;
      }
      const result = worldEngine.renewPlayerContract(
        req.user!.uid,
        playerId.trim(),
        tier,
        buyoutClause !== undefined && buyoutClause !== '' ? Number(buyoutClause) : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao renovar contrato.' });
    }
  });

  app.post('/api/market/buyout', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (typeof playerId !== 'string' || !playerId.trim()) {
        res.status(400).json({ error: 'ID do atleta inválido.' });
        return;
      }
      const result = worldEngine.buyoutPlayer(req.user!.uid, playerId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao pagar multa rescisória.' });
    }
  });

  app.post('/api/matches/veto/action', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { matchId, mapName } = req.body ?? {};
      if (
        typeof matchId !== 'string' ||
        !matchId.trim() ||
        typeof mapName !== 'string' ||
        !OFFICIAL_MAPS.includes(mapName as CSMap)
      ) {
        res.status(400).json({ error: 'Partida ou mapa oficial inválido para Map Veto.' });
        return;
      }
      const result = worldEngine.submitLiveVetoAction(
        req.user!.uid,
        matchId.trim(),
        mapName as CSMap
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao registrar veto de mapa.' });
    }
  });

  // ===================== NOTIFICATIONS, INBOX & DAILY MISSIONS ROUTES =====================

  app.get('/api/notifications', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.getTeamNotifications(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao carregar avisos.' });
    }
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const notificationId =
        typeof req.body?.notificationId === 'string' && req.body.notificationId.trim()
          ? req.body.notificationId.trim()
          : undefined;
      const data = worldEngine.markNotificationsRead(req.user!.uid, notificationId);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao marcar aviso como lido.' });
    }
  });

  app.post('/api/notifications/clear', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.clearReadNotifications(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao limpar avisos.' });
    }
  });

  app.get('/api/messages', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.getInboxState(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao carregar caixa de mensagens.' });
    }
  });

  app.post('/api/messages/send', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { recipientTeamId, body } = req.body ?? {};
      if (typeof recipientTeamId !== 'string' || !recipientTeamId.trim()) {
        res.status(400).json({ error: 'Destinatário inválido.' });
        return;
      }
      if (typeof body !== 'string' || !body.trim()) {
        res.status(400).json({ error: 'Escreva uma mensagem válida.' });
        return;
      }
      const data = worldEngine.sendDirectMessage(req.user!.uid, recipientTeamId.trim(), body);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar mensagem.' });
    }
  });

  app.post('/api/messages/read', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { peerTeamId } = req.body ?? {};
      if (typeof peerTeamId !== 'string' || !peerTeamId.trim()) {
        res.status(400).json({ error: 'Conversa inválida.' });
        return;
      }
      const data = worldEngine.markMessagesRead(req.user!.uid, peerTeamId.trim());
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar leitura.' });
    }
  });

  app.get('/api/missions', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.getDailyActivity(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao carregar missões diárias.' });
    }
  });

  app.post('/api/missions/checkin', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.claimDailyCheckIn(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao fazer check-in diário.' });
    }
  });

  app.post('/api/missions/claim', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { missionId } = req.body ?? {};
      const validIds: DailyMissionMetric[] = ['train_once', 'win_official', 'club_action', 'play_matches'];
      if (typeof missionId !== 'string' || !validIds.includes(missionId as DailyMissionMetric)) {
        res.status(400).json({ error: 'Missão inválida.' });
        return;
      }
      const data = worldEngine.claimDailyMission(req.user!.uid, missionId as DailyMissionMetric);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao resgatar recompensa da missão.' });
    }
  });

  app.post('/api/missions/claim-all', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const data = worldEngine.claimAllDailyMissionsBonus(req.user!.uid);
      res.json(data);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao abrir baú diário.' });
    }
  });

  // ===================== ADMIN ROUTES (Strictly Authenticated & Email-Verified) =====================

  app.post('/api/admin/team/funds', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { teamId, amount, mode, announceInNews, note } = req.body ?? {};
      const parsedAmount = Number(amount);
      if (
        !teamId ||
        typeof teamId !== 'string' ||
        !Number.isFinite(parsedAmount) ||
        (mode !== 'add' && mode !== 'set')
      ) {
        res.status(400).json({ error: 'Parâmetros inválidos para envio de fundos.' });
        return;
      }
      const team = worldEngine.adminSendFunds({
        adminEmail: req.user!.email || 'admin',
        teamId,
        amount: parsedAmount,
        mode,
        announceInNews: Boolean(announceInNews),
        note: typeof note === 'string' ? note : undefined,
      });
      res.json({ team });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar fundos.' });
    }
  });

  app.post('/api/admin/team/update', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const {
        teamId,
        vrsPoints,
        division,
        chemistry,
        fanbase,
        healRoster,
        maxHq,
        maxStaff,
        maxGear,
        maxFanStore,
        maxArena,
        clearLoans,
        clearDilemma,
        renameName,
        renameTag,
        renameManager,
        releaseToAi,
        setAllMapMastery,
      } = req.body ?? {};
      if (!teamId || typeof teamId !== 'string') {
        res.status(400).json({ error: 'Equipe inválida.' });
        return;
      }
      const result = worldEngine.adminUpdateTeam({
        adminEmail: req.user!.email || 'admin',
        teamId,
        vrsPoints: vrsPoints !== undefined ? Number(vrsPoints) : undefined,
        division: division !== undefined ? Number(division) : undefined,
        chemistry: chemistry !== undefined ? Number(chemistry) : undefined,
        fanbase: fanbase !== undefined ? Number(fanbase) : undefined,
        healRoster: Boolean(healRoster),
        maxHq: Boolean(maxHq),
        maxStaff: Boolean(maxStaff),
        maxGear: Boolean(maxGear),
        maxFanStore: Boolean(maxFanStore),
        maxArena: Boolean(maxArena),
        clearLoans: Boolean(clearLoans),
        clearDilemma: Boolean(clearDilemma),
        renameName: typeof renameName === 'string' ? renameName : undefined,
        renameTag: typeof renameTag === 'string' ? renameTag : undefined,
        renameManager: typeof renameManager === 'string' ? renameManager : undefined,
        releaseToAi: Boolean(releaseToAi),
        setAllMapMastery: setAllMapMastery !== undefined ? Number(setAllMapMastery) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar equipe.' });
    }
  });

  app.post('/api/admin/player/update', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const {
        playerId,
        boostAllBy,
        heal,
        assignToTeamId,
        attributes,
        nickname,
        realName,
        role,
        age,
        potential,
        perks,
        personality,
        contractSeasonsLeft,
        buyoutClause,
        clearPreContract,
        forcePreContractTeamId,
      } = req.body ?? {};
      if (!playerId || typeof playerId !== 'string') {
        res.status(400).json({ error: 'Jogador inválido.' });
        return;
      }
      const player = worldEngine.adminUpdatePlayer({
        adminEmail: req.user!.email || 'admin',
        playerId,
        boostAllBy: boostAllBy !== undefined ? Number(boostAllBy) : undefined,
        heal: Boolean(heal),
        assignToTeamId:
          assignToTeamId === undefined
            ? undefined
            : assignToTeamId === null
            ? null
            : String(assignToTeamId),
        attributes: typeof attributes === 'object' && attributes !== null ? attributes : undefined,
        nickname: typeof nickname === 'string' ? nickname : undefined,
        realName: typeof realName === 'string' ? realName : undefined,
        role: typeof role === 'string' ? (role as PlayerRole) : undefined,
        age: age !== undefined ? Number(age) : undefined,
        potential: potential !== undefined ? Number(potential) : undefined,
        perks: Array.isArray(perks) ? (perks as PlayerPerkId[]) : undefined,
        personality: typeof personality === 'string' ? (personality as PlayerPersonality) : undefined,
        contractSeasonsLeft: contractSeasonsLeft !== undefined ? Number(contractSeasonsLeft) : undefined,
        buyoutClause: buyoutClause !== undefined ? Number(buyoutClause) : undefined,
        clearPreContract: Boolean(clearPreContract),
        forcePreContractTeamId:
          typeof forcePreContractTeamId === 'string' && forcePreContractTeamId.trim()
            ? forcePreContractTeamId.trim()
            : undefined,
      });
      res.json({ player });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar jogador.' });
    }
  });

  app.post('/api/admin/auction/create', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { baseOvr, role, startBid, durationMinutes, nickname } = req.body ?? {};
      const auction = worldEngine.adminCreateAuction({
        adminEmail: req.user!.email || 'admin',
        baseOvr: Number(baseOvr) || 86,
        role: (typeof role === 'string' ? role : 'AWPer') as PlayerRole,
        startBid: Number(startBid) || 65000,
        durationMinutes: Number(durationMinutes) || 15,
        nickname: typeof nickname === 'string' ? nickname : undefined,
      });
      res.json({ auction });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar leilão.' });
    }
  });

  app.post('/api/admin/tournament/spawn', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { tier, startNow } = req.body ?? {};
      if (
        tier !== 'Open' &&
        tier !== 'Contender' &&
        tier !== 'Brawl' &&
        tier !== 'Showdown' &&
        tier !== 'Premier' &&
        tier !== 'Regional' &&
        tier !== 'Masters' &&
        tier !== 'RMR' &&
        tier !== 'Major'
      ) {
        res.status(400).json({ error: 'Tier de campeonato inválido.' });
        return;
      }
      worldEngine.adminSpawnTournament(req.user!.email || 'admin', tier, Boolean(startNow));
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar campeonato.' });
    }
  });

  app.post('/api/admin/match/control', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { matchId, action } = req.body ?? {};
      if (
        !matchId ||
        typeof matchId !== 'string' ||
        (action !== 'start_now' && action !== 'advance_round' && action !== 'finish_now')
      ) {
        res.status(400).json({ error: 'Parâmetros inválidos para controle de partida.' });
        return;
      }
      const match = worldEngine.adminControlMatch(req.user!.email || 'admin', matchId, action);
      res.json({ match });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao controlar partida.' });
    }
  });

  app.post('/api/admin/world/action', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { action, payload } = req.body ?? {};
      if (
        action !== 'trigger_season_rollover' &&
        action !== 'spawn_free_agents' &&
        action !== 'heal_all_world' &&
        action !== 'publish_news' &&
        action !== 'reset_vrs_ranking'
      ) {
        res.status(400).json({ error: 'Ação administrativa inválida.' });
        return;
      }
      const result = worldEngine.adminWorldAction(
        req.user!.email || 'admin',
        action,
        typeof payload === 'object' && payload !== null ? payload : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na ação do mundo.' });
    }
  });

  app.post('/api/admin/messages/broadcast', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { targetTeamId, subject, body } = req.body ?? {};
      if (typeof targetTeamId !== 'string' || !targetTeamId.trim()) {
        res.status(400).json({ error: 'Destinatário inválido.' });
        return;
      }
      if (typeof subject !== 'string' || typeof body !== 'string') {
        res.status(400).json({ error: 'Informe assunto e corpo da mensagem.' });
        return;
      }
      const result = worldEngine.adminSendOfficialMail(
        req.user!.email || 'admin',
        targetTeamId.trim(),
        subject,
        body
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar correio oficial.' });
    }
  });

  app.post('/api/matches/timeout', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { matchId, newStance } = req.body ?? {};
      if (typeof matchId !== 'string' || !matchId) {
        res.status(400).json({ error: 'ID da partida inválido.' });
        return;
      }
      const result = worldEngine.callLiveMatchTimeout(
        req.user!.uid,
        matchId,
        typeof newStance === 'string' && newStance ? (newStance as PreMatchStance) : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao pedir Timeout Tático.' });
    }
  });

  app.post('/api/team/antistrat', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { targetTeamId } = req.body ?? {};
      if (typeof targetTeamId !== 'string' || !targetTeamId) {
        res.status(400).json({ error: 'Selecione um adversário válido para Anti-Strat.' });
        return;
      }
      const result = worldEngine.prepareAntiStrat(req.user!.uid, targetTeamId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao preparar Anti-Strat.' });
    }
  });

  app.post('/api/team/autopilot', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { autoLineupAndTactics, autoTransfers, autoUpgradesAndSponsors, autoRotateWhenOnline } = req.body ?? {};
      const result = worldEngine.updateOfflineAutopilotSettings(req.user!.uid, {
        autoLineupAndTactics: typeof autoLineupAndTactics === 'boolean' ? autoLineupAndTactics : undefined,
        autoTransfers: typeof autoTransfers === 'boolean' ? autoTransfers : undefined,
        autoUpgradesAndSponsors: typeof autoUpgradesAndSponsors === 'boolean' ? autoUpgradesAndSponsors : undefined,
        autoRotateWhenOnline: typeof autoRotateWhenOnline === 'boolean' ? autoRotateWhenOnline : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao configurar Piloto Automático IA.' });
    }
  });

  app.post('/api/market/loan/toggle', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (typeof playerId !== 'string' || !playerId) {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.togglePlayerLoanListing(req.user!.uid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar lista de empréstimo.' });
    }
  });

  app.post('/api/market/loan/borrow', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (typeof playerId !== 'string' || !playerId) {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.borrowLoanPlayer(req.user!.uid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar por empréstimo.' });
    }
  });

  app.post('/api/market/standin/hire', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { role } = req.body ?? {};
      const result = worldEngine.hireEmergencyStandIn(
        req.user!.uid,
        typeof role === 'string' ? (role as PlayerRole) : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar Stand-in de emergência.' });
    }
  });

  app.get('/api/club/ambassadors', (_req: Request, res: Response) => {
    res.json({ ambassadors: AMBASSADOR_CATALOG });
  });

  app.post('/api/club/ambassadors/sign', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { ambassadorId } = req.body ?? {};
      if (typeof ambassadorId !== 'string' || !ambassadorId) {
        res.status(400).json({ error: 'Embaixador inválido.' });
        return;
      }
      const result = worldEngine.signClubAmbassador(req.user!.uid, ambassadorId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar Embaixador.' });
    }
  });

  app.post('/api/club/ambassadors/release', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { ambassadorId } = req.body ?? {};
      if (typeof ambassadorId !== 'string' || !ambassadorId) {
        res.status(400).json({ error: 'Embaixador inválido.' });
        return;
      }
      const result = worldEngine.releaseClubAmbassador(req.user!.uid, ambassadorId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao encerrar contrato de Embaixador.' });
    }
  });

  app.get('/api/market/scout', optionalAuth, (req: AuthRequest, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const role = typeof req.query.role === 'string' ? req.query.role : undefined;
      const division = req.query.division ? Number(req.query.division) : undefined;
      const minOvr = req.query.minOvr ? Number(req.query.minOvr) : undefined;
      const players = worldEngine.scoutRivalPlayers(req.user?.uid ?? null, {
        q,
        role,
        division: Number.isFinite(division) ? division : undefined,
        minOvr: Number.isFinite(minOvr) ? minOvr : undefined,
      });
      res.json({ players });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao sondar atletas.' });
    }
  });

  app.post('/api/market/inquire', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (typeof playerId !== 'string' || !playerId) {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const report = worldEngine.inquirePlayer(req.user!.uid, playerId);
      res.json({ report });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao sondar jogador.' });
    }
  });

  app.post('/api/market/offer', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId, offeredFee } = req.body ?? {};
      const feeNum = Number(offeredFee);
      if (typeof playerId !== 'string' || !playerId || !Number.isFinite(feeNum) || feeNum <= 0) {
        res.status(400).json({ error: 'Informe um jogador e um valor de proposta válido.' });
        return;
      }
      const result = worldEngine.sendTransferOffer(req.user!.uid, playerId, feeNum);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar proposta.' });
    }
  });

  app.post('/api/market/offer/respond', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { offerId, action, counterFee } = req.body ?? {};
      if (
        typeof offerId !== 'string' ||
        !offerId ||
        (action !== 'accept' && action !== 'reject' && action !== 'counter')
      ) {
        res.status(400).json({ error: 'Parâmetros inválidos para responder proposta.' });
        return;
      }
      const parsedCounter = counterFee !== undefined ? Number(counterFee) : undefined;
      const result = worldEngine.respondTransferOffer(
        req.user!.uid,
        offerId,
        action,
        Number.isFinite(parsedCounter) ? parsedCounter : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao responder proposta.' });
    }
  });

  // Manager Career (Level, Reputation, Style & Club Switching)
  app.post('/api/career/style', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { styleBonus } = req.body ?? {};
      const allowed = ['Tático', 'Gestor Financeiro', 'Formador de Base', 'Caçador de Títulos', 'Estrategista LAN'];
      if (typeof styleBonus !== 'string' || !allowed.includes(styleBonus)) {
        res.status(400).json({ error: 'Estilo de manager inválido.' });
        return;
      }
      const result = worldEngine.setManagerStyle(req.user!.uid, styleBonus as any);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar estilo de carreira.' });
    }
  });

  app.post('/api/career/offers/request', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const result = worldEngine.requestManagerJobOffers(req.user!.uid);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao buscar propostas de carreira.' });
    }
  });

  app.post('/api/career/offers/respond', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { offerId, action } = req.body ?? {};
      if (typeof offerId !== 'string' || !offerId || (action !== 'accept' && action !== 'reject')) {
        res.status(400).json({ error: 'Parâmetros inválidos para responder convite de clube.' });
        return;
      }
      const result = worldEngine.respondManagerJobOffer(req.user!.uid, offerId, action);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao processar troca de clube.' });
    }
  });

  // Coaches Market
  app.post('/api/coaches/hire', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { coachId } = req.body ?? {};
      if (typeof coachId !== 'string' || !coachId) {
        res.status(400).json({ error: 'ID do técnico inválido.' });
        return;
      }
      const result = worldEngine.hireCoach(req.user!.uid, coachId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao contratar técnico.' });
    }
  });

  app.post('/api/coaches/fire', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const result = worldEngine.fireCoach(req.user!.uid);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao demitir técnico.' });
    }
  });

  // Pre-Contracts
  app.post('/api/market/pre-contract', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { playerId } = req.body ?? {};
      if (typeof playerId !== 'string' || !playerId) {
        res.status(400).json({ error: 'ID do jogador inválido.' });
        return;
      }
      const result = worldEngine.signPreContract(req.user!.uid, playerId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao assinar pré-contrato.' });
    }
  });

  // Club Fan Store (Sócio-Torcedor, Camisas, Bonés, Skins, Ingressos, Box & VIP)
  app.post('/api/club/fanstore/upgrade', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { productKey } = req.body ?? {};
      if (typeof productKey !== 'string' || !productKey) {
        res.status(400).json({ error: 'Produto da loja inválido.' });
        return;
      }
      const result = worldEngine.upgradeFanStoreProduct(req.user!.uid, productKey as any);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao evoluir produto da loja.' });
    }
  });

  app.post('/api/club/fanstore/price', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { priceTier } = req.body ?? {};
      if (priceTier !== 'acessivel' && priceTier !== 'padrao' && priceTier !== 'premium') {
        res.status(400).json({ error: 'Política de preço inválida.' });
        return;
      }
      const result = worldEngine.setFanStorePriceTier(req.user!.uid, priceTier);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao ajustar preço da loja.' });
    }
  });

  // ===================== V10 CLUB ROUTES: ARENAS, OFFICE UPGRADES & CITY RELIEF =====================

  app.post('/api/club/arena/rent', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { listingId } = req.body ?? {};
      if (typeof listingId !== 'string' || !listingId.trim()) {
        res.status(400).json({ error: 'Arena inválida.' });
        return;
      }
      const result = worldEngine.rentArena(req.user!.uid, listingId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao alugar arena.' });
    }
  });

  app.post('/api/club/arena/buy', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { listingId } = req.body ?? {};
      if (typeof listingId !== 'string' || !listingId.trim()) {
        res.status(400).json({ error: 'Arena inválida.' });
        return;
      }
      const result = worldEngine.buyArenaListing(req.user!.uid, listingId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao comprar arena.' });
    }
  });

  app.post('/api/club/arena/build', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { name, cityId } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 3) {
        res.status(400).json({ error: 'Informe um nome válido para o estádio.' });
        return;
      }
      const result = worldEngine.buildArenaFromScratch(
        req.user!.uid,
        name.trim(),
        typeof cityId === 'string' ? cityId.trim() : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao construir estádio.' });
    }
  });

  app.post('/api/club/arena/upgrade', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { moduleKey } = req.body ?? {};
      const validKeys: ArenaModuleKey[] = ['seating', 'stage', 'vip', 'merchMall', 'acoustics'];
      if (typeof moduleKey !== 'string' || !validKeys.includes(moduleKey as ArenaModuleKey)) {
        res.status(400).json({ error: 'Módulo de arena inválido.' });
        return;
      }
      const result = worldEngine.upgradeArenaModule(req.user!.uid, moduleKey as ArenaModuleKey);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao evoluir módulo da arena.' });
    }
  });

  app.post('/api/club/arena/toggle-rental', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const result = worldEngine.toggleArenaRental(req.user!.uid);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao alterar disponibilidade de aluguel.' });
    }
  });

  app.post('/api/club/office/upgrade', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { cityId } = req.body ?? {};
      if (typeof cityId !== 'string' || !cityId.trim()) {
        res.status(400).json({ error: 'Cidade do escritório inválida.' });
        return;
      }
      const result = worldEngine.upgradeInternationalOffice(req.user!.uid, cityId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao evoluir escritório internacional.' });
    }
  });

  app.post('/api/city/relief', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const { cityId, amount } = req.body ?? {};
      if (typeof cityId !== 'string' || !cityId.trim() || !Number.isFinite(Number(amount))) {
        res.status(400).json({ error: 'Cidade ou valor de fomento inválido.' });
        return;
      }
      const result = worldEngine.investCityRelief(req.user!.uid, cityId.trim(), Number(amount));
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao investir em fomento local.' });
    }
  });

  // ===================== V10 SUPER ADMIN ROUTES =====================

  app.get('/api/admin/backup/export', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const payload = worldEngine.adminExportWorldBackup(req.user!.email || 'admin');
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="apexcs-world-backup-s${payload.seasonNumber}-${Date.now()}.json"`
      );
      res.send(JSON.stringify(payload));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao exportar backup.' });
    }
  });

  app.post(
    '/api/admin/backup/restore',
    express.json({ limit: '25mb' }),
    requireAuth,
    requireAdmin,
    (req: AuthRequest, res: Response) => {
      try {
        const result = worldEngine.adminRestoreWorldBackup(req.user!.email || 'admin', req.body);
        res.json(result);
      } catch (err: unknown) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao restaurar backup.' });
      }
    }
  );

  app.post('/api/admin/world/config', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { roundDurationMs, manualRosterLock, solidarityAdd } = req.body ?? {};
      const result = worldEngine.adminSetWorldConfig(req.user!.email || 'admin', {
        roundDurationMs: roundDurationMs !== undefined ? Number(roundDurationMs) : undefined,
        manualRosterLock:
          manualRosterLock === undefined
            ? undefined
            : manualRosterLock === null
            ? null
            : Boolean(manualRosterLock),
        solidarityAdd: solidarityAdd !== undefined ? Number(solidarityAdd) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar configuração global.' });
    }
  });

  app.post('/api/admin/meta/set', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { metaId } = req.body ?? {};
      if (typeof metaId !== 'string' || !metaId.trim()) {
        res.status(400).json({ error: 'Meta de armas inválido.' });
        return;
      }
      const result = worldEngine.adminSetDailyWeaponMeta(req.user!.email || 'admin', metaId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao trocar meta de armas.' });
    }
  });

  app.post('/api/admin/event/set', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { eventId } = req.body ?? {};
      const result = worldEngine.adminSetGlobalEvent(
        req.user!.email || 'admin',
        typeof eventId === 'string' && eventId.trim() ? (eventId.trim() as GlobalCircuitEventId) : null
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao definir evento global.' });
    }
  });

  app.post('/api/admin/city/crisis', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { cityId, action, severity, reason, economyIndex, hypeIndex } = req.body ?? {};
      if (
        typeof cityId !== 'string' ||
        !cityId.trim() ||
        (action !== 'trigger' && action !== 'resolve' && action !== 'boom')
      ) {
        res.status(400).json({ error: 'Cidade ou ação econômica inválida.' });
        return;
      }
      const result = worldEngine.adminManageCityCrisis(req.user!.email || 'admin', {
        cityId: cityId.trim(),
        action,
        severity: severity !== undefined ? Number(severity) : undefined,
        reason: typeof reason === 'string' ? reason : undefined,
        economyIndex: economyIndex !== undefined ? Number(economyIndex) : undefined,
        hypeIndex: hypeIndex !== undefined ? Number(hypeIndex) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao gerenciar economia da cidade.' });
    }
  });

  app.post('/api/admin/manager/update', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { teamId, level, reputation, xpAdd, styleBonus, sendOfferFromTeamId } = req.body ?? {};
      if (typeof teamId !== 'string' || !teamId.trim()) {
        res.status(400).json({ error: 'Clube inválido.' });
        return;
      }
      const result = worldEngine.adminUpdateManagerCareer(req.user!.email || 'admin', {
        teamId: teamId.trim(),
        level: level !== undefined ? Number(level) : undefined,
        reputation: reputation !== undefined ? Number(reputation) : undefined,
        xpAdd: xpAdd !== undefined ? Number(xpAdd) : undefined,
        styleBonus: typeof styleBonus === 'string' && styleBonus ? (styleBonus as ManagerStyleBonus) : undefined,
        sendOfferFromTeamId:
          typeof sendOfferFromTeamId === 'string' && sendOfferFromTeamId.trim()
            ? sendOfferFromTeamId.trim()
            : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar carreira de manager.' });
    }
  });

  app.post('/api/admin/coach/manage', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { action, teamId, coachId, name, nationality, rating, specialty } = req.body ?? {};
      if (action !== 'create_and_assign' && action !== 'assign' && action !== 'release') {
        res.status(400).json({ error: 'Ação inválida para técnico.' });
        return;
      }
      const result = worldEngine.adminManageCoach(req.user!.email || 'admin', {
        action,
        teamId: typeof teamId === 'string' && teamId.trim() ? teamId.trim() : undefined,
        coachId: typeof coachId === 'string' && coachId.trim() ? coachId.trim() : undefined,
        name: typeof name === 'string' ? name : undefined,
        nationality: typeof nationality === 'string' ? nationality : undefined,
        rating: rating !== undefined ? Number(rating) : undefined,
        specialty: typeof specialty === 'string' && specialty ? (specialty as CoachSpecialty) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao gerenciar técnico.' });
    }
  });

  app.get('/api/admin/player/random-identity', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    const nat = typeof req.query.nationality === 'string' ? req.query.nationality : undefined;
    res.json(worldEngine.adminGenerateRandomPlayerIdentity(nat));
  });

  app.post('/api/admin/player/create', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const {
        nickname,
        realName,
        nationality,
        role,
        age,
        potential,
        attributes,
        baseOvr,
        perks,
        personality,
        destination,
        teamId,
        auctionStartBid,
        auctionDurationMinutes,
        buyoutClause,
      } = req.body ?? {};
      if (destination !== 'free_agent' && destination !== 'team' && destination !== 'auction') {
        res.status(400).json({ error: 'Destino inválido (free_agent, team ou auction).' });
        return;
      }
      const result = worldEngine.adminCreateCustomPlayer(req.user!.email || 'admin', {
        nickname: typeof nickname === 'string' ? nickname : undefined,
        realName: typeof realName === 'string' ? realName : undefined,
        nationality: typeof nationality === 'string' ? nationality : undefined,
        role: (typeof role === 'string' ? role : 'AWPer') as PlayerRole,
        age: age !== undefined ? Number(age) : undefined,
        potential: potential !== undefined ? Number(potential) : undefined,
        attributes: typeof attributes === 'object' && attributes !== null ? attributes : undefined,
        baseOvr: baseOvr !== undefined ? Number(baseOvr) : undefined,
        perks: Array.isArray(perks) ? (perks as PlayerPerkId[]) : undefined,
        personality: typeof personality === 'string' && personality ? (personality as PlayerPersonality) : undefined,
        destination,
        teamId: typeof teamId === 'string' && teamId.trim() ? teamId.trim() : undefined,
        auctionStartBid: auctionStartBid !== undefined ? Number(auctionStartBid) : undefined,
        auctionDurationMinutes: auctionDurationMinutes !== undefined ? Number(auctionDurationMinutes) : undefined,
        buyoutClause: buyoutClause !== undefined && buyoutClause !== '' ? Number(buyoutClause) : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar jogador customizado.' });
    }
  });

  app.post('/api/admin/auction/spawn-pack90', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { buyoutClause } = req.body ?? {};
      const result = worldEngine.adminSpawnPack90Auctions(
        req.user!.email || 'admin',
        buyoutClause !== undefined && buyoutClause !== '' ? Number(buyoutClause) : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao lançar leilão 90+.' });
    }
  });

  app.post('/api/admin/showmatch/create', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { teamAId, teamBId, format, isLanStage, mapName, label } = req.body ?? {};
      if (typeof teamAId !== 'string' || typeof teamBId !== 'string' || !teamAId || !teamBId) {
        res.status(400).json({ error: 'Selecione dois clubes para o Showmatch.' });
        return;
      }
      const result = worldEngine.adminCreateShowmatch(req.user!.email || 'admin', {
        teamAId,
        teamBId,
        format: format === 'MD3' ? 'MD3' : 'MD1',
        isLanStage: Boolean(isLanStage),
        mapName: typeof mapName === 'string' ? (mapName as CSMap) : undefined,
        label: typeof label === 'string' ? label : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar Showmatch.' });
    }
  });

  app.post('/api/admin/tournament/cancel', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { tournamentId } = req.body ?? {};
      if (typeof tournamentId !== 'string' || !tournamentId.trim()) {
        res.status(400).json({ error: 'Torneio inválido.' });
        return;
      }
      const result = worldEngine.adminCancelTournament(req.user!.email || 'admin', tournamentId.trim());
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao cancelar torneio.' });
    }
  });

  app.post('/api/admin/match/wo', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { matchId, winnerTeamId } = req.body ?? {};
      if (typeof matchId !== 'string' || typeof winnerTeamId !== 'string' || !matchId || !winnerTeamId) {
        res.status(400).json({ error: 'Informe a partida e o clube vencedor do W.O.' });
        return;
      }
      const result = worldEngine.adminAwardMatchWO(req.user!.email || 'admin', matchId, winnerTeamId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao declarar W.O.' });
    }
  });

  app.post('/api/admin/fanstore/boom', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const result = worldEngine.adminTriggerGlobalSalesBoom(req.user!.email || 'admin');
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao disparar boom de vendas.' });
    }
  });

  app.post('/api/admin/company/create', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { name, tag, sector, hqCityId, officeCityIds, presidentName, presidentStyle, cash, level, accentColor } =
        req.body ?? {};
      if (typeof name !== 'string' || typeof tag !== 'string' || typeof hqCityId !== 'string') {
        res.status(400).json({ error: 'Preencha nome, sigla e cidade-sede da empresa.' });
        return;
      }
      const result = worldEngine.adminCreateCompany(req.user!.email || 'admin', {
        name,
        tag,
        sector: typeof sector === 'string' ? sector : 'Esports & Holding Global',
        hqCityId,
        officeCityIds: Array.isArray(officeCityIds) ? officeCityIds.map(String) : [],
        presidentName: typeof presidentName === 'string' ? presidentName : 'Presidente Executivo',
        presidentStyle: (typeof presidentStyle === 'string' ? presidentStyle : 'Agressivo') as CompanyPresidentStyle,
        cash: Number(cash) || 1_500_000,
        level: level !== undefined ? Number(level) : 2,
        accentColor: typeof accentColor === 'string' ? accentColor : '#10b981',
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar empresa.' });
    }
  });

  app.post('/api/admin/company/manage', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { companyId, cashDelta, upgradeLevel, triggerRound } = req.body ?? {};
      if (typeof companyId !== 'string' || !companyId.trim()) {
        res.status(400).json({ error: 'Empresa inválida.' });
        return;
      }
      const result = worldEngine.adminManageCompany(req.user!.email || 'admin', {
        companyId: companyId.trim(),
        cashDelta: cashDelta !== undefined ? Number(cashDelta) : undefined,
        upgradeLevel: Boolean(upgradeLevel),
        triggerRound: Boolean(triggerRound),
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao gerenciar empresa.' });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  // Vite middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.error('Production build not found in ./dist. Run "npm run build" before starting in production.');
    }
    app.use(
      express.static(distPath, {
        maxAge: '1h',
        index: false,
      })
    );
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Build de produção não encontrado. Execute "npm run build".');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const server = app.listen(port, host, () => {
    console.log(`ApexCS Manager 24/7 Server running on http://${host}:${port} (${isProd ? 'production' : 'development'})`);
  });

  realtimeHub.attach(server, (ownerUid) => worldEngine.findTeamIdByOwnerUid(ownerUid));

  let shuttingDown = false;
  const handleShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}. Saving world state and shutting down...`);
    realtimeHub.close();
    worldEngine.flushAndStop();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
