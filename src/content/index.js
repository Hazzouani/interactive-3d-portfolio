// Content access. All text and portfolio data live in ./data (language-neutral)
// and ./locales (one JSON file per language). UI code never hardcodes content.
import site from './data/site.json';
import parts from './data/parts.json';
import skills from './data/skills.json';
import projects from './data/projects.json';
import bones from './data/bones.json';
import en from './locales/en.json';
import nl from './locales/nl.json';

const locales = { en, nl };
let current = site.defaultLocale;
const listeners = new Set();

export const LEVELS = Object.freeze(['learning', 'comfortable', 'experienced']);

/** The languages the site offers, in switch order (site.json → locales). */
export const getLocales = () => site.locales.filter((code) => locales[code]);
/** The current language code, e.g. 'en'. */
export const getLocale = () => current;

/** Switches the language and tells every listener (the UI re-renders its text).
 * @param {string} locale
 */
export function setLocale(locale) {
  if (!locales[locale]) throw new Error(`Unknown locale "${locale}"`);
  if (locale === current) return;
  current = locale;
  // A copy: a listener may stop itself and register a new one (the 2D version
  // rebuilds itself); iterating the live set would call the new one too, forever.
  for (const fn of [...listeners]) fn(locale);
}

/** Calls fn(locale) after every language switch. Returns a function that stops it.
 * @param {(locale: string) => void} fn
 * @returns {() => void}
 */
export function onLocaleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * The language for a visit (DEC-071): the visitor's own earlier choice, else the
 * first browser language the site has (nl-BE → nl), else the default.
 * @param {{ stored?: string | null, languages?: readonly string[] }} input
 * @returns {string}
 */
export function chooseLocale({ stored, languages = [] } = {}) {
  const available = getLocales();
  if (stored && available.includes(stored)) return stored;
  for (const lang of languages) {
    const code = String(lang).toLowerCase().split('-')[0];
    if (available.includes(code)) return code;
  }
  return site.defaultLocale;
}

const lookup = (dict, key) => key.split('.').reduce((node, k) => (node == null ? undefined : node[k]), dict);

/** Translate a dotted key, e.g. t('parts.leftArm.title'). Falls back to the
 *  default locale; a missing key returns the key itself so it is easy to spot. */
export function t(key, locale = current) {
  const value = maybe(key, locale);
  if (value === undefined) {
    if (import.meta.env?.DEV) console.warn(`[content] missing text: ${key}`);
    return key;
  }
  return value;
}

/** Like t(), but for optional text: returns undefined (no warning) when the
 *  key is missing or empty, so the UI can leave the field out (REQ-021). */
export function maybe(key, locale = current) {
  const value = lookup(locales[locale], key) ?? lookup(locales[site.defaultLocale], key);
  if (value == null || (typeof value === 'string' && !value.trim())) return undefined;
  if (Array.isArray(value) && !value.length) return undefined;
  return value;
}

/** t() with {placeholders}: tf('panel.next', { label: 'Torso' }). */
export const tf = (key, values = {}) => fill(t(key), values);
export const fill = (text, values = {}) => String(text).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

export const getSite = () => site;
export const getParts = () => parts;
export const getPart = (id) => parts.find((p) => p.id === id);
export const getSkills = (partId) => skills.filter((s) => !partId || s.part === partId);
/** A skill's display name: the locale's version if it has one ("ERD design" → "ERD-ontwerp"), else the name in the data. */
export const skillName = (skill) => maybe(`skills.names.${skill.id}`) ?? skill.name;
/** The bone labels a section shows when it opens (F-05), in order: { anchor, name, phone }.
 *  anchor names the label marker in skeleton.glb; name is the bone's name under
 *  bones.names.*; the label's own text, something about Hicham, is
 *  bones.texts.<section>.<anchor> (DEC-087). On phones only the ones marked `phone`.
 * @param {string} partId
 * @param {{ phone?: boolean }} [options]
 */
export const getBoneLabels = (partId, { phone = false } = {}) => (bones[partId] ?? []).filter((b) => !phone || b.phone);

/** Visible projects only, in display order (REQ-020a: hidden ones never reach the UI). */
export const getProjects = () => projects.filter((p) => p.visible).sort((a, b) => a.order - b.order);
export const getProject = (id) => getProjects().find((p) => p.id === id);

/** The item `delta` steps away from `id` in `list`, wrapping around (01 → 06 → 01). */
export function cycle(list, id, delta) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0 || !list.length) return undefined;
  return list[(i + delta + list.length * Math.abs(delta)) % list.length];
}

/** A part's skills split into its groups (left leg: languages, databases), in
 *  data order. Parts without groups get one group whose label is the table header. */
export function getSkillGroups(partId) {
  const groups = [];
  for (const skill of getSkills(partId)) {
    const id = skill.group ?? null;
    let group = groups.find((g) => g.id === id);
    if (!group) {
      const label = id ? t(`parts.${partId}.groups.${id}`) : (maybe(`parts.${partId}.tableHeader`) ?? t('skills.tableHeader'));
      group = { id, label, skills: [] };
      groups.push(group);
    }
    group.skills.push(skill);
  }
  return groups;
}

