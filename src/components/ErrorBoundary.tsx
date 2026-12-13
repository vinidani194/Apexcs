import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Erro inesperado na aplicação.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#151C28] border border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="text-2xl font-display font-bold text-amber-400">
              Falha de Execução Detectada
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ocorreu um erro ao sincronizar os dados da sessão. Recarregue a página para reconectar ao servidor 24/7.
            </p>
            <pre className="text-xs font-mono bg-[#0B0E14] border border-slate-800 p-3 rounded text-rose-300 overflow-x-auto">
              {this.state.message}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold bg-amber-500 text-slate-950 rounded hover:bg-amber-400 transition-colors"
            >
              Recarregar Painel
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
