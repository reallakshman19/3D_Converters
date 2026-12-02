// A small DOM for node tests that run step 10's real render and bind code (XML->CII 2019, v045 Output / Run): elements,
// attributes, data-*, nested selectors, cloneNode, replaceChild, and clicks with capture and bubble listeners. Not a browser:
// layout sizes are 0 and canvas drawing is a no-op. installFakeDom() sets the browser globals; restore() puts them back.
const noop = () => {};
const ctx2d = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 0 }) : noop)),
  set: (t, k, v) => { t[k] = v; return true; },
});
const camel = (k) => k.slice(5).replace(/-([a-z])/g, (m, x) => x.toUpperCase());

export class FakeEl {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.ownerDocument = doc;
    this.children = []; this.childNodes = this.children; this.parentNode = null; this.dataset = {}; this.attrs = {};
    this.listeners = {}; this.style = { setProperty: noop, removeProperty: noop }; this._text = '';
    this.value = ''; this.checked = false; this.disabled = false; this.hidden = false; this.className = '';
    const self = this;
    this.classList = {
      add: (...c) => { const s = new Set(self.className.split(/\s+/).filter(Boolean)); c.forEach((x) => s.add(x)); self.className = [...s].join(' '); },
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => x && !c.includes(x)).join(' '); },
      toggle: (c, on) => { const want = on === undefined ? !self.classList.contains(c) : !!on; if (want) self.classList.add(c); else self.classList.remove(c); return want; },
      contains: (c) => self.className.split(/\s+/).includes(c),
    };
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.length = 0; this._text = v == null ? '' : String(v); }
  get innerText() { return this.textContent; }
  set innerText(v) { this.textContent = v; }
  get innerHTML() { return ''; }
  set innerHTML(v) { this.children.length = 0; this._text = ''; }
  get firstChild() { return this.children[0] || null; }
  get lastChild() { return this.children[this.children.length - 1] || null; }
  get firstElementChild() { return this.firstChild; }
  get parentElement() { return this.parentNode instanceof FakeEl ? this.parentNode : null; }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = String(v); }
  get type() { return this.attrs.type || ''; }
  set type(v) { this.attrs.type = String(v); }
  get title() { return this.attrs.title || ''; }
  set title(v) { this.attrs.title = String(v); }
  get isConnected() { return true; }
  appendChild(c) {
    if (c == null) return c;
    if (typeof c !== 'object') c = this.ownerDocument.createTextNode(c);
    if (c.isFragment) { [...c.children].forEach((x) => this.appendChild(x)); return c; }
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this; this.children.push(c); return c;
  }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  prepend(...cs) { cs.reverse().forEach((c) => this.insertBefore(typeof c === 'object' ? c : this.ownerDocument.createTextNode(c), this.children[0] || null)); }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = ref ? this.children.indexOf(ref) : -1; c.parentNode = this;
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  insertAdjacentElement(pos, c) {
    if (/beforeend/i.test(pos)) return this.appendChild(c);
    if (/afterbegin/i.test(pos)) return this.insertBefore(c, this.children[0] || null);
    const p = this.parentNode; if (!p) return c;
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = p.children.indexOf(this); c.parentNode = p; p.children.splice(/afterend/i.test(pos) ? i + 1 : i, 0, c);
    return c;
  }
  after(...cs) { cs.reverse().forEach((c) => this.insertAdjacentElement('afterend', c)); }
  before(...cs) { cs.forEach((c) => this.insertAdjacentElement('beforebegin', c)); }
  replaceChildren(...cs) { this.children.length = 0; this._text = ''; this.append(...cs); }
  replaceWith(c) { const p = this.parentNode; if (!p) return; const i = p.children.indexOf(this); c.parentNode = p; p.children[i] = c; this.parentNode = null; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  setAttribute(k, v) {
    v = String(v);
    if (k.startsWith('data-')) this.dataset[camel(k)] = v; else if (k === 'class') this.className = v; else this.attrs[k] = v;
    if (k === 'disabled') this.disabled = true;
  }
  getAttribute(k) {
    if (k.startsWith('data-')) { const v = this.dataset[camel(k)]; return v === undefined ? null : v; }
    if (k === 'class') return this.className;
    return k in this.attrs ? this.attrs[k] : null;
  }
  hasAttribute(k) { return this.getAttribute(k) !== null; }
  removeAttribute(k) { if (k.startsWith('data-')) delete this.dataset[camel(k)]; else delete this.attrs[k]; if (k === 'disabled') this.disabled = false; }
  toggleAttribute(k, on) { if (on === false || (on === undefined && this.hasAttribute(k))) { this.removeAttribute(k); return false; } this.setAttribute(k, ''); return true; }
  addEventListener(type, fn, opts) { (this.listeners[type] ||= []).push({ fn, capture: opts === true || !!(opts && opts.capture) }); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((l) => l.fn !== fn); }
  dispatchEvent(ev) { if (!ev.target) ev.target = this; (this.listeners[ev.type] || []).slice().forEach((l) => l.fn.call(this, ev)); return true; }
  /** Click as a browser does: capture listeners from the document down, then bubble listeners from the target up. */
  click() {
    if (this.disabled) return;
    let stopped = false;
    const ev = { type: 'click', target: this, currentTarget: this, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; } };
    const path = []; for (let n = this; n; n = n.parentNode) path.unshift(n);
    const all = [this.ownerDocument, ...path.filter((n) => n !== this.ownerDocument)];
    for (const n of all) { for (const l of (n.listeners.click || []).filter((x) => x.capture)) { if (stopped) return; ev.currentTarget = n; l.fn.call(n, ev); } }
    for (const n of all.slice().reverse()) { for (const l of (n.listeners.click || []).filter((x) => !x.capture)) { if (stopped) return; ev.currentTarget = n; l.fn.call(n, ev); } }
  }
  focus() {} blur() {} scrollIntoView() {} select() {}
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  get clientWidth() { return 0; }
  get clientHeight() { return 0; }
  get offsetWidth() { return 0; }
  get offsetHeight() { return 0; }
  getContext() { return ctx2d; }
  closest(sel) { for (let n = this; n instanceof FakeEl; n = n.parentNode) if (matches(n, sel)) return n; return null; }
  matches(sel) { return matches(this, sel); }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  descendants() { const out = []; const walk = (n) => n.children.forEach((c) => { if (c instanceof FakeEl && c.tagName !== '#TEXT') { out.push(c); walk(c); } }); walk(this); return out; }
  querySelectorAll(sel) { return this.descendants().filter((n) => matches(n, sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getElementsByTagName(t) { return this.querySelectorAll(t); }
  /** A copy without listeners, as a browser's cloneNode gives. */
  cloneNode(deep) {
    const c = new FakeEl(this.tagName, this.ownerDocument);
    Object.assign(c.dataset, this.dataset); Object.assign(c.attrs, this.attrs); Object.assign(c.style, this.style);
    c.className = this.className; c._text = this._text; c.value = this.value; c.checked = this.checked; c.disabled = this.disabled; c.hidden = this.hidden;
    if (c.tagName === '#FRAGMENT') c.isFragment = true;
    if (deep) this.children.forEach((x) => c.appendChild(x.cloneNode(true)));
    return c;
  }
  replaceChild(next, old) { const i = this.children.indexOf(old); if (i < 0) return old; if (next.parentNode) next.parentNode.removeChild(next); next.parentNode = this; this.children[i] = next; old.parentNode = null; return old; }
}

function simple(n, part) {
  const re = /([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([~^$*|]?=)"?([^"\]]*)"?)?\]|:not\(([^)]*)\)|:([\w-]+)/g;
  let m; let ok = true; let any = false;
  while ((m = re.exec(part))) {
    any = true;
    if (m[1]) ok = ok && n.tagName === m[1].toUpperCase();
    else if (m[2]) ok = ok && n.id === m[2];
    else if (m[3]) ok = ok && n.classList.contains(m[3]);
    else if (m[4]) {
      const v = n.getAttribute(m[4]);
      if (m[5] === '=') ok = ok && v === m[6];
      else if (m[5] === '^=') ok = ok && v != null && v.startsWith(m[6]);
      else if (m[5]) ok = ok && v != null && v.includes(m[6]);
      else ok = ok && v !== null;
    } else if (m[7]) ok = ok && !matches(n, m[7]);
    else if (m[8]) ok = ok && (m[8] === 'checked' ? n.checked : m[8] === 'disabled' ? n.disabled : true);
  }
  return any && ok;
}
function matches(n, sel) {
  return String(sel).split(',').some((s) => {
    const parts = s.trim().split(/\s*>\s*|\s+/).filter(Boolean);
    if (!parts.length || !simple(n, parts[parts.length - 1])) return false;
    let cur = n.parentNode;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur instanceof FakeEl && !simple(cur, parts[i])) cur = cur.parentNode;
      if (!(cur instanceof FakeEl)) return false;
      cur = cur.parentNode;
    }
    return true;
  });
}

