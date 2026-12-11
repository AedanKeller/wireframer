import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initPersistence } from './storage/persistence';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
initPersistence()
  .catch((e) => console.error('Storage unavailable; working in memory only.', e))
  .finally(() => root.render(<App />));
