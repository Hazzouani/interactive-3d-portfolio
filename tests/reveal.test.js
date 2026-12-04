import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { panelMotion, placePanel, pieceProgress, sectionLength, REVEAL } from '../src/interaction/reveal.js';
import { spreadLabels } from '../src/interaction/callouts.js';
import { getBoneLabels, getParts, t, setLocale, validateContent } from '../src/content/index.js';

const close = (a, b) => a.toArray().every((v, i) => Math.abs(v - b.toArray()[i]) < 1e-9);

describe('panelMotion (F-05): opening data from the model, Blender axes to three.js', () => {
  it('turns a slide into an offset: Blender (x, y, z) = three (x, z, -y)', () => {
    const m = panelMotion({ panel_dir: [0, -1, 0], panel_dist: 0.05 });
    expect(m.kind).toBe('slide');
    expect(close(m.offset, new THREE.Vector3(0, 0, 0.05))).toBe(true);
  });

  it('turns a hinge into a pivot, an axis and an angle in radians', () => {
    const m = panelMotion({ panel_hinge: [0, 0.15, 0], panel_axis: [0, 0, 1], panel_angle: 35 });
    expect(m.kind).toBe('hinge');
    expect(close(m.pivot, new THREE.Vector3(0, 0, -0.15))).toBe(true);
    expect(close(m.axis, new THREE.Vector3(0, 1, 0))).toBe(true);
    expect(m.angle).toBeCloseTo((35 * Math.PI) / 180);
  });

  it('is null for anything without opening data', () => {
    expect(panelMotion({})).toBeNull();
  });
});

describe('placePanel (F-05): always from the stored rest pose, never added up', () => {
  const rest = { position: new THREE.Vector3(1, 2, 3), quaternion: new THREE.Quaternion() };

  it('slides by openness and lands exactly back on rest at 0, however often', () => {
    const o = new THREE.Object3D();
    const m = panelMotion({ panel_dir: [1, 0, 0], panel_dist: 0.045 });
    for (let i = 0; i < 50; i++) { placePanel(o, rest, m, 1); placePanel(o, rest, m, 0.37); }
    placePanel(o, rest, m, 1);
    expect(o.position.x).toBeCloseTo(1.045);
    placePanel(o, rest, m, 0);
    expect(close(o.position, rest.position)).toBe(true);
  });

  it('swings about the hinge: the hinge point itself stays put', () => {
    const o = new THREE.Object3D();
    const atHinge = { position: new THREE.Vector3(0, 0, -0.15), quaternion: new THREE.Quaternion() };
    const m = panelMotion({ panel_hinge: [0, 0.15, 0], panel_axis: [0, 0, 1], panel_angle: 35 });
    placePanel(o, atHinge, m, 1);
    expect(close(o.position, atHinge.position)).toBe(true);
    expect(o.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo((35 * Math.PI) / 180);
    placePanel(o, atHinge, m, 0);
    expect(o.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  });
});

describe('pieceProgress (F-05): pieces open one after another', () => {
  it('starts each piece STAGGER_MS after the previous one', () => {
    expect(pieceProgress(0, 0)).toBe(0);
    expect(pieceProgress(REVEAL.PIECE_MS, 0)).toBe(1);
    expect(pieceProgress(REVEAL.STAGGER_MS, 1)).toBe(0);
    expect(pieceProgress(REVEAL.STAGGER_MS + REVEAL.PIECE_MS / 2, 1)).toBeCloseTo(0.5);
  });

  it('a section is open once its last piece is', () => {
    const length = sectionLength(5);
    expect(length).toBe(5 * REVEAL.STAGGER_MS + REVEAL.PIECE_MS);
    expect(pieceProgress(length, 5)).toBe(1);
  });
});

describe('spreadLabels (F-05): bone labels never overlap', () => {
  it('pushes labels apart to at least the gap, keeping their order', () => {
    expect(spreadLabels([100, 105, 108, 200], 20)).toEqual([100, 120, 140, 200]);
  });
  it('leaves labels that are far enough apart alone', () => {
    expect(spreadLabels([10, 50, 90], 20)).toEqual([10, 50, 90]);
  });
});

describe('bone labels (F-05, DEC-087): the bone name and something about Hicham', () => {
  it('has labels for every section, the first three on phones, and every text in both languages', () => {
    for (const part of getParts()) {
      const all = getBoneLabels(part.id, { phone: false });
      const phone = getBoneLabels(part.id, { phone: true });
      expect(all.length).toBeGreaterThan(0);
      expect(phone).toEqual(all.slice(0, Math.min(3, all.length)));
      for (const locale of ['en', 'nl']) {
        setLocale(locale);
        for (const l of all) {
          expect(t(`bones.names.${l.name}`)).not.toBe(`bones.names.${l.name}`);
          expect(t(`bones.texts.${part.id}.${l.anchor}`)).not.toBe(`bones.texts.${part.id}.${l.anchor}`);
        }
      }
    }
    setLocale('en');
    expect(validateContent()).toEqual([]);
  });

  it('gives each side its own texts: the left arm is tools, the right arm projects', () => {
    expect(t('bones.texts.leftArm.humerus')).not.toBe(t('bones.texts.rightArm.humerus'));
  });

  it('tells finger bones and toe bones apart in Dutch', () => {
    const finger = getBoneLabels('leftArm').find((l) => l.anchor === 'phalanges');
    const toe = getBoneLabels('leftLeg').find((l) => l.anchor === 'phalanges');
    setLocale('nl');
    expect(t(`bones.names.${finger.name}`)).toBe('Vingerkootjes');
    expect(t(`bones.names.${toe.name}`)).toBe('Teenkootjes');
    setLocale('en');
  });
});

import { selectDirection } from '../src/interaction/poses.js';

describe('selectDirection (F-05): an opened leg slides sideways, so its foot stays above the floor', () => {
  it('levels a leg\'s down-and-out direction', () => {
    const d = selectDirection('leftLeg', new THREE.Vector3(0.45, -1, 0).normalize());
    expect(d.y).toBe(0);
    expect(d.x).toBeCloseTo(1);
    expect(d.length()).toBeCloseTo(1);
  });
  it('leaves the arms and torso as they were', () => {
    const arm = new THREE.Vector3(1, 0.25, 0).normalize();
    expect(selectDirection('leftArm', arm).equals(arm)).toBe(true);
  });
});

import { armSwing, ARM_SWING } from '../src/interaction/poses.js';

describe('armSwing (F-05): the arm beside an opened leg swings out of its way', () => {
  const sel = (part) => ({ mode: 'selected', selected: part });
  it('swings only the arm on the same side as the opened leg, outward', () => {
    expect(armSwing('leftArm', sel('leftLeg'))).toBe(ARM_SWING);
    expect(armSwing('rightArm', sel('rightLeg'))).toBe(-ARM_SWING);
    expect(armSwing('rightArm', sel('leftLeg'))).toBe(0);
    expect(armSwing('leftArm', sel('rightLeg'))).toBe(0);
  });
  it('keeps the arms down otherwise, the explode view included', () => {
    expect(armSwing('leftArm', sel('torso'))).toBe(0);
    expect(armSwing('leftArm', sel('leftArm'))).toBe(0);
    expect(armSwing('leftArm', { mode: 'exploded', selected: null })).toBe(0);
    expect(armSwing('torso', sel('leftLeg'))).toBe(0);
  });
});
