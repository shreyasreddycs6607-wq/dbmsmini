import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('React Error:', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '2rem', fontFamily: 'monospace', background: '#fff1f0', minHeight: '100vh' }}>
          <h2 style={{ color: '#c0392b', fontSize: '1.2rem', marginBottom: '1rem' }}>
            ⚠️ Application Error
          </h2>
          <pre style={{
            background: '#fff', border: '1px solid #fca5a5', padding: '1rem',
            borderRadius: '8px', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            fontSize: '0.85rem', lineHeight: '1.5'
          }}>
            {this.state.error.toString()}
            {'\n\n'}
            {this.state.error.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
