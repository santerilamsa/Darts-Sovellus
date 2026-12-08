/** @file Catches rendering errors so a single broken view does not leave the whole app blank. */

import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Näyttää virhesivun tyhjän ruudun sijaan, jos jokin näkymä kaatuu renderöinnissä. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        data-testid="error-boundary"
        className="min-h-screen flex items-center justify-center bg-ink p-6 text-center"
      >
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-bold text-chalk">Jokin meni pieleen / Something went wrong</h1>
          <p className="text-sm text-stone-400">
            Sovellus kohtasi odottamattoman virheen. Pelitietosi on tallessa. Lataa sivu uudelleen.
            <br />
            The app hit an unexpected error. Your data is safe. Please reload the page.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-3 rounded-lg bg-chalk text-ink font-semibold text-sm"
          >
            Lataa uudelleen / Reload
          </button>
        </div>
      </div>
    );
  }
}
