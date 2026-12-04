import { describe, expect, it } from 'vitest';
import { validateContent, getProjects, getSkills, getParts, getSite, setLocale, t } from '../src/content/index.js';

describe('content', () => {
  it('has no broken references, duplicates or missing translations', () => {
    expect(validateContent()).toEqual([]);
  });

  it('has the six parts in order 01–06', () => {
    expect(getParts().map((p) => p.number)).toEqual(['01', '02', '03', '04', '05', '06']);
  });

  it('lists the visible projects in order', () => {
    expect(getProjects().map((p) => p.id)).toEqual(['tidehaven', 'laser-puzzle', 'thief-thunder', 'ontkoking']);
  });

  it('never exposes a project with visible: false (REQ-020a)', () => {
    expect(getProjects().every((p) => p.visible)).toBe(true);
  });

  it('puts tools on the left arm and languages on the legs (DEC-006)', () => {
    expect(getSkills('leftArm').map((s) => s.id)).toEqual(['blender', 'unity', 'git', 'ai-tools']);
    expect(getSkills('leftLeg').every((s) => s.group)).toBe(true);
  });

  it('translates keys and falls back to the key when text is missing', () => {
    expect(t('parts.leftArm.title')).toBe('Tools and skills');
    expect(t('levels.comfortable.name')).toBe('Comfortable');
    expect(t('does.not.exist')).toBe('does.not.exist');
  });

  it('catches a broken reference', () => {
    const broken = { site: {}, parts: [{ id: 'a' }], projects: [], locales: {}, skills: [{ id: 's', part: 'zzz', level: 'expert', projects: ['nope'] }] };
    expect(validateContent(broken)).toEqual([
      'skill s: unknown part zzz',
      'skill s: unknown level expert',
      'skill s: unknown project nope',
    ]);
  });
});

describe('skeleton credit (F-05, DEC-080)', () => {
  it('credits the CC BY skeleton in every section, with its label in both languages', () => {
    const credits = getSite().credits.filter((c) => c.label === 'skeleton');
    expect(credits.map((c) => c.part).sort()).toEqual(getParts().map((p) => p.id).sort());
    for (const c of credits) {
      expect(c.author).toBe('GrowingCrab2683');
      expect(c.license).toBe('CC BY 4.0');
    }
    for (const locale of ['en', 'nl']) {
      setLocale(locale);
      expect(t('credits.skeleton')).not.toBe('credits.skeleton');
    }
    setLocale('en');
  });
});
