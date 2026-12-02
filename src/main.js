import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
import '@fontsource/dm-mono/400.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';

import { renderChrome } from './ui/chrome.js';
import { createStage } from './scene/stage.js';

renderChrome();
const stage = createStage(document.getElementById('stage'));

// Dev-only handle for debugging in the browser console.
if (import.meta.env.DEV) window.__stage = stage;
