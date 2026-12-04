import { LEVELS, getSkillGroups, getSkillProjects, t, tf, skillName } from '../content/index.js';
import { h, replay } from './dom.js';

/** The skill scale and detail card (Design System §6, design 4B, DEC-031).
 *  Each tool is a row with a 3-stop scale; selecting a row fills the detail
 *  card with the skill's own description and where it was used (REQ-015,
 *  REQ-019, DEC-037). Works the same in the 3D panel and in the 2D version. */
export function renderSkills(partId) {
  const groups = getSkillGroups(partId);
  const cardId = `skill-detail-${partId}`;
  const rows = []; // { skill, button, head }

  const card = h('div', { class: 'skill-detail', id: cardId, 'aria-live': 'polite' });

  const sections = groups.map((group) => {
    const levelCells = LEVELS.map((level) => h('span', { class: 'skill-head__level', 'data-level': level, text: t(`levels.${level}.name`) }));
    const head = h('div', { class: 'skill-head', 'aria-hidden': 'true' }, h('span', { class: 'skill-head__name', text: group.label }), levelCells);
    const list = h('ul', { class: 'skill-list', 'aria-label': group.label },
      group.skills.map((skill) => {
        const button = h('button', {
          type: 'button',
          class: 'skill-row',
          'aria-pressed': 'false',
          'aria-controls': cardId,
          'aria-label': tf('a11y.skill', { name: skillName(skill), level: t(`levels.${skill.level}.name`).toLowerCase() }),
          onclick: () => select(skill.id),
        }, h('span', { class: 'skill-row__name', text: skillName(skill) }), scale(skill.level));
        rows.push({ skill, button, head });
        return h('li', {}, button);
      }),
    );
    return [head, list];
  });

  let selected = null;
  function select(id) {
    if (id === selected) return;
    selected = id;
    const current = rows.find((r) => r.skill.id === id);
    for (const r of rows) {
      const on = r === current;
      r.button.setAttribute('aria-pressed', String(on));
      r.button.classList.toggle('is-selected', on);
    }
    for (const cell of new Set(rows.map((r) => r.head))) {
      for (const level of cell.querySelectorAll('.skill-head__level')) {
        level.classList.toggle('is-active', cell === current.head && level.dataset.level === current.skill.level);
      }
    }
    fillCard(card, current.skill);
  }

  select(rows[0]?.skill.id);
  return h('div', { class: 'skills' }, sections, card);
}

function fillCard(card, skill) {
  const projects = getSkillProjects(skill);
  card.replaceChildren(
    h('p', { class: 'skill-detail__title' },
      h('span', { class: 'skill-detail__name', text: skillName(skill) }), ' ',
      h('span', { class: 'skill-detail__level', text: t(`levels.${skill.level}.name`) })),
    h('p', { class: 'skill-detail__text', text: t(`skills.descriptions.${skill.id}`) }),
    projects.length ? h('p', { class: 'skill-detail__used' },
      h('span', { class: 'skill-detail__used-label', text: t('skills.usedIn') }), ' ',
      projects.map((p, i) => [i ? ', ' : '', h('a', { href: `#right-arm/${p.id}`, text: p.name })])) : null,
  );
  replay(card);
}

/** Three stops on a line; blue up to the level, a large dot at the level. */
function scale(level) {
  const index = LEVELS.indexOf(level);
  return h('span', { class: 'scale', 'aria-hidden': 'true', style: `--level:${index}` },
    h('span', { class: 'scale__track' }),
    h('span', { class: 'scale__fill' }),
    LEVELS.map((_, i) => h('span', { class: `scale__stop${i < index ? ' is-passed' : i === index ? ' is-current' : ''}`, style: `--stop:${i}` })),
  );
}
