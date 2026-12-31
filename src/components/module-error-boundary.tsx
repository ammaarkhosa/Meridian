"use client";

import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

type ModuleErrorBoundaryProps = {
  moduleName: string;
  children: ReactNode;
};

type ModuleErrorBoundaryState = {
  hasError: boolean;
};

/**
 * Isolates runtime or malformed-data faults inside an operational module so the
 * workspace shell, navigation, and Global Search stay interactive with one-click recovery.
 */
export class ModuleErrorBoundary extends Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  state: ModuleErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ModuleErrorBoundaryState {
    return {
      hasError: true,
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally avoid logging raw PII or payloads to browser console in production.
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="rounded-xl border border-destructive/30 bg-card p-6 text-center shadow-xs"
        >
          <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangleIcon className="size-5" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-foreground">
            {this.props.moduleName} could not be displayed
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            Try opening this view again. If that fails, reload the page to fetch fresh data.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <Button size="sm" variant="outline" onClick={this.handleReset}>
              <RotateCcwIcon />
              Retry view
            </Button>
            <Button size="sm" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
