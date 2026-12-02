// Content access. All text and portfolio data live in ./data (language-neutral)
// and ./locales (one JSON file per language). UI code never hardcodes content.
import site from './data/site.json';
import parts from './data/parts.json';
import skills from './data/skills.json';
import projects from './data/projects.json';
import en from './locales/en.json';

const locales = { en };
let current = site.defaultLocale;

export function setLocale(locale) {
  if (!locales[locale]) throw new Error(`Unknown locale "${locale}"`);
  current = locale;
}

/** Translate a dotted key, e.g. t('parts.leftArm.title'). Falls back to the
 *  default locale; a missing key returns the key itself so it is easy to spot. */
export function t(key, locale = current) {
  const lookup = (dict) => key.split('.').reduce((node, k) => (node == null ? undefined : node[k]), dict);
  const value = lookup(locales[locale]) ?? lookup(locales[site.defaultLocale]);
  if (value === undefined) {
    if (import.meta.env?.DEV) console.warn(`[content] missing text: ${key}`);
    return key;
  }
  return value;
}

export const getSite = () => site;
export const getParts = () => parts;
export const getPart = (id) => parts.find((p) => p.id === id);
export const getSkills = (partId) => skills.filter((s) => !partId || s.part === partId);
/** Visible projects only, in display order (REQ-020a: hidden ones never reach the UI). */
export const getProjects = () => projects.filter((p) => p.visible).sort((a, b) => a.order - b.order);
export const getProject = (id) => getProjects().find((p) => p.id === id);

/** Integrity check used by the tests: every reference points at something real. */
export function validateContent(data = { site, parts, skills, projects, locales }) {
  const errors = [];
  const partIds = new Set(data.parts.map((p) => p.id));
  const projectIds = new Set(data.projects.map((p) => p.id));
  const levels = ['learning', 'comfortable', 'experienced'];
  const dupes = (list) => list.filter((x, i) => list.indexOf(x) !== i);
  for (const d of dupes(data.parts.map((p) => p.id))) errors.push(`duplicate part id ${d}`);
  for (const d of dupes(data.projects.map((p) => p.id))) errors.push(`duplicate project id ${d}`);
  for (const d of dupes(data.skills.map((s) => s.id))) errors.push(`duplicate skill id ${d}`);
  for (const s of data.skills) {
    if (!partIds.has(s.part)) errors.push(`skill ${s.id}: unknown part ${s.part}`);
    if (!levels.includes(s.level)) errors.push(`skill ${s.id}: unknown level ${s.level}`);
    for (const p of s.projects) if (!projectIds.has(p)) errors.push(`skill ${s.id}: unknown project ${p}`);
  }
  for (const [code, dict] of Object.entries(data.locales)) {
    for (const p of data.parts) if (!dict.parts?.[p.id]?.title) errors.push(`${code}: missing title for part ${p.id}`);
    for (const l of levels) if (!dict.levels?.[l]?.meaning) errors.push(`${code}: missing meaning for level ${l}`);
    for (const p of data.projects) if (!dict.projects?.[p.id]?.line) errors.push(`${code}: missing line for project ${p.id}`);
  }
  return errors;
}
