import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Неизвестная ошибка приложения',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#070914] p-6 text-[#f4f7ff]">
          <div className="neon-card max-w-lg rounded-2xl p-6 text-center">
            <h1 className="font-editorial mb-2 text-2xl font-bold text-[#ff6b8b]">
              Произошла ошибка соединения
            </h1>
            <p className="mb-4 text-sm text-[#ced8f2]">
              Не удалось выполнить операцию с базой данных или интерфейсом. Попробуйте
              обновить страницу.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="neon-btn-primary min-h-[44px] rounded-lg px-5 py-2.5 text-sm font-semibold"
            >
              Перезагрузить страницу
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
