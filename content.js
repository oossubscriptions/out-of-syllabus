/* Site content: everything the admin page can edit lives in content.json.
   This puts it on the page before the viewer starts. If the file is missing
   or broken, the wording already in index.html stays as it is. */
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const pad2 = n => String(n).padStart(2, '0');
const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen'];
const word = n => WORDS[n] || String(n);
const num = n => Number(n).toLocaleString('en-IN').replace(/,/g, ',');
const path = p => String(p || '').replace(/^\/+/, '');                       // uploads are stored beside the page
// the first media set comes in three sizes (-s, -m, -l); anything uploaded later is one file used everywhere
// a YouTube link in any of its usual shapes gives the video's id
export const ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/); return m ? m[1] : ''; };
export const sized = (p, v) => (/^media\/[^/]+-[sml]\.jpg$/.test(p) ? p.replace(/-[sml]\.jpg$/, `-${v}.jpg`) : p);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const set = (q, text, c) => { const n = $(q, c); if (n && text != null && text !== '') n.textContent = text; };
const chips = (ul, list) => { if (ul && Array.isArray(list)) ul.replaceChildren(...list.filter(Boolean).map(t => el('li', '', t))); };
const eyebrowKeep = (n, text) => { if (!n || !text) return; const b = $('b', n); n.textContent = ' ' + text; if (b) n.prepend(b); };

