import './desktop/setup';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {MotionConfig} from 'motion/react';
import App from './App.tsx';
import {UpdateBanner} from './desktop/UpdateBanner';
import {startUpdateChecks} from './desktop/update';
import {FeedbackProvider} from './components/ui/Feedback';
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-500.css';
import '@fontsource/playfair-display/latin-600.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/playfair-display/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/dancing-script/latin-600.css';
import '@fontsource/dancing-script/latin-700.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/sacramento/latin-400.css';
import './index.css';

startUpdateChecks();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      {/* Honour the OS "reduce motion" setting for every page/tab transition */}
      <MotionConfig reducedMotion="user">
        <FeedbackProvider>
          <App />
          <UpdateBanner />
        </FeedbackProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
);
