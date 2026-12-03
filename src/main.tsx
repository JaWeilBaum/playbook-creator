import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { session } from './state/app';
import './index.css';

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
