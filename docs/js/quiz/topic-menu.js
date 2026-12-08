import { t } from '../i18n.js';

/**
 * The topic menu: a small list that opens from the topic panel (top left) or
 * from "Choose topic" in a game's summary. Picking a topic starts a new game
 * with it; "Random topic" draws one. It is a popover (the openers have
 * popovertarget="topic-menu" in index.html), so a click outside or Esc
 * closes it.
 *
 *   menu        the #topic-menu element
 *   openers     the buttons that open it; it opens next to the one used
 *   topics()    [{ id, name }] in the order to show
 *   current()   the id of the game's topic
 *   restarting() true when picking would throw away progress (the menu says so)
 *   onPick(id)  id, or null for a random topic
 */
export function createTopicMenu({ menu, openers, topics, current, restarting, onPick }) {
  const popover = typeof menu.showPopover === 'function';
  let anchor = openers[0];

  for (const opener of openers) {
    opener.addEventListener('click', () => {
      anchor = opener; // runs before the popover opens
      if (!popover) toggleOld();
    });
  }
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') render();
  });
  menu.addEventListener('toggle', (e) => {
    if (e.newState === 'open') opened();
  });
  menu.addEventListener('keydown', (e) => { // arrow keys move through the list
    const items = [...menu.querySelectorAll('button')];
    const at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  });
  if (!popover) menu.hidden = true; // browsers without popovers: plain show and hide

  function toggleOld() {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) {
      render();
      opened();
    }
  }

  function close() {
    if (popover) menu.hidePopover();
    else menu.hidden = true;
  }

  function opened() {
    place();
    (menu.querySelector('[aria-current="true"]') ?? menu.querySelector('button'))?.focus({ preventScroll: true });
  }

  function render() {
    const head = document.createElement('p');
    head.className = 'topic-menu-head';
    head.textContent = t(restarting() ? 'pickTopicRestart' : 'pickTopic');
    const random = item(t('randomTopic'), null);
    random.classList.add('random');
    menu.replaceChildren(head, random, ...topics().map(({ id, name }) => item(name, id)));
  }

  function item(label, id) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (id && id === current()) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => {
      close();
      onPick(id);
    });
    return button;
  }

  /** Under the opener (or over it, if there is no room below), inside the window. */
  function place() {
    const at = anchor.getBoundingClientRect();
    const size = menu.getBoundingClientRect();
    const below = at.bottom + 6;
    const top = below + size.height <= innerHeight - 8 ? below : Math.max(8, at.top - 6 - size.height);
    const left = Math.min(Math.max(8, at.left), innerWidth - size.width - 8);
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
  }
}
