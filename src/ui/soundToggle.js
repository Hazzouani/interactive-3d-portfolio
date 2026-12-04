import { t, onLocaleChange } from '../content/index.js';
import { h, icon } from './dom.js';

/** The mute toggle (REQ-068): always visible, under the contact links, and it
 *  moves with them when a panel opens. Mirrors the choice made on the start screen. */
export function createSoundToggle(sound, doc = document) {
  const label = h('span', { class: 'sound-toggle__label', 'aria-hidden': 'true' });
  const button = h('button', { type: 'button', class: 'sound-toggle', 'aria-label': t('sound.label'), 'aria-pressed': 'false' });
  const sync = (on) => {
    button.setAttribute('aria-pressed', String(on));
    label.textContent = t(on ? 'sound.on' : 'sound.off');
    button.replaceChildren(icon(on ? 'sound' : 'mute', 16), label);
  };
  button.addEventListener('click', () => sound.setEnabled(!sound.enabled));
  sound.onChange(sync);
  sync(sound.enabled);
  onLocaleChange(() => { button.setAttribute('aria-label', t('sound.label')); sync(sound.enabled); });
  // Right after the contact links it sits under, so Tab reaches it there too, not
  // last on the page (T10.6). Its position on screen comes from the CSS.
  const contact = doc.getElementById('contact');
  if (contact) contact.after(button);
  else doc.querySelector('.chrome').append(button);
  return button;
}
