// The prompt maker on the "Make a widget with AI" docs page. Mounts into
// #widget-prompt. The prompt itself is made in prompt.js.
import { DISPLAYS, SOURCES, widgetPrompt } from './prompt.js';
import { useStyles, el, loadFailed } from '../generators/ui.js';

const CSS = `
.gen textarea, .gen select { font: inherit; font-size: .95rem; color: var(--text); background: var(--bg);
  border: 1px solid var(--border-strong); border-radius: 6px; padding: .5rem; width: 100%; box-sizing: border-box; }
.gen textarea { resize: vertical; }
.gen textarea:focus, .gen select:focus { outline: none; border-color: var(--accent); }
.gen .ai-want { margin-bottom: .85rem; }
.gen .ai-detail { margin: .85rem 0; }
.gen .ai-said { min-height: 1.5em; margin: .6rem 0 0; font-size: .9rem; }
.gen .ai-text { margin-top: .75rem; font-family: var(--mono); font-size: .8rem; }
`;

const options = (list) => list.map(([v, label]) => el('option', { value: v }, label));

async function mount(root) {
  let guide;
  try {
    const r = await fetch(new URL('make-a-widget.md', import.meta.url));
    if (!r.ok) throw new Error('could not load the guide');
    guide = await r.text();
  } catch (e) { loadFailed(root, e.message); return; }
  useStyles();
  document.head.append(el('style', {}, CSS));

  const want = el('textarea', { rows: 4, placeholder: 'How high the elevator is, as a bar up the side with the height in big numbers. Green when it is at the scoring height.' });
  const display = el('select', {}, ...options(DISPLAYS));
  const source = el('select', {}, ...options(SOURCES));
  const detail = el('input', { type: 'text', autocomplete: 'off' });
  const detailLabel = el('span');
  const copy = el('button', { type: 'button' }, 'Copy the prompt');
  const look = el('button', { type: 'button', class: 'secondary', 'aria-expanded': 'false' }, 'Show it');
  const said = el('p', { class: 'ai-said', role: 'status' });
  const text = el('textarea', { class: 'ai-text', rows: 14, readonly: '', 'aria-label': 'The prompt' });
  text.hidden = true;

  const prompt = () => widgetPrompt(guide, { want: want.value, display: display.value, source: source.value, detail: detail.value });
  const update = () => {
    const [, , label, example] = SOURCES.find(s => s[0] === source.value);
    detailLabel.textContent = `${label} (optional)`;
    detail.placeholder = example;
    copy.disabled = look.disabled = !want.value.trim();
    text.value = prompt();
    said.textContent = '';
  };
  const show = (on) => { text.hidden = !on; look.textContent = on ? 'Hide it' : 'Show it'; look.setAttribute('aria-expanded', on); };

  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt());
      said.textContent = 'Copied. Paste it into Claude, ChatGPT or any other AI chat.';
    } catch {                                   // no permission, or not a secure page
      show(true); text.focus(); text.select();
      said.textContent = 'This browser would not copy it. It is selected below: copy it from there.';
    }
  };
  look.onclick = () => show(text.hidden);
  for (const e of [want, display, source, detail]) e.oninput = update;

  root.textContent = '';
  root.append(el('div', { class: 'gen' },
    el('label', { class: 'ai-want' }, 'What should it show?', want),
    el('div', { class: 'gen-controls' }, el('label', {}, 'Display', display), el('label', {}, 'Where the values come from', source)),
    el('label', { class: 'ai-detail' }, detailLabel, detail),
    el('div', { class: 'gen-buttons' }, copy, look), said, text));
  update();
}

const root = document.querySelector('#widget-prompt');
if (root) mount(root);
