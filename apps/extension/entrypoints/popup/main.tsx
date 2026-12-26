import { createRoot } from 'react-dom/client';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);

document.addEventListener('keydown', event => {
  if (event.key === 'Tab') document.documentElement.classList.add('keyboard');
}, true);
document.addEventListener('pointerdown', () => document.documentElement.classList.remove('keyboard'), true);
