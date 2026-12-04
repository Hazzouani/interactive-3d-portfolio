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
import { initLocale } from './app/locale.js';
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
import { hashToState } from './app/router.js';
import { createIntro, INTRO_DELAY_MS } from './scene/intro.js';
import { createIdleMotion } from './scene/idle.js';
import { createCursorLight } from './scene/cursorLight.js';
import { createSound, poseSound } from './audio/sound.js';
import { createSoundToggle } from './ui/soundToggle.js';
import { prefersReducedMotion } from './animation/tween.js';

async function start() {
  if (param('motion') === 'reduce') document.documentElement.classList.add('reduce-motion');
  document.body.classList.add('is-entering');
  initLocale(); // before any text is drawn (DEC-071)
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
    // Dev test switch: ?loadtime=<ms> changes how long the head takes to draw (0 = only the real download).
    minDuration: param('loadtime') != null ? Number(param('loadtime')) : undefined,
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
  const shadow = addContactShadow(stage, model, quality);
  const camera = createControls(stage);
  if (registry.temporary) showTemporaryBadge();

  // Phase 6: interaction. Phase 7: the UI around it. Both follow the one store.
  const sound = createSound();
  const store = createStore();
  const outline = createOutline(stage);
  const interaction = createInteraction({ stage, registry, store, camera, outline, onPoseEvent: (name) => { const s = poseSound(name, store.get()); if (s) sound.play(s); } });
  connectNav(nav, store);
  createToolbar(store);
  const panel = createPanel(store, { onCover: interaction.setCover });
  createSoundToggle(sound);
  connectKeyboard(store);
  const deepLink = hashToState(location.hash).mode !== 'overview';
  connectRouter(store).start(); // a deep link opens its state straight away (DEC-026)
  stage.invalidate();

  // Phase 8 (DEC-039): the loading screen becomes the start screen, then the intro.
  const page = [document.querySelector('.skip-link'), document.getElementById('stage'), document.querySelector('.chrome')].filter(Boolean);
  for (const el of page) el.inert = true;
  const enter = () => {
    document.body.classList.remove('is-entering');
    for (const el of page) el.inert = false;
    createHints(store);
    createIdleMotion(stage, model, store, { zoomedIn: camera.zoomedIn });
    createCursorLight(stage);
    // The skeleton (F-05) downloads once the visitor is in, never in the first load.
    setTimeout(() => interaction.reveal.preload(), 1500);
  };
  if (deepLink) {
    // A deep link goes straight to its state: no start screen, no intro.
    loading.leave().then(enter);
  } else {
    const intro = createIntro(stage, registry);
    intro.prepare();
    loading.ready({
      onEnter: (soundOn) => {
        sound.setEnabled(soundOn);
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          window.removeEventListener('keydown', skipKey, true);
          window.removeEventListener('pointerdown', finish, true);
          intro.skip();
          loading.remove();
          enter();
        };
        // A click, Esc or any key skips the intro (User Flow §1).
        const skipKey = (e) => {
          if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          finish();
        };
        if (prefersReducedMotion()) { intro.skip(); loading.leave(300).then(finish); return; }
        window.addEventListener('keydown', skipKey, true);
        window.addEventListener('pointerdown', finish, true);
        Promise.all([
          loading.handoff(intro.headRect()),
          intro.play({ delay: INTRO_DELAY_MS, onLock: () => sound.play('lock') }),
        ]).then(finish, finish); // a skip cancels the handoff animation; that's fine
      },
    });
  }

  // Drop to the low quality level if the device turns out to be slow (DEC-015):
  // the low pixel ratio and the blob shadow instead of the shadow map (T11.4).
  // Antialiasing can't change after start; it costs little at the lower pixel ratio.
  const toLowQuality = (median) => {
    console.info(`[quality] median GPU frame ${median.toFixed(1)} ms — switching to low`);
    stage.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY.low.maxPixelRatio));
    shadow.toBlob();
    stage.invalidate();
  };
  if (quality.name === 'high') watchPerformance(stage, toLowQuality);

  if (import.meta.env.DEV) window.__app = { stage, registry, camera, quality, reason, store, interaction, outline, panel, sound, model, toLowQuality };
}

start();
