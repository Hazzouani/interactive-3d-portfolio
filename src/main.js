import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
import '@fontsource/dm-mono/400.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/screens.css';
import './styles/interaction.css';
import './styles/panel.css';
import './styles/flat.css';

import { renderChrome } from './ui/chrome.js';
import { createLoadingScreen } from './ui/loading.js';
import { showFallback } from './ui/fallback.js';
import { showTemporaryBadge } from './ui/badge.js';
import { connectNav } from './ui/nav.js';
import { createToolbar } from './ui/toolbar.js';
import { createPanel } from './ui/panel.js';
import { createHints } from './ui/hints.js';
import { hasWebGL } from './utils/webgl.js';
import { param } from './utils/params.js';
import { pickQuality, readEnvironment, watchPerformance, QUALITY } from './scene/quality.js';
import { createStage } from './scene/stage.js';
import { createControls } from './scene/controls.js';
import { addContactShadow } from './scene/shadows.js';
import { loadModel, MODEL_URLS } from './model/loader.js';
import { registerParts } from './model/parts.js';
import { applyMaterials } from './model/materials.js';
import { createOutline } from './scene/outline.js';
import { createStore } from './app/state.js';
import { connectRouter } from './app/router.js';
import { connectKeyboard } from './app/keyboard.js';
import { createInteraction } from './interaction/index.js';

async function start() {
  const { nav } = renderChrome();
  if (!hasWebGL()) { showFallback('no-webgl'); return; }

  const { level: quality, reason } = pickQuality(readEnvironment(param('quality')));
  let stage;
  try {
    stage = createStage(document.getElementById('stage'), quality);
  } catch (error) {
    console.error(error);
    showFallback('no-webgl');
    return;
  }

  // On a slow connection the visitor can switch to the 2D version (User Flow §1).
  let switchedTo2D = false;
  const loading = createLoadingScreen({
    onChoose2D: () => { switchedTo2D = true; loading.remove(); stage.dispose(); showFallback('chosen'); },
    slowAfter: Number(param('slow')) || 12000,
  });
  let gltf;
  try {
    // Dev test switch: ?delay=<ms> simulates a slow connection.
    if (Number(param('delay')) > 0) await new Promise((resolve) => setTimeout(resolve, Number(param('delay'))));
    const url = param('model') === 'missing' ? `${import.meta.env.BASE_URL}models/does-not-exist.glb` : MODEL_URLS.body;
    gltf = await loadModel(url, (p) => loading.progress(p));
  } catch (error) {
    if (switchedTo2D) return;
    console.error(error);
    loading.remove();
    stage.dispose();
    showFallback('load-error');
    return;
  }
  if (switchedTo2D) return;

  const model = gltf.scene;
  // Dev test switch: ?drop=torso removes a part, to check the site copes with an incomplete model.
  if (param('drop')) model.getObjectByName(param('drop'))?.removeFromParent();
  const registry = registerParts(model);
  if (registry.missing.length) console.warn('[model] missing parts:', registry.missing.join(', '));
  applyMaterials(registry, { tokens: stage.tokens, quality });
  stage.scene.add(model);
  addContactShadow(stage, model, quality);
  const camera = createControls(stage);
  if (registry.temporary) showTemporaryBadge();

  // Phase 6: interaction. Phase 7: the UI around it. Both follow the one store.
  const store = createStore();
  const outline = createOutline(stage);
  const interaction = createInteraction({ stage, registry, store, camera, outline });
  connectNav(nav, store);
  createToolbar(store);
  const panel = createPanel(store);
  connectKeyboard(store);
  connectRouter(store).start(); // a deep link opens its state straight away (DEC-026)

  loading.done();
  createHints(store);
  stage.invalidate();

  // Drop to the low quality level if the device turns out to be slow (DEC-015).
  if (quality.name === 'high') {
    watchPerformance(stage, (median) => {
      console.info(`[quality] median GPU frame ${median.toFixed(1)} ms — switching to low`);
      stage.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY.low.maxPixelRatio));
    });
  }

  if (import.meta.env.DEV) window.__app = { stage, registry, camera, quality, reason, store, interaction, outline, panel };
}

start();
