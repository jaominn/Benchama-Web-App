import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Keep error handling quiet in production UI without exposing internal stack traces
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="benchama-backdrop min-h-dvh w-full flex items-center justify-center p-6">
        <div className="benchama-card w-full max-w-[380px] p-6 text-center space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-[20px] font-bold text-[#1e293b]">
              เกิดข้อผิดพลาดชั่วคราว
            </h1>
            <p className="text-[13.5px] text-[#64748b] leading-relaxed">
              ระบบไม่สามารถแสดงผลหน้านี้ได้ชั่วคราว กรุณาแตะปุ่มด้านล่างเพื่อโหลดแอปใหม่อีกครั้ง
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReload}
            className="benchama-primary-btn w-full h-11 text-[14.5px] font-bold cursor-pointer"
          >
            โหลดแอปใหม่
          </button>
        </div>
      </main>
    );
  }
}
