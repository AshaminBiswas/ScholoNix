"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface PlatformTabErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface PlatformTabErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Isolates runtime errors inside individual Company Admin tabs so a single
 * faulty widget or API shape never crashes the entire platform admin shell.
 */
export class PlatformTabErrorBoundary extends React.Component<
  PlatformTabErrorBoundaryProps,
  PlatformTabErrorBoundaryState
> {
  constructor(props: PlatformTabErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): PlatformTabErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering error in this module.",
    };
  }

  override componentDidUpdate(prevProps: PlatformTabErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 text-[#0F172A] shadow-xs dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-[#F8FAFC]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <h2 className="text-sm font-extrabold">This module encountered a temporary error</h2>
              <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                {this.state.errorMessage}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Other Company Admin tabs remain fully operational. You can retry loading this section or switch tabs safely.
              </p>
              <button
                type="button"
                onClick={this.handleRetry}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#6815F5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5811D4]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Module
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
