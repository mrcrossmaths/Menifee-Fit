import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected render error",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
          <div className="bg-white max-w-md w-full rounded-2xl shadow-lg p-6 space-y-3 border border-red-200">
            <h2 className="text-lg font-bold text-red-700">Something went wrong</h2>
            <p className="text-xs font-mono bg-red-50 text-red-800 p-3 rounded-lg break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2 rounded-lg bg-[#0f4c81] text-white font-semibold text-sm"
            >
              Reload Menifee-Fit
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