export function installFakeDom() {
  const doc = { listeners: {} };
  doc.createElement = (t) => new FakeEl(t, doc);
  doc.createElementNS = (ns, t) => new FakeEl(t, doc);
  doc.createTextNode = (t) => { const e = new FakeEl('#text', doc); e._text = String(t); return e; };
  doc.createDocumentFragment = () => { const f = new FakeEl('#fragment', doc); f.isFragment = true; return f; };
  doc.addEventListener = (type, fn, opts) => { (doc.listeners[type] ||= []).push({ fn, capture: opts === true || !!(opts && opts.capture) }); };
  doc.removeEventListener = (type, fn) => { doc.listeners[type] = (doc.listeners[type] || []).filter((l) => l.fn !== fn); };
  doc.body = new FakeEl('body', doc); doc.body.parentNode = doc;
  doc.documentElement = new FakeEl('html', doc); doc.head = new FakeEl('head', doc);
  doc.querySelector = (s) => doc.body.querySelector(s); doc.querySelectorAll = (s) => doc.body.querySelectorAll(s);
  doc.getElementById = (id) => doc.body.querySelector('#' + id);
  const g = { document: doc, HTMLElement: FakeEl, Element: FakeEl, Node: FakeEl,
    requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: noop,
    ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    getComputedStyle: () => ({ getPropertyValue: () => '' }), devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }) };
  const saved = {};
  for (const k of Object.keys(g)) { saved[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: g[k], configurable: true, writable: true }); }
  return { document: doc, restore() { for (const k of Object.keys(g)) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; } } };
}
