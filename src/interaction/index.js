import * as THREE from 'three';
import { PART_IDS } from '../model/parts.js';
import { fill, getBoneLabels, getPart, getProject, t, onLocaleChange } from '../content/index.js';
import { createPoses } from './poses.js';
import { createAssembly } from './assembly.js';
import { createCallouts } from './callouts.js';
import { computeView } from './focus.js';
import { createHatch } from './hatch.js';
import { createProjectObjects } from './objects.js';
import { createReveal } from './reveal.js';
import { createPicker } from './picker.js';
import { createAnnouncer } from '../ui/announcer.js';

/** Wires the interaction state to the 3D scene (Phase 6). The store is the
 *  only thing that decides; everything here just follows it. */
export function createInteraction({ stage, registry, store, camera, outline, onPoseEvent, doc = document }) {
  const poses = createPoses(stage, registry, { onEvent: onPoseEvent });
  const assembly = createAssembly(stage, registry);
  const callouts = createCallouts(stage, doc);
  const announce = createAnnouncer(doc);
  let brainProgress = null;
  const hatch = createHatch(stage, registry, { onProgress: (p) => { brainProgress = p < 1 ? p : null; render(store.get()); } });
  // Skeleton reveal (F-05): re-render when a section finishes opening, for its bone labels.
  const reveal = createReveal(stage, registry, { onChange: () => render(store.get()) });

  // Where each part's center is now, and where it ends up when selected.
  const restCenters = new Map();
  for (const [id, part] of registry.parts) {
    const box = new THREE.Box3().setFromObject(part.object);
    restCenters.set(id, part.object.worldToLocal(box.getCenter(new THREE.Vector3())));
  }
  const FALLBACK_CENTER = new THREE.Vector3(0, 1, 0);
  const currentCenter = (id) => {
    const part = registry.parts.get(id);
    return part ? part.object.localToWorld(restCenters.get(id).clone()) : FALLBACK_CENTER.clone();
  };
  // The idle turntable turns the whole model (DEC-053); a part's view is where it
  // ends up once the figure faces front again, so undo that turn.
  const UP = new THREE.Vector3(0, 1, 0);
  const unspin = (p) => p.applyAxisAngle(UP, -registry.root.rotation.y);
  const selectedCenter = (id) => {
    const part = registry.parts.get(id);
    const exploded = poses.explodedPosition(id);
    const parentWorld = part.object.parent.matrixWorld;
    const local = restCenters.get(id).clone().applyQuaternion(part.rest.quaternion).multiply(part.rest.scale);
    return unspin(exploded ? exploded.clone().add(local).applyMatrix4(parentWorld) : currentCenter(id));
  };
  const centers = Object.fromEntries([...registry.parts.keys()].map((id) => [id, () => selectedCenter(id)]));

  const objects = createProjectObjects(stage, {
    tokens: stage.tokens,
    handPosition: () => {
      const arm = registry.parts.get('rightArm');
      const box = new THREE.Box3().setFromObject(arm.object);
      const offset = poses.explodedPosition('rightArm').sub(arm.object.position);
      return unspin(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + 0.04, (box.min.z + box.max.z) / 2)).add(offset);
    },
  });

  const meshesOf = (id) => {
    const out = [];
    const add = (o) => o?.traverse((m) => m.isMesh && out.push(m));
    // The open brain is highlighted by its own soft glow instead (DEC-058): an outline
    // shaped from the simple brain would show through the detailed one as blue streaks.
    if (id === 'brain' && hatch.isOpen) return out;
    // An opened part has no outline either (F-05): the pieces and bones speak for themselves.
    if (reveal.isRevealed(id)) return out;
    add(registry.parts.get(id)?.object);
    if (id === 'brain') registry.shell.forEach(add);
    return out;
  };

  const calloutFor = (id, extra = {}) => {
    if (!registry.parts.has(id)) return null; // a part missing from the model has no callout
    const part = getPart(id);
    return { key: id, anchor: () => currentCenter(id), number: part.number, name: t(`parts.${id}.label`), ...extra };
  };

  let lastFocusKey = '';
  function render(state, prev, action) {
    poses.apply(state);

    // Outline: what the pointer is on, plus what is selected.
    const outlined = new Set();
    if (state.hovered) outlined.add(state.hovered);
    if (state.mode === 'selected') outlined.add(state.selected);
    const meshes = [...outlined].flatMap(meshesOf);
    if (state.project) meshes.push(...objects.meshesOf(state.project));
    if (hoveredProject) meshes.push(...objects.meshesOf(hoveredProject));
    outline.set(meshes);

    // Callouts.
    let list = [];
    if (state.mode === 'exploded') list = PART_IDS.filter((id) => registry.parts.has(id)).map((id) => calloutFor(id));
    else {
      if (state.mode === 'selected') list.push(calloutFor(state.selected, state.selected === 'brain' && brainProgress != null ? { name: fill(t('hints.brainLoading'), { p: Math.round(brainProgress * 100) }) } : {}));
      if (state.hovered && state.hovered !== state.selected) {
        list.push(calloutFor(state.hovered));
      }
    }
    // Bone labels once the selected part has fully opened (F-05): the bone's name, then
    // something about Hicham (DEC-087); the first three on phones.
    // (Not while a project is open or hovered: then the project's own callout leads.)
    if (state.mode === 'selected' && reveal.isOpen(state.selected) && !state.project && !hoveredProject) {
      // The short list on phones, held either way (narrow, or short like a phone on its side).
      for (const label of getBoneLabels(state.selected, { phone: stage.size.width < 768 || stage.size.height < 500 })) {
        const node = reveal.labelAnchor(state.selected, label.anchor);
        const section = state.selected;
        if (node) list.push({ key: `bone:${label.anchor}`, anchor: () => node.getWorldPosition(new THREE.Vector3()), prefix: t(`bones.names.${label.name}`), name: t(`bones.texts.${section}.${label.anchor}`), variant: 'bone', clear: () => reveal.bonesBox(section) });
      }
    }
    if (state.selected === 'rightArm' && (state.project || hoveredProject)) {
      const id = hoveredProject ?? state.project;
      list.push({ key: `project:${id}`, anchor: () => objects.anchorOf(id) ?? currentCenter('rightArm'), name: getProject(id)?.name ?? id, side: -1 });
    }
    callouts.set(list.filter(Boolean));

    // Assembly line and readout for the selected arm or leg.
    if (state.mode === 'selected') assembly.show(state.selected); else assembly.hide();
    callouts.setReadout(state.mode === 'selected' ? assembly.readout : null);

    hatch.set(state.mode === 'selected' && state.selected === 'brain');
    const switching = !!prev && prev.mode === 'selected' && state.mode === 'selected' && prev.selected !== state.selected;
    reveal.set(state.mode === 'selected' ? state.selected : null, { switching });
    if (state.mode === 'selected' && state.selected === 'rightArm') objects.show(state.project, hoveredProject);
    else objects.hide();

    // Camera: only when the focus changes (not on hover).
    const focusKey = `${state.mode}:${state.selected}`;
    camera.setOverview?.(state.mode === 'overview');
    if (focusKey !== lastFocusKey) {
      lastFocusKey = focusKey;
      camera.setView(computeView(state, centers, stage.size.width, stage.size.height, { cover }));
    } else if (action?.type === 'reset') {
      camera.reset(); // "Reset view" in the overview undoes any rotation or zoom
    }

    doc.body.classList.toggle('is-exploded', state.mode === 'exploded');
    stage.renderer.domElement.style.cursor = state.hovered || hoveredProject ? 'pointer' : '';

    if (prev && (prev.mode !== state.mode || prev.selected !== state.selected || prev.project !== state.project)) {
      if (state.project) announce(fill(t('a11y.project'), { name: getProject(state.project)?.name ?? '' }));
      else if (state.mode === 'selected') announce(fill(t('a11y.opened'), { label: t(`parts.${state.selected}.label`), title: t(`parts.${state.selected}.title`) }));
      else if (state.mode === 'exploded') announce(t('a11y.exploded'));
      else announce(t('a11y.overview'));
    }
  }

  let hoveredProject = null;
  createPicker(stage, () => [registry.root, objects.group], {
    onHover(hit) {
      const project = hit?.project ?? null;
      if (project !== hoveredProject) { hoveredProject = project; render(store.get()); }
      store.dispatch({ type: 'hover', part: hit?.part ?? null });
    },
    onTap(hit, pointerType) {
      const state = store.get();
      if (hit?.project) { store.dispatch({ type: 'openProject', project: hit.project }); return; }
      if (pointerType !== 'touch') {
        if (hit?.part) store.dispatch({ type: 'select', part: hit.part });
        return;
      }
      // Touch opens a part with one tap, like a click (DEC-047; it replaced the
      // preview tap of REQ-036). Tapping empty space while a part is open closes it.
      store.dispatch({ type: 'hover', part: null });
      if (hit?.part) store.dispatch({ type: 'select', part: hit.part });
      else if (state.mode !== 'overview') store.dispatch({ type: 'back' });
    },
  });

  // On phones the panel card covers the bottom of the screen; reframe when its height changes (DEC-046).
  let cover = 0;
  const setCover = (px) => {
    const next = Math.max(0, Math.round(px));
    if (Math.abs(next - cover) < 2) return;
    cover = next;
    if (store.get().mode === 'selected') { lastFocusKey = ''; render(store.get()); }
  };

  store.subscribe(render);
  onLocaleChange(() => render(store.get())); // callout labels in the new language (DEC-071)
  stage.onResize(() => { lastFocusKey = ''; render(store.get()); });
  render(store.get());
  return { poses, hatch, objects, reveal, render, setCover };
}
