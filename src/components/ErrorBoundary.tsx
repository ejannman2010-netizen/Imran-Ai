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
    return { hasError: true, message: error?.message || 'Ralat aplikasi berlaku.' };
  }

  componentDidCatch(error: Error) {
    console.error('IMRAN AI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] p-6 text-center text-zinc-100">
          <h1 className="text-xl font-semibold text-white">Maaf, berlaku ralat sementara</h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
          >
            Muat Semula Aplikasi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
