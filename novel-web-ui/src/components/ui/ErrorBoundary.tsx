/**
 * 错误边界组件
 * 捕获子组件的运行时错误，提供友好的降级UI
 */
import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * React 错误边界组件
 * 
 * @example
 * <ErrorBoundary>
 *   <App />
 * </ErrorBoundary>
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Caught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      // 使用自定义 fallback 或默认错误UI
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="w-full h-screen bg-[#1a110a] flex items-center justify-center font-serif">
          <div className="max-w-md bg-[#2c1a12] border-4 border-[#8b5e3c] rounded-xl p-8 shadow-2xl text-center">
            {/* 蒸汽朋克风格的错误图标 */}
            <div className="relative w-24 h-24 mx-auto mb-6">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#b45309] to-[#7f1d1d] shadow-[inset_0_2px_8px_black,0_0_20px_rgba(185,28,28,0.6)]" />
              <AlertTriangle
                className="absolute inset-0 m-auto text-[#fcd34d] animate-pulse"
                size={48}
              />
            </div>

            <h1 className="text-2xl font-bold text-[#d97706] mb-4 tracking-wider">
              SYSTEM MALFUNCTION
            </h1>

            <p className="text-[#deb887] text-sm mb-2 font-mono">
              The machinery has encountered an issue.
            </p>

            {this.state.error && (
              <div className="bg-[#0f0a05] border border-[#451a03] rounded p-3 mb-6 text-left">
                <p className="text-xs text-[#78350f] font-mono break-all">
                  {this.state.error.message}
                </p>
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="px-6 py-3 bg-gradient-to-b from-[#b45309] to-[#78350f] text-[#fcd34d] font-bold rounded border-2 border-[#451a03] shadow-[0_4px_0_#451a03,0_8px_10px_black] hover:brightness-110 active:translate-y-1 active:shadow-[0_2px_0_#451a03,0_4px_5px_black] transition-all"
            >
              RESET SYSTEM
            </button>

            <p className="text-xs text-[#78350f] mt-6 opacity-70">
              Error Code: {Date.now().toString(36).toUpperCase()}
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
