import React, { useState } from 'react';
import { ManagerDilemma } from '../types/game.ts';
import { authFetch } from '../lib/firebase.ts';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';

interface DilemmaModalProps {
  dilemma: ManagerDilemma;
  teamCash: number;
  onResolved: () => void;
  onClose: () => void;
}

export const DilemmaModal: React.FC<DilemmaModalProps> = ({
  dilemma,
  teamCash,
  onResolved,
  onClose,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolvedOutcome, setResolvedOutcome] = useState<{
    chosenLabel: string;
    effectPreview: string;
  } | null>(null);

  const handleChoose = async (choiceId: string) => {
    setBusyId(choiceId);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/team/dilemma/resolve', {
        method: 'POST',
        body: JSON.stringify({ dilemmaId: dilemma.id, choiceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao registrar decisão.');
      setResolvedOutcome({
        chosenLabel: data.chosenLabel,
        effectPreview: data.effectPreview,
      });
      onResolved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar decisão.');
    } finally {
      setBusyId(null);
    }
  };

  const isInvestor = dilemma.category === 'Investidor';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-[#121722] border border-slate-800 rounded-lg overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0F141D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className={`w-4 h-4 shrink-0 ${isInvestor ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div className="min-w-0">
              <div className={`text-[11px] font-mono font-semibold ${isInvestor ? 'text-emerald-400' : 'text-amber-400'}`}>
                BASTIDORES DO CLUBE · {dilemma.category.toUpperCase()}
              </div>
              <h2 className="text-lg font-display font-bold text-white truncate">
                {dilemma.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar evento de bastidores"
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {resolvedOutcome ? (
            <div className="bg-[#0B0E14] border border-emerald-600/50 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                DECISÃO APLICADA AO CLUBE
              </div>
              <div className="text-base font-semibold text-white">
                {resolvedOutcome.chosenLabel}
              </div>
              <div className="text-xs font-mono text-emerald-300">
                Impacto: {resolvedOutcome.effectPreview}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  Voltar ao Clube
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-200 leading-relaxed bg-[#0B0E14] border border-slate-800 rounded-lg p-4">
                {dilemma.description}
              </p>

              {errorMsg && (
                <div className="bg-rose-950/60 border border-rose-700/60 rounded px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                {dilemma.choices.map((choice) => {
                  const needsCash = choice.cashDelta && choice.cashDelta < 0 ? Math.abs(choice.cashDelta) : 0;
                  const canAfford = needsCash === 0 || teamCash >= needsCash;
                  const isSubmitting = busyId === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={busyId !== null || !canAfford}
                      onClick={() => handleChoose(choice.id)}
                      className="w-full text-left bg-[#0B0E14] hover:bg-[#161E2E] disabled:opacity-50 border border-slate-800 hover:border-amber-500/60 rounded-lg p-4 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-white">
                          {isSubmitting ? 'Aplicando decisão...' : choice.label}
                        </span>
                        {!canAfford && (
                          <span className="text-[11px] font-mono text-rose-400 whitespace-nowrap shrink-0">
                            Caixa insuficiente
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-amber-400/95">
                        {choice.effectPreview}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-1">
                <span>Caixa atual: ${teamCash.toLocaleString('pt-BR')}</span>
                <span>Decisão irreversível</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
