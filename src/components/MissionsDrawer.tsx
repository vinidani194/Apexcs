import React, { useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import {
  DAILY_CHECKIN_REWARDS,
  DailyMissionMetric,
  PeripheralSpec,
  TeamDailyActivityState,
} from '../types/game.ts';
import { Gift, CheckCircle2, Flame, X, ChevronRight, Award } from 'lucide-react';

interface MissionsDrawerProps {
  open: boolean;
  onClose: () => void;
  activity: TeamDailyActivityState | null;
  onSyncActivity: (activity: TeamDailyActivityState, claimableCount: number) => void;
  onRefreshWorld: () => void;
  onNavigateTab: (tab: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market') => void;
}

function getMsUntilBrtMidnight(nowMs: number): number {
  const shifted = new Date(nowMs - 3 * 3600 * 1000);
  const nextMidnightUtc = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnightUtc + 3 * 3600 * 1000 - nowMs);
}

function formatResetCountdown(ms: number): string {
  const hours = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}h ${pad(mins)}m`;
}

export const MissionsDrawer: React.FC<MissionsDrawerProps> = ({
  open,
  onClose,
  activity,
  onSyncActivity,
  onRefreshWorld,
  onNavigateTab,
}) => {
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch('/api/missions');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao carregar missões diárias.');
        if (active && data.activity) {
          onSyncActivity(data.activity, data.claimableCount ?? 0);
        }
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar missões.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, onSyncActivity]);

  const handleCheckIn = async () => {
    setBusyKey('checkin');
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/missions/checkin', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha no check-in diário.');
      onSyncActivity(data.activity, data.claimableCount ?? 0);
      const gearSpec = data.bonusGearSpec as PeripheralSpec | null;
      setFeedback(
        gearSpec
          ? `Check-in Dia ${data.reward.day} resgatado! ${data.reward.bonusText} · Drop ganho: ${gearSpec.name} (${gearSpec.rarity}) enviado ao inventário!`
          : `Check-in Dia ${data.reward.day} resgatado! ${data.reward.bonusText}.`
      );
      onRefreshWorld();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro no check-in.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimMission = async (missionId: DailyMissionMetric) => {
    setBusyKey(missionId);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/missions/claim', {
        method: 'POST',
        body: JSON.stringify({ missionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao resgatar missão.');
      onSyncActivity(data.activity, data.claimableCount ?? 0);
      setFeedback(`Recompensa resgatada: ${data.mission.title} (${data.mission.rewardSummary}).`);
      onRefreshWorld();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao resgatar recompensa.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimAll = async () => {
    setBusyKey('claim_all');
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch('/api/missions/claim-all', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao abrir Baú Diário.');
      onSyncActivity(data.activity, data.claimableCount ?? 0);
      setFeedback(
        `Baú de Atividade Diária aberto! ${data.activity.allCompletedRewardSummary} creditados ao clube.`
      );
      onRefreshWorld();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao abrir baú.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMissionQuickJump = (missionId: DailyMissionMetric) => {
    onClose();
    if (missionId === 'train_once' || missionId === 'club_action') {
      onNavigateTab('team');
    } else {
      onNavigateTab('live');
    }
  };

  if (!open) return null;

  const resetLabel = formatResetCountdown(getMsUntilBrtMidnight(Date.now()));
  const completedCount = activity
    ? activity.missions.filter((m) => m.progress >= m.target).length
    : 0;
  const allDone = Boolean(activity && completedCount === activity.missions.length);
  const nextCheckInDay = activity
    ? activity.checkedInToday
      ? activity.checkInStreak
      : activity.checkInStreak >= 7
      ? 1
      : activity.checkInStreak + 1
    : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="Missões Diárias e Recompensa de Atividade"
        className="relative z-10 w-full max-w-3xl max-h-[88vh] bg-[#0F141E] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0C1018] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="font-display text-xl font-bold text-white tracking-wide truncate">
                Missões Diárias & Atividade
              </h2>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
              Reinicia às 00:00 BRT · Próximo reset em {resetLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar missões diárias"
            className="w-9 h-9 flex items-center justify-center rounded border border-slate-800 bg-[#121722] text-slate-300 hover:text-white hover:border-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 bg-rose-950/60 border border-rose-800 rounded text-xs text-rose-200">
              {error}
            </div>
          )}
          {feedback && (
            <div className="px-3.5 py-2.5 bg-emerald-950/60 border border-emerald-700/60 rounded text-xs text-emerald-200">
              {feedback}
            </div>
          )}

          {loading && !activity ? (
            <div className="space-y-4">
              <div className="h-36 bg-[#121722] border border-slate-800 rounded animate-pulse" />
              <div className="h-56 bg-[#121722] border border-slate-800 rounded animate-pulse" />
            </div>
          ) : activity ? (
            <>
              {/* 1. Daily Check-in Streak (7 Days) */}
              <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                      <h3 className="font-display text-base font-bold text-white tracking-wide">
                        Check-in Diário · Sequência de 7 Dias
                      </h3>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                      Sequência atual: {activity.checkInStreak}/7 dias · Total acumulado: {activity.totalCheckIns} check-ins
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={activity.checkedInToday || busyKey === 'checkin'}
                    onClick={handleCheckIn}
                    className={`px-4 py-2 min-h-[40px] text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activity.checkedInToday
                        ? 'bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 cursor-default'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {activity.checkedInToday
                      ? 'Check-in de hoje confirmado'
                      : busyKey === 'checkin'
                      ? 'Resgatando...'
                      : `Resgatar Dia ${nextCheckInDay}`}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
                  {DAILY_CHECKIN_REWARDS.map((rew) => {
                    const claimed = rew.day <= activity.checkInStreak;
                    const isTodayTarget = !activity.checkedInToday && rew.day === nextCheckInDay;
                    return (
                      <div
                        key={rew.day}
                        className={`p-3 space-y-1 text-xs ${
                          isTodayTarget
                            ? 'bg-amber-500/10'
                            : claimed
                            ? 'bg-emerald-950/20'
                            : 'bg-transparent'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[11px]">
                          <span
                            className={
                              isTodayTarget
                                ? 'text-amber-400 font-semibold'
                                : claimed
                                ? 'text-emerald-400 font-semibold'
                                : 'text-slate-400'
                            }
                          >
                            {rew.label}
                          </span>
                          {claimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="font-mono tabular-nums font-bold text-white">
                          +${(rew.cash / 1000).toFixed(0)}k
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug">
                          {rew.day === 7
                            ? '+5% Moral · Caixa Normal'
                            : rew.moraleDelta
                            ? `+${rew.moraleDelta}% Moral`
                            : rew.fatigueDelta
                            ? `${rew.fatigueDelta}% Fadiga`
                            : rew.chemistryDelta
                            ? `+${rew.chemistryDelta}% Entros.`
                            : rew.mapMasteryDelta
                            ? '+1 Maestria'
                            : 'Bônus de caixa'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 2. Daily Missions List */}
              <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-white tracking-wide">
                    Missões do Dia
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {completedCount}/{activity.missions.length} concluídas
                  </span>
                </div>

                <div className="divide-y divide-slate-800/80">
                  {activity.missions.map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                    const ready = m.progress >= m.target && !m.claimed;
                    return (
                      <div
                        key={m.id}
                        className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-white">{m.title}</span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="text-xs font-mono text-emerald-400">
                              {m.rewardSummary}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{m.description}</p>
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-1.5 bg-[#0B0E14] rounded overflow-hidden border border-slate-800/80">
                              <div
                                className={`h-full transition-all ${
                                  m.claimed
                                    ? 'bg-emerald-500'
                                    : ready
                                    ? 'bg-amber-400'
                                    : 'bg-sky-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-slate-300 w-10 text-right shrink-0">
                              {m.progress}/{m.target}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {m.claimed ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              Resgatada
                            </span>
                          ) : ready ? (
                            <button
                              type="button"
                              disabled={busyKey === m.id}
                              onClick={() => handleClaimMission(m.id)}
                              className="px-4 py-2 min-h-[38px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {busyKey === m.id ? 'Resgatando...' : 'Resgatar'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMissionQuickJump(m.id)}
                              className="px-3 py-2 min-h-[38px] bg-[#0B0E14] hover:bg-[#171E2C] border border-slate-800 text-slate-300 hover:text-white text-xs rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <span>Ir fazer</span>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* All-4 Daily Completion Bonus Chest */}
                <div className="px-4 py-4 border-t border-slate-800 bg-[#0D131E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Award className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        Baú de Atividade Diária (4/4 Missões)
                      </div>
                      <div className="text-xs font-mono text-emerald-400 mt-0.5">
                        {activity.allCompletedRewardSummary}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!allDone || activity.allCompletedClaimed || busyKey === 'claim_all'}
                    onClick={handleClaimAll}
                    className={`px-4 py-2 min-h-[40px] text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                      activity.allCompletedClaimed
                        ? 'bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 cursor-default'
                        : allDone
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                        : 'bg-[#121722] border border-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {activity.allCompletedClaimed
                      ? 'Baú resgatado hoje'
                      : allDone
                      ? busyKey === 'claim_all'
                        ? 'Abrindo...'
                        : 'Abrir Baú Diário'
                      : `Faltam ${activity.missions.length - completedCount}`}
                  </button>
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
