import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

class ApplicationErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('ECO VISION AI render failure:', error, info);
    this.setState({ componentStack: info.componentStack || '' });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        color: '#e6efe8',
        background: '#08110d',
        fontFamily: 'DM Sans, sans-serif'
      }}>
        <section role="alert" style={{
          maxWidth: '560px',
          padding: '24px',
          border: '1px solid #5b4038',
          borderRadius: '12px',
          background: '#18201b'
        }}>
          <h1 style={{ fontSize: '18px', margin: '0 0 10px' }}>The application could not render</h1>
          <p style={{ fontSize: '13px', lineHeight: 1.6 }}>
            An unexpected application error occurred. Reload the page; if it continues, check the browser console for diagnostic details. The 3D view has its own recovery and 2D fallback.
          </p>
          <details style={{ marginTop: '12px', color: '#cad8ce' }}>
            <summary style={{ cursor: 'pointer', fontSize: '12px' }}>Technical details</summary>
            <pre style={{
              maxHeight: '240px',
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              fontSize: '11px',
              lineHeight: 1.5
            }}>
              {String(this.state.error?.stack || this.state.error)}
              {this.state.componentStack}
            </pre>
          </details>
          <button type="button" onClick={() => window.location.reload()} style={{
            marginTop: '8px',
            padding: '9px 12px',
            color: '#dff1e4',
            background: '#21412d',
            border: '1px solid #4b7357',
            borderRadius: '7px',
            cursor: 'pointer'
          }}>
            Reload application
          </button>
        </section>
      </main>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ApplicationErrorBoundary>
      <App />
    </ApplicationErrorBoundary>
  </React.StrictMode>
);
