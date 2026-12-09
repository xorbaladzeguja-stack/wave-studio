import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-full flex flex-col items-center justify-center gap-3 bg-[#0a0a0e] text-[#f2f0fa] p-6 text-center">
          <p className="text-sm font-semibold">დაფიქსირდა მოულოდნელი შეცდომა</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#00f0ff] text-[#08080c] text-xs font-bold"
          >
            აღდგენა
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
