import { Component } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred while rendering CineMatch.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07070d] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-rose-500/30 bg-[#10111c] p-8 text-center space-y-4 shadow-2xl">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
              <AlertTriangle size={22} />
            </span>
            <h1 className="font-display text-2xl font-bold text-white">
              Something went wrong
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.href = "/";
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl accent-gradient px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 transition cursor-pointer"
            >
              <RotateCcw size={14} />
              Reload CineMatch
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
