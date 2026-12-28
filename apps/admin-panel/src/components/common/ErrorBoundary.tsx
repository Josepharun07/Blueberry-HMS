import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logger } from '../../lib/logging/logger';
import { CrashPage } from '../../pages/ErrorPages';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error(
      `React Error: ${error.message}`,
      error,
      'ErrorBoundary'
    );
    console.error('Error details:', errorInfo);
  }

  render() {
    if (this.state.hasError) return <CrashPage />;

    return this.props.children;
  }
}
