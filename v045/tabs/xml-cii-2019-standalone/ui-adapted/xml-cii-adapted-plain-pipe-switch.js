// "Plain pipe as pipe" switch on the Run page (Owner 23 Dec 2026). On: a rigid piece without a component is written as pipe
// (cii2019_plain_pipe.py). Off: it stays rigid, with the weight the app matched to it by length.
import { plainPipeSwitchOn } from '../../../converters/xml-cii2019-core/plain-pipe-option.js';

const PIPE_ICON = '<svg viewBox="0 0 32 20" width="32" height="20" fill="none" stroke="currentColor" stroke-width="1.8" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v16M7 2v16M3 2h4M3 18h4M25 2v16M29 2v16M25 2h4'
  + 'M25 18h4M7 6h18M7 14h18"/><path d="M11 10h10" stroke-dasharray="2.5 2.5"/></svg>';
const TEXT = Object.freeze({
  on: 'Pipe before a flange, tee or other part is written as pipe, so CAESAR II works out its weight. A weight you typed or the source gives stays.',
  off: 'These pieces stay rigid and get a weight the app picks by length, often far too heavy. Check them in the CII.' });

function part(tag, style, text = '') {
  const el = document.createElement(tag);
  Object.assign(el.style, style);
  if (text) el.textContent = text;
  return el;
}

function track(on) {
  const rail = part('span', { position: 'relative', width: '34px', height: '18px', borderRadius: '9px', flex: '0 0 auto',
    background: on ? '#2563eb' : '#475569' });
  rail.appendChild(part('span', { position: 'absolute', top: '2px', left: on ? '18px' : '2px', width: '14px', height: '14px',
    borderRadius: '50%', background: '#fff' }));
  return rail;
}

/** The switch with its icon and one line on what it does; `onChange` gets the new state. */
export function createPlainPipeSwitch(options, onChange, { disabled = false } = {}) {
  const on = plainPipeSwitchOn(options);
  const row = part('div', { display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' });
  const button = part('button', { display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '6px',
    border: `1px solid ${on ? '#3b82f6' : '#475569'}`, background: '#1e293b', color: on ? '#bfdbfe' : '#cbd5e1',
    fontSize: '13px', fontWeight: '700', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? '.55' : '1' });
  button.type = 'button';
  button.disabled = disabled;
  button.dataset.plainPipeSwitch = on ? 'on' : 'off';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(on));
  button.setAttribute('aria-label', 'Plain pipe as pipe');
  button.title = `Plain pipe as pipe: ${on ? 'on' : 'off'}. Applies from the next Run.`;
  const icon = part('span', { display: 'inline-flex' });
  icon.innerHTML = PIPE_ICON;
  button.append(icon, part('span', {}, 'Plain pipe as pipe'), track(on), part('span', { minWidth: '22px' }, on ? 'On' : 'Off'));
  button.addEventListener('click', () => onChange(!on));
  const note = part('span', { flex: '1 1 260px', fontSize: '12px', lineHeight: '1.45' }, on ? TEXT.on : TEXT.off);
  note.dataset.plainPipeNote = 'true';
  row.append(button, note);
  return row;
}
