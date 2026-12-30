import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installCustomCursors} from './game/cursors';
import {RootErrorBoundary} from './components/RootErrorBoundary';

try {
  installCustomCursors();
} catch {
  // Fallback cleanly to OS cursors if document style mutation is restricted
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  );
}
