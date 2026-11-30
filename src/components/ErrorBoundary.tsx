import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Errore imprevisto durante il caricamento.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 shrink-0 text-rose-700 mt-0.5" />
              <div>
                <h1 className="font-display text-lg font-bold text-slate-900">
                  Si è verificato un problema imprevisto
                </h1>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Puoi ricaricare la pagina per ripristinare lo spazio di lavoro.
                </p>
              </div>
            </div>
            {this.state.errorMessage && (
              <pre className="max-h-32 overflow-auto rounded-lg bg-slate-100 p-2.5 text-[11px] text-slate-700">
                {this.state.errorMessage}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Ricarica applicazione</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