function apply(c) {
  const t = c.title || {}, h = c.hero || {};
  set('.gate__kicker', t.kicker); set('.gate__line', t.line);
  eyebrowKeep($('#top .eyebrow'), h.eyebrow);
  if (h.heading) { const h1 = $('#h-top'); h1.replaceChildren(); h.heading.split(/\n+/).forEach((l, i, a) => { h1.append(l + (i < a.length - 1 ? ' ' : '')); if (i < a.length - 1) h1.append(el('br')); }); }
  set('#top .lede', h.lede);

  const reel = $('#reel'), sr = c.showreel || {};
  if (sr.video) reel.dataset.src = path(sr.video);
  if (sr.poster) reel.poster = path(sr.poster);

  const sv = c.services || {};
  set('#h-services', sv.heading); set('#services .sub', sv.sub); set('#services .aside', sv.aside);
  $$('#services .svc').forEach((li, i) => { const d = (sv.items || [])[i]; if (!d) return;
    li.dataset.label = d.title || li.dataset.label;
    set('.step__tag', d.tag, li); set('h3', d.title, li); set('div > p:not(.step__tag)', d.text, li); chips($('.chips', li), d.chips);
    if (d.image) $('img', li).src = path(d.image); });

  const wk = c.work || {}, takes = (wk.takes || []).map(k => { const yt = ytId(k && k.youtube); return k && { ...k, yt, image: k.image || (yt ? `https://i.ytimg.com/vi/${yt}/maxresdefault.jpg` : '') }; }).filter(k => k && k.image).slice(0, 16);
  set('#h-work', wk.heading);
  const total = ((c.numbers || {}).items || [])[2], tot = total ? num(total.value) + '+' : '';
  if (takes.length >= 2) {
    const n = takes.length, ol = $('#work .takes');
    ol.replaceChildren(...takes.map((k, i) => {
      const tall = k.shape === 'tall', li = el('li', 'step take'), img = new Image();
      li.dataset.label = `Take ${pad2(i + 1)}`; if (tall) li.setAttribute('data-v', '');
      li.dataset.media = path(k.image); li.dataset.clip = k.yt ? '' : path(k.clip); if (k.yt) li.dataset.yt = k.yt; if (k.title) li.dataset.title = k.title;
      img.src = sized(path(k.image), 's'); img.alt = k.title ? `${k.title}, take ${pad2(i + 1)}` : `Still from an Out of Syllabus production, take ${pad2(i + 1)}`;
      img.width = tall ? 270 : 480; img.height = tall ? 480 : 270; img.loading = 'lazy'; img.decoding = 'async';
      const pn = el('p', 'take__n', 'Take '); pn.append(el('b', '', pad2(i + 1)));
      li.append(img, pn, el('p', 'take__f', tall ? '9:16 · Vertical' : '16:9 · Landscape'));
      return li; }));
    const lede = $('#work .tk-lede'); if (lede && lede.firstChild) lede.firstChild.nodeValue = `${word(n)} takes`;
    set('#work [data-count]', `${n} takes`); set('#viewer-count', `01 / ${pad2(n)}`);
    set('.cut__k', `End of roll · ${n}${tot ? ' of ' + tot : ''}`);
    set('.cut__p', `That was ${word(n).toLowerCase()} takes${tot ? ' out of ' + tot + ' delivered' : ''}.`);
    $('#work').style.setProperty('--len', (6.2 * (n + 2) / 12).toFixed(2));
  }
  set('.cut .btn', wk.endButton);

  const nm = c.numbers || {};
  set('#h-numbers', nm.heading);
  $$('#numbers .meters li').forEach((li, i) => { const d = (nm.items || [])[i]; if (!d) return;
    const b = $('b', li); b.dataset.countTo = d.value; b.textContent = num(d.value); set('span', d.label, li); });
  if (Array.isArray(nm.brands) && nm.brands.length) {
    $('#numbers .signals').replaceChildren(...nm.brands.filter(Boolean).map(x => {
      const b = typeof x === 'string' ? { name: x } : x, logo = path(b.logo);
      if (!logo) return el('li', '', b.name || '');
      const li = el('li', 'sig'), i = el('span', 'sig__logo');
      i.setAttribute('role', 'img'); i.setAttribute('aria-label', b.name || 'Brand'); i.title = b.name || '';
      i.style.setProperty('--logo', `url("${logo.replace(/"/g, '%22')}")`);
      li.append(i); return li; }));
    $('#numbers .signals').classList.toggle('signals--logos', nm.brands.some(x => x && x.logo));
    const first = (nm.items || [])[0];
    set('#numbers .eyebrow--sm', `Signal list · ${nm.brands.length}${first ? ` of the ${num(first.value)}+ brands` : ' brands'}`);
  }

  const pr = c.process || {}, steps = (pr.steps || []).filter(s => s && s.title);
  set('#h-process', pr.heading); set('#process .sub', pr.sub); set('#process .aside', pr.aside);
  if (steps.length >= 2) {
    $('#process .steps').replaceChildren(...steps.map((s, i) => { const li = el('li', 'step slate'); li.dataset.label = s.title;
      li.append(el('p', 'step__tag', `Scene 01 · Take ${i + 1} of ${steps.length}`), el('h3', '', s.title), el('p', '', s.text)); return li; }));
    set('#process [data-count]', `01 / ${pad2(steps.length)}`);
  }

  const pp = c.people || {}, quotes = (pp.quotes || []).filter(q => q && q.text);
  set('#h-people', pp.heading);
  const hp = $('#h-people');
  if (hp) { hp.dataset.main = hp.textContent; if (pp.clientsHeading) hp.dataset.clients = pp.clientsHeading; }
  const founders = $$('#people .person');
  founders.forEach((li, i) => { const d = (pp.founders || [])[i]; if (!d) return;
    li.dataset.label = d.name || li.dataset.label;
    set('.step__tag', `Chair ${pad2(i + 1)} · ${d.role}`, li); set('h3', d.name, li); set(':scope > p:not(.step__tag)', d.text, li); chips($('.chips', li), d.chips); });
  if (quotes.length) {
    $$('#people .quote').forEach(q => q.remove());
    const ol = $('#people .steps');
    quotes.forEach((q, i) => { const li = el('li', 'step quote'); li.dataset.label = `${q.name}, ${String(q.role || '').split(',').pop().trim()}`;
      const bq = el('blockquote'); bq.append(el('p', '', q.text));
      const by = el('p', 'quote__by'); by.append(el('b', '', q.name), ' ' + (q.role || ''));
      li.append(el('p', 'step__tag', `Client ${pad2(i + 1)}`), bq, by); ol.append(li); });
    set('#people [data-count]', `01 / ${pad2(founders.length + quotes.length)}`);
  }

  const fq = c.faq || {}, qa = (fq.items || []).filter(x => x && x.q);
  set('#h-faq', fq.heading);
  if (qa.length) $('#faq .notes').replaceChildren(...qa.map((x, i) => { const li = el('li', 'step note'), h3 = el('h3'), b = el('button', 'note__q');
    b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', `n${i + 1}`); b.append(el('b', '', `N${i + 1}`), x.q);
    const a = el('div', 'note__a'); a.id = `n${i + 1}`; a.append(el('p', '', x.a)); h3.append(b); li.append(h3, a); return li; }));

  const ct = c.contact || {};
  set('#h-contact', ct.heading);
  if (ct.phone) { const a = $('.form__send a'); a.textContent = ct.phone; a.href = 'tel:' + ct.phone.replace(/[^\d+]/g, ''); }
  const links = $$('.direct a');
  if (ct.email && links[0]) { links[0].textContent = ct.email; links[0].href = 'mailto:' + ct.email; }
  [ct.instagram, ct.linkedin, ct.youtube].forEach((u, i) => { const a = links[i + 1]; if (!a) return; if (u) a.href = u; else a.parentElement.remove(); });
}

export async function loadContent() {
  try {
    const r = await fetch('content.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const c = await r.json();
    apply(c);
    return c;
  } catch (e) { console.warn('content.json not applied:', e); return null; }
}
