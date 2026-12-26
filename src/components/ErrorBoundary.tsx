import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  resetKey?: string;
  onGoHome?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('View ErrorBoundary caught:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="glass-card card-tone--coral-red stack-md" role="alert">
        <div className="row" style={{ gap: 10 }}>
          <span className="card-accent-icon">
            <AlertTriangle size={19} />
          </span>
          <div>
            <h2 className="title-md">Something went wrong in this tab</h2>
            <p className="text-xs secondary">{this.state.message}</p>
          </div>
        </div>
        <div className="row-wrap">
          <button type="button" className="btn btn--ghost btn--sm" onClick={this.handleRetry}>
            <RefreshCw size={14} /> Retry
          </button>
          {this.props.onGoHome && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              style={{ width: 'auto' }}
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onGoHome?.();
              }}
            >
              <Home size={14} /> Go Home
            </button>
          )}
        </div>
      </div>
    );
  }
}
