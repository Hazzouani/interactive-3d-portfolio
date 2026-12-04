import { afterEach, describe, expect, it } from 'vitest';
import { chooseLocale, getLocale, getLocales, getSkills, onLocaleChange, setLocale, skillName, t } from '../src/content/index.js';
import { initLocale } from '../src/app/locale.js';
import en from '../src/content/locales/en.json';
import nl from '../src/content/locales/nl.json';

const leaves = (node, prefix = '') => (node !== null && typeof node === 'object'
  ? Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
  : [[prefix, node]]);
const placeholders = (text) => String(text).match(/\{\w+\}/g)?.sort() ?? [];

afterEach(() => setLocale('en'));

describe('Dutch version (F-01, DEC-071)', () => {
  it('offers English and Dutch', () => {
    expect(getLocales()).toEqual(['en', 'nl']);
  });

  it('picks the language: earlier choice, then browser, then English', () => {
    expect(chooseLocale({ stored: 'nl', languages: ['en-US'] })).toBe('nl');
    expect(chooseLocale({ stored: 'en', languages: ['nl-NL'] })).toBe('en');
    expect(chooseLocale({ stored: 'xx', languages: ['nl-BE', 'en'] })).toBe('nl');
    expect(chooseLocale({ languages: ['de-DE', 'nl'] })).toBe('nl');
    expect(chooseLocale({ languages: ['en-GB', 'nl'] })).toBe('en');
    expect(chooseLocale({ languages: ['de', 'fr'] })).toBe('en');
    expect(chooseLocale({})).toBe('en');
  });

  it('has a Dutch text for every English one, with the same placeholders', () => {
    const dutch = new Map(leaves(nl));
    for (const [key, text] of leaves(en)) {
      expect(dutch.has(key), `nl is missing ${key}`).toBe(true);
      if (typeof text === 'string' && text.trim()) expect(String(dutch.get(key)).trim(), `nl ${key} is empty`).not.toBe('');
      expect(placeholders(dutch.get(key)), `placeholders of ${key}`).toEqual(placeholders(text));
    }
  });

  it('keeps the title in English, as Hicham asked', () => {
    expect(nl.identity.role).toBe('Student Software Development');
  });

  it('switches the text and tells listeners', () => {
    const heard = [];
    const stop = onLocaleChange((code) => heard.push(code));
    setLocale('nl');
    expect(getLocale()).toBe('nl');
    expect(t('parts.brain.title')).toBe('Over mij');
    setLocale('nl'); // no change, no event
    setLocale('en');
    stop();
    setLocale('nl');
    expect(heard).toEqual(['nl', 'en']);
  });

  it('survives a listener that replaces itself on each switch (the 2D version does)', () => {
    let calls = 0;
    let stop = null;
    const register = () => { stop?.(); stop = onLocaleChange(() => { calls += 1; if (calls > 5) throw new Error('loop'); register(); }); };
    register();
    setLocale('nl');
    expect(calls).toBe(1);
    stop();
  });

  it('translates the one English word in the skill data', () => {
    const databases = getSkills().find((s) => s.id === 'databases');
    expect(skillName(databases)).toContain('ERD design');
    setLocale('nl');
    expect(skillName(databases)).toContain('ERD-ontwerp');
    expect(skillName(getSkills().find((s) => s.id === 'php'))).toBe('PHP');
  });

  it('sets the page language, title and description', () => {
    const description = { content: '', setAttribute(_, v) { this.content = v; } };
    const doc = { documentElement: { lang: 'en' }, title: '', querySelector: () => description };
    expect(initLocale({ doc, languages: ['nl-NL'], stored: null })).toBe('nl');
    expect(doc.documentElement.lang).toBe('nl');
    expect(description.content).toBe(nl.meta.description);
    setLocale('en');
    expect(doc.documentElement.lang).toBe('en');
    expect(description.content).toBe(en.meta.description);
  });
});
