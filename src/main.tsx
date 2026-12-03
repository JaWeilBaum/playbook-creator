import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { session } from './state/app';
import './index.css';
import './legacy.css';
import './style.css';

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
