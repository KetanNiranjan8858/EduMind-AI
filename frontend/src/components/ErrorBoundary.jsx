import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) console.error("EduMind Application Render Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4EFE6] text-[#1C1917] flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E6DFD3] shadow-[0_4px_24px_rgba(40,30,20,0.06)] p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#173F3D] text-white flex items-center justify-center text-xl font-bold">
              !
            </div>
            <h2 role="alert" className="text-lg font-bold text-[#1C1917]">
              We couldn’t display this page
            </h2>
            <p className="text-xs text-[#78716C] leading-relaxed">
              Try reloading the page. If the problem continues, return home and send us an enquiry.
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2 px-3 bg-[#FAF7F2] hover:bg-[#F2EAE0] text-[#1C1917] font-semibold text-xs rounded-xl border border-[#E6DFD3] transition-colors"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => window.location.replace('/')}
                className="flex-1 py-2 px-3 bg-[#173F3D] hover:bg-[#102B2A] text-white font-semibold text-xs rounded-xl transition-colors shadow-sm"
              >
                Back to home
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
