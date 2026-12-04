import { describe, expect, it } from 'vitest';
import { cycle, getParts, getProjectFields, getProjects, getSkillGroups, getSkillProjects, getSkills, maybe, t, tf, validateContent } from '../src/content/index.js';

describe('panel content (Phase 7)', () => {
  it('shows only project fields that have content (REQ-021)', () => {
    const fields = getProjectFields('tidehaven');
    expect(fields.map((f) => f.key)).toEqual(['description', 'role', 'tech', 'period', 'built', 'challenges', 'learned', 'github']);
    expect(fields.find((f) => f.key === 'role')).toMatchObject({ label: 'Role', value: 'Lead developer in a team of 4' });
    expect(fields.find((f) => f.key === 'tech').value).toEqual(['Unity', 'C#', 'Blender']);
    expect(fields.find((f) => f.key === 'built').label).toBe('What I built');
    // Only TideHaven has a public repository (T12.1b); no project has a demo.
    expect(fields.find((f) => f.key === 'github').value).toBe('https://github.com/Hazzouani/TideHaven');
    // Solo projects have no "What I built" section.
    expect(getProjectFields('laser-puzzle').map((f) => f.key)).not.toContain('built');
    for (const project of getProjects()) {
      const keys = getProjectFields(project.id).map((f) => f.key);
      expect(keys).not.toContain('demo');
      if (project.id !== 'tidehaven') expect(keys).not.toContain('github');
    }
  });

  it('keeps the Ontkoking role exactly as Hicham worded it (REQ-020b)', () => {
    expect(getProjectFields('ontkoking').find((f) => f.key === 'role').value).toBe('Add-recipe page and database design (ERD)');
  });

  it('returns no fields for an unknown or hidden project', () => {
    expect(getProjectFields('not-a-project')).toEqual([]);
  });

  it('groups the left leg into languages and databases, in order', () => {
    const groups = getSkillGroups('leftLeg');
    expect(groups.map((g) => [g.id, g.label, g.skills.map((s) => s.id)])).toEqual([
      ['languages', 'Languages', ['csharp', 'php']],
      ['databases', 'Databases', ['databases']],
    ]);
  });

  it('uses one group with the table header for parts without groups', () => {
    expect(getSkillGroups('leftArm').map((g) => [g.id, g.label])).toEqual([[null, 'Tool']]);
    expect(getSkillGroups('rightLeg').map((g) => [g.id, g.label])).toEqual([[null, 'Technology']]);
  });

  it('links every skill only to visible projects (REQ-019, REQ-020a)', () => {
    const visible = new Set(getProjects().map((p) => p.id));
    for (const skill of getSkills()) {
      for (const p of getSkillProjects(skill)) expect(visible.has(p.id)).toBe(true);
    }
    expect(getSkillProjects(getSkills('leftArm').find((s) => s.id === 'unity')).map((p) => p.name)).toEqual(['TideHaven', 'Unity Laser Puzzle']);
    expect(getSkillProjects(getSkills('leftArm').find((s) => s.id === 'git'))).toEqual([]);
  });

  it('walks the parts 01 → 06 → 01 for previous / next', () => {
    const parts = getParts();
    expect(cycle(parts, 'brain', -1).id).toBe('rightLeg');
    expect(cycle(parts, 'rightLeg', 1).id).toBe('brain');
    expect(cycle(parts, 'leftArm', 1).id).toBe('rightArm');
    expect(cycle(getProjects(), 'ontkoking', 1).id).toBe('tidehaven');
    expect(cycle(parts, 'nope', 1)).toBeUndefined();
  });

  it('has the Brain and Torso text blocks, Education first in the Torso (DEC-025)', () => {
    expect(t('parts.brain.blocks').length).toBeGreaterThanOrEqual(5);
    expect(t('parts.torso.blocks')[0].label).toBe('Education');
  });

  it('flags a blocks part without text', () => {
    const data = { site: {}, skills: [], projects: [], parts: [{ id: 'brain', panel: 'blocks' }], locales: { en: { parts: { brain: { title: 'About me', blocks: [] } }, levels: { learning: { name: 'x' }, comfortable: { name: 'x' }, experienced: { name: 'x' } } } } };
    expect(validateContent(data)).toEqual(['en: part brain needs text blocks with a label and text']);
  });

  it('gives every skill its own description (DEC-037)', () => {
    const descriptions = getSkills().map((s) => maybe(`skills.descriptions.${s.id}`));
    expect(descriptions.every(Boolean)).toBe(true);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    const data = {
      site: {}, projects: [], parts: [{ id: 'leftArm' }], skills: [{ id: 'unity', part: 'leftArm', level: 'comfortable', projects: [] }],
      locales: { en: { parts: { leftArm: { title: 'Tools' } }, levels: { learning: { name: 'x' }, comfortable: { name: 'x' }, experienced: { name: 'x' } } } },
    };
    expect(validateContent(data)).toEqual(['en: missing description for skill unity']);
  });

  it('treats empty or missing optional text as absent', () => {
    expect(maybe('parts.rightArm.intro')).toBeTruthy();
    expect(maybe('projects.laser-puzzle.built')).toBeUndefined();
    expect(maybe('does.not.exist')).toBeUndefined();
    expect(tf('panel.next', { number: '04', label: 'Right arm' })).toBe('Next: 04 Right arm');
  });
});
