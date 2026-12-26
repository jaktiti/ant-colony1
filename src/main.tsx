import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installCustomCursors} from './game/cursors';

installCustomCursors();

createRoot(document.getElementById('root')!).render(<App />);
