import './storage/egressGuard';
import './utils/polyfills';
import './utils/deploymentBridge';
import {createRoot} from 'react-dom/client';
import { Suspense, lazy } from 'react';
const App = lazy(() => import('./App.tsx'));
const NeonRecovery = lazy(() => import('./components/NeonRecoveryDashboard').then(m=>({default:m.NeonRecoveryDashboard})));
const recoveryMode = new URLSearchParams(window.location.search).get('neon_recovery') === '1';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import '@fontsource/tinos/700.css';
import './journalConverter/components/ArticleProcessingBanner.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Suspense fallback={<div className='zain-page-loader'>Menyiapkan layanan ZAIN.NET...</div>}>
      {recoveryMode ? <NeonRecovery /> : <App />}
    </Suspense>
  </ErrorBoundary>
);