/** Visible projects that use a skill, for its "Used in" line (REQ-019). */
export const getSkillProjects = (skill) => skill.projects.map(getProject).filter(Boolean);

/** The fields of a project's detail view, in display order, leaving out every
 *  field that has no real content (REQ-021). */
export function getProjectFields(id) {
  const project = getProject(id);
  if (!project) return [];
  const text = (k) => maybe(`projects.${id}.${k}`);
  const fields = [
    { key: 'description', kind: 'lead', value: text('description') },
    { key: 'role', kind: 'text', value: text('role') },
    { key: 'tech', kind: 'list', value: project.tech?.length ? project.tech : undefined },
    { key: 'period', kind: 'number', value: project.period || undefined },
    { key: 'built', kind: 'long', value: text('built') },
    { key: 'challenges', kind: 'long', value: text('challenges') },
    { key: 'learned', kind: 'long', value: text('learned') },
    { key: 'github', kind: 'link', value: project.links?.github || undefined },
    { key: 'demo', kind: 'link', value: project.links?.demo || undefined },
  ];
  return fields.filter((f) => f.value !== undefined).map((f) => ({ ...f, label: t(`fields.${f.key}`) }));
}

/** Project images with their alt text (alt text lives in the locale file). */
export const getProjectImages = (id) => (getProject(id)?.images ?? []).map((img) => ({ src: img.src, alt: maybe(img.alt) ?? '' }));

/** Integrity check used by the tests: every reference points at something real. */
export function validateContent(data = { site, parts, skills, projects, locales, bones }) {
  const errors = [];
  const partIds = new Set(data.parts.map((p) => p.id));
  const projectIds = new Set(data.projects.map((p) => p.id));
  const dupes = (list) => list.filter((x, i) => list.indexOf(x) !== i);
  for (const d of dupes(data.parts.map((p) => p.id))) errors.push(`duplicate part id ${d}`);
  for (const d of dupes(data.projects.map((p) => p.id))) errors.push(`duplicate project id ${d}`);
  for (const d of dupes(data.skills.map((s) => s.id))) errors.push(`duplicate skill id ${d}`);
  for (const s of data.skills) {
    if (!partIds.has(s.part)) errors.push(`skill ${s.id}: unknown part ${s.part}`);
    if (!LEVELS.includes(s.level)) errors.push(`skill ${s.id}: unknown level ${s.level}`);
    for (const p of s.projects) if (!projectIds.has(p)) errors.push(`skill ${s.id}: unknown project ${p}`);
  }
  for (const [code, dict] of Object.entries(data.locales)) {
    for (const p of data.parts) {
      const text = dict.parts?.[p.id];
      if (!text?.title) errors.push(`${code}: missing title for part ${p.id}`);
      if (p.panel === 'blocks' && !(Array.isArray(text?.blocks) && text.blocks.length && text.blocks.every((b) => b.label && b.text))) {
        errors.push(`${code}: part ${p.id} needs text blocks with a label and text`);
      }
    }
    for (const s of data.skills) if (s.group && !dict.parts?.[s.part]?.groups?.[s.group]) errors.push(`${code}: missing group name ${s.part}.${s.group}`);
    for (const l of LEVELS) if (!dict.levels?.[l]?.name) errors.push(`${code}: missing name for level ${l}`);
    for (const s of data.skills) if (!dict.skills?.descriptions?.[s.id]) errors.push(`${code}: missing description for skill ${s.id}`);
    for (const p of data.projects) if (!dict.projects?.[p.id]?.line) errors.push(`${code}: missing line for project ${p.id}`);
    for (const [part, labels] of Object.entries(data.bones ?? {})) {
      if (part.startsWith('_')) continue;
      for (const b of labels) {
        if (!dict.bones?.names?.[b.name]) errors.push(`${code}: missing bone name ${b.name} (${part})`);
        if (!dict.bones?.texts?.[part]?.[b.anchor]) errors.push(`${code}: missing bone text ${part}.${b.anchor}`);
      }
    }
  }
  for (const part of Object.keys(data.bones ?? {})) if (!part.startsWith('_') && !partIds.has(part)) errors.push(`bones: unknown part ${part}`);
  const base = data.locales[(data.site ?? site).defaultLocale];
  for (const [code, dict] of Object.entries(data.locales)) {
    if (!base || dict === base) continue;
    for (const key of leafKeys(base)) if (lookup(dict, key) === undefined) errors.push(`${code}: missing text ${key}`);
  }
  return errors;
}

/** Every text key in a locale, e.g. 'parts.brain.title' or 'parts.brain.blocks.0.text'. */
function leafKeys(node, prefix = '') {
  if (node === null || typeof node !== 'object') return [prefix];
  return Object.entries(node).flatMap(([k, v]) => leafKeys(v, prefix ? `${prefix}.${k}` : k));
}
