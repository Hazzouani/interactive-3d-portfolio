import { t } from '../content/index.js';
import { h } from './dom.js';

/** Editorial blocks for the Brain and Torso (User Flow §3): a short label and
 *  a few lines of text each. No bio wall, no timeline (DEC-011). */
export function renderBlocks(partId) {
  const blocks = t(`parts.${partId}.blocks`);
  return h('dl', { class: 'blocks' },
    (Array.isArray(blocks) ? blocks : []).map((block) => h('div', { class: 'blocks__item' },
      h('dt', { class: 'blocks__label', text: block.label }),
      h('dd', { class: 'blocks__text', text: block.text }),
    )),
  );
}
