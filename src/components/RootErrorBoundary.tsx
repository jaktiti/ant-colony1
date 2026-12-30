import React from 'react';

interface RootErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erreur inattendue au démarrage du jeu.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Ant Colony] Top-level render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070504] text-amber-100 font-mono">
          <div className="df-panel max-w-md w-full rounded-xl p-6 flex flex-col gap-4">
            <h1 className="font-display text-lg font-bold uppercase tracking-wider text-amber-200">
              Incident au chargement
            </h1>
            <p className="text-xs text-stone-300 leading-relaxed break-words">
              Une erreur empêche l’affichage normal d’Ant Colony ({this.state.message}).
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="df-hud-btn px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="df-hud-btn df-hud-btn-gold px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Recharger
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
