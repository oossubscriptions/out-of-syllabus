/* Site editor for Out of Syllabus Productions.
   Reads and saves content.json in the site's GitHub repository, and uploads
   pictures and clips to media/uploads. The access key stays in this browser. */
(() => {
  const REPO = 'oossubscriptions/out-of-syllabus', BRANCH = 'main', API = 'https://api.github.com';
  const SITE = '../', MAX = 25 * 1024 * 1024, KEY = 'oos-admin-key';
  const DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);
  const app = document.getElementById('app');
  const S = { key: localStorage.getItem(KEY) || '', data: null, sha: '', dirty: false, busy: false, sec: 0, fresh: {}, open: {} };

  const YT = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/;
  const ytOf = u => (String(u || '').match(YT) || [])[1] || '';
  /* ---------- what can be edited, in plain words ---------- */
  const T = (name, label, o = {}) => ({ type: 'text', name, label, ...o });
  const L = (name, label, o = {}) => ({ type: 'long', name, label, ...o });
  const IMG = (name, label, o = {}) => ({ type: 'image', name, label, ...o });
  const VID = (name, label, o = {}) => ({ type: 'video', name, label, ...o });
  const TAGS = (name, label, o = {}) => ({ type: 'tags', name, label, ...o });
  const LIST = (name, label, fields, o = {}) => ({ type: 'list', name, label, fields, ...o });
  const SECTIONS = [
    { key: 'title', n: '00', label: 'Title card', help: 'The opening screen, before visitors step inside.', fields: [
      T('kicker', 'Small line above the name'), L('line', 'Line under the name')] },
    { key: 'hero', n: '01', label: 'Set overview', help: 'The first stop: headline, intro and the showreel on the monitor.', fields: [
      T('eyebrow', 'Small line'), L('heading', 'Headline', { hint: 'Press Enter where the headline should break onto a new line.' }), L('lede', 'Intro paragraph'),
      VID('video', 'Showreel video', { at: 'showreel', hint: 'MP4, up to 25 MB.' }), IMG('poster', 'Showreel still', { at: 'showreel', hint: 'Wide picture shown before the reel plays.' })] },
    { key: 'services', n: '02', label: 'Services', help: 'The three lights. There are always three, one per lamp on the set.', fields: [
      T('heading', 'Heading'), T('sub', 'Line under the heading'),
      LIST('items', 'The three services', [T('title', 'Name'), T('tag', 'Small label'), L('text', 'Description'), TAGS('chips', 'Tags', { max: 4 }), IMG('image', 'Picture', { tall: true, hint: 'Tall picture (9:16).' })], { min: 3, max: 3, one: 'service', title: 'title', pic: 'image' }),
      L('aside', 'Note at the bottom')] },
    { key: 'work', n: '03', label: 'Selected takes', help: 'Your work. Visitors fly through these in the order shown here.', fields: [
      T('heading', 'Heading'),
      LIST('takes', 'Takes', [{ type: 'pick', name: 'shape', label: 'Shape', options: [['wide', 'Wide (16:9)'], ['tall', 'Tall (9:16)']] }, T('title', 'Title (optional)', { hint: 'Shown when the take is opened large, for example the brand and film name.' }), T('youtube', 'YouTube link', { hint: 'Paste a YouTube or Shorts link to play that video. No upload needed.', check: v => !v || YT.test(v) || 'That does not look like a YouTube link.' }), IMG('image', 'Picture', { hint: 'With a YouTube link this is optional: leave it empty to use the video\'s own thumbnail.' }), VID('clip', 'Or upload a clip', { optional: true, hint: 'MP4, up to 25 MB. Ignored when there is a YouTube link.' })],
        { min: 4, max: 16, one: 'take', title: (d, i) => `Take ${String(i + 1).padStart(2, '0')} · ${d.title || (d.shape === 'tall' ? 'Tall' : 'Wide')}${ytOf(d.youtube) ? ' · YouTube' : d.clip ? ' · with clip' : ''}`, pic: d => d.image || (ytOf(d.youtube) ? `https://i.ytimg.com/vi/${ytOf(d.youtube)}/mqdefault.jpg` : ''), blank: { shape: 'wide', title: '', youtube: '', image: '', clip: '' } }),
      T('endButton', 'Button on the end card')] },
    { key: 'numbers', n: '04', label: 'Numbers and brands', help: 'What the monitor says, and the brands you have worked with.', fields: [
      T('heading', 'Heading'),
      LIST('items', 'The three numbers', [{ type: 'number', name: 'value', label: 'Number' }, T('label', 'What it counts')], { min: 3, max: 3, one: 'number', title: d => `${d.value}+ ${d.label}` }),
      LIST('brands', 'Brands, biggest first', [T('name', 'Brand name'), IMG('logo', 'Logo', { optional: true, contain: true, hint: 'PNG with a transparent background. The site shows it in one colour. Without a logo the name is shown as text.' })], { min: 1, max: 24, one: 'brand', title: 'name', pic: 'logo', contain: true, blank: { name: '', logo: '' } })] },
    { key: 'process', n: '05', label: 'Process', help: 'The steps from brief to delivery, shown on the slate.', fields: [
      T('heading', 'Heading'), T('sub', 'Line under the heading'),
      LIST('steps', 'Steps', [T('title', 'Step'), L('text', 'Description')], { min: 3, max: 8, one: 'step', title: 'title', blank: { title: '', text: '' } }),
      L('aside', 'Note at the bottom')] },
    { key: 'people', n: '06', label: 'People and quotes', help: 'The two chairs, and what clients say.', fields: [
      T('heading', 'Heading'), T('clientsHeading', 'Heading on the client quotes', { hint: 'Shown in place of the heading while a client quote is on screen.' }),
      LIST('founders', 'The two chairs', [T('name', 'Name'), T('role', 'Role'), L('text', 'Description'), TAGS('chips', 'Tags', { max: 4 })], { min: 2, max: 2, one: 'person', title: 'name' }),
      LIST('quotes', 'Client quotes', [L('text', 'Quote'), T('name', 'Name'), T('role', 'Role and company', { hint: 'End with the company, after a comma.' })], { min: 1, max: 6, one: 'quote', title: 'name', blank: { text: '', name: '', role: '' } })] },
    { key: 'faq', n: '07', label: 'FAQ', help: 'Questions people ask before booking.', fields: [
      T('heading', 'Heading'),
      LIST('items', 'Questions', [T('q', 'Question'), L('a', 'Answer')], { min: 2, max: 10, one: 'question', title: 'q', blank: { q: '', a: '' } })] },
    { key: 'contact', n: '08', label: 'Contact', help: 'How people reach you.', fields: [
      T('heading', 'Heading'), T('phone', 'Phone'), T('email', 'Email that receives briefs', { hint: 'If you change this, the form service emails the new address a one-time link to confirm it. Briefs arrive only after that link is clicked.' }),
      T('instagram', 'Instagram link'), T('linkedin', 'LinkedIn link'), T('youtube', 'YouTube link')] },
  ];

  /* ---------- small helpers ---------- */
  const h = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c));
    return n;
  };
  const rel = p => String(p || '').replace(/^\/+/, '');
  const view = p => (/^https?:/.test(p) ? p : p ? (S.fresh[rel(p)] || SITE + rel(p).replace(/-l\.jpg$/, m => (/^media\/[^/]+-l\.jpg$/.test(rel(p)) ? '-s.jpg' : m))) : '');
  const fileName = p => rel(p).split('/').pop();
  let toastT = 0;
  function toast(msg, bad) { document.querySelector('.toast')?.remove(); const t = h('div', { class: 'toast' + (bad ? ' is-bad' : ''), role: 'status' }, msg); document.body.append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), bad ? 7000 : 3500); }
  const touch = () => { S.dirty = true; paintState(); };
  addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- GitHub ---------- */
  async function gh(path, opt = {}) {
    const r = await fetch(API + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + S.key, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).message || r.statusText); e.status = r.status; throw e; }
    return r.json();
  }
  const b64text = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
  const textb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const fileb64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
  async function load() {
    if (DEMO) { S.data = await (await fetch(SITE + 'content.json', { cache: 'no-store' })).json(); tidy(); return; }
    const f = await gh(`/repos/${REPO}/contents/content.json?ref=${BRANCH}`);
    S.data = JSON.parse(textb64(f.content)); S.sha = f.sha; tidy();
  }
  const tidy = () => { const n = S.data.numbers; if (n && Array.isArray(n.brands)) n.brands = n.brands.map(b => (typeof b === 'string' ? { name: b, logo: '' } : b)); };
  async function publish() {
    const bad = check(); if (bad) return toast(bad, true);
    S.busy = true; paintState();
    try {
      const body = JSON.stringify(S.data, null, 2) + '\n';
      if (DEMO) { console.log(body); await new Promise(r => setTimeout(r, 500)); }
      else { const r = await gh(`/repos/${REPO}/contents/content.json`, { method: 'PUT', body: JSON.stringify({ message: 'Site editor: update content', content: b64text(body), sha: S.sha, branch: BRANCH }) }); S.sha = r.content.sha; }
      S.dirty = false; toast('Published. The live site updates in about a minute.');
    } catch (e) { toast(e.status === 409 ? 'Someone else saved changes just now. Reload this page, then make your edit again.' : 'Could not publish: ' + e.message, true); }
    S.busy = false; paintState();
  }
  async function upload(file, kind) {
    if (kind === 'image' && !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Pictures need to be JPG, PNG or WebP.');
    if (kind === 'video' && file.type !== 'video/mp4') throw new Error('Clips need to be MP4.');
    if (file.size > MAX) throw new Error(`That file is ${(file.size / 1048576).toFixed(0)} MB. The limit is 25 MB.`);
    const safe = file.name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'file';
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4' }[file.type];
    const path = `media/uploads/${Date.now().toString(36)}-${safe}.${ext}`;
    if (!DEMO) await gh(`/repos/${REPO}/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: 'Site editor: upload ' + file.name, content: await fileb64(file), branch: BRANCH }) });
    S.fresh[path] = URL.createObjectURL(file);
    return '/' + path;
  }
  function check() {
    for (const s of SECTIONS) for (const f of s.fields) {
      if (f.type !== 'list') continue;
      const a = (S.data[f.at || s.key] || {})[f.name] || [];
      if (a.length < f.min) return `${s.label}: needs at least ${f.min} ${f.one}s.`;
      for (let i = 0; i < a.length; i++) for (const x of f.fields) { const v = a[i][x.name]; if (x.check && x.check(v) !== true && x.check(v)) return `${s.label}: ${f.one} ${i + 1}: ${x.check(v)}`; if (x.type === 'image' && !x.optional && !v && !ytOf(a[i].youtube)) return `${s.label}: ${f.one} ${i + 1} needs a picture or a YouTube link.`; }
    }
    return '';
  }

  /* ---------- fields ---------- */
  let uid = 0;
  function field(f, obj, redraw) {
    const id = 'f' + (++uid), val = obj[f.name];
    const wrap = (...kids) => h('div', { class: 'field' }, ...kids, f.hint && h('span', { class: 'hint' }, f.hint));
    if (f.type === 'text') return wrap(h('label', { for: id }, f.label), h('input', { id, type: 'text', value: val ?? '', oninput: e => { obj[f.name] = e.target.value; touch(); e.target.closest('.item')?._retitle?.(); }, onchange: f.check ? redraw : null }));
    if (f.type === 'long') return wrap(h('label', { for: id }, f.label), (() => { const t = h('textarea', { id, rows: 3, oninput: e => { obj[f.name] = e.target.value; touch(); } }); t.value = val ?? ''; return t; })());
    if (f.type === 'number') return wrap(h('label', { for: id }, f.label), h('input', { id, type: 'number', min: 0, value: val ?? 0, oninput: e => { obj[f.name] = Math.max(0, parseInt(e.target.value, 10) || 0); touch(); e.target.closest('.item')?._retitle?.(); } }));
    if (f.type === 'pick') { const s = h('select', { id, onchange: e => { obj[f.name] = e.target.value; touch(); redraw(); } }, f.options.map(([v, l]) => h('option', { value: v, selected: v === val }, l))); return wrap(h('label', { for: id }, f.label), s); }
    if (f.type === 'tags') {
      const list = Array.isArray(val) ? val : (obj[f.name] = []);
      const add = e => { const v = e.target.value.trim(); if (!v) return; if (f.max && list.length >= f.max) return toast(`Up to ${f.max} here.`, true); list.push(v); touch(); redraw(); };
      return wrap(h('span', { class: 'lab' }, f.label), h('div', { class: 'tags' }, list.map((t, i) => h('span', {}, t, h('button', { type: 'button', 'aria-label': 'Remove ' + t, onclick: () => { list.splice(i, 1); touch(); redraw(); } }, '×'))),
        (!f.max || list.length < f.max) && h('input', { type: 'text', placeholder: 'Add one and press Enter', 'aria-label': 'Add to ' + f.label, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); add(e); } }, onblur: add })));
    }
    if (f.type === 'image' || f.type === 'video') {
      const isV = f.type === 'video', tall = f.tall || obj.shape === 'tall';
      const thumb = h('div', { class: 'media__thumb' + (tall ? ' is-tall' : '') });
      if (!val) thumb.textContent = isV ? 'No clip' : 'No picture';
      else if (isV) thumb.append(h('video', { src: view(val) + '#t=0.5', muted: true, playsinline: true, preload: 'metadata', onmouseenter: e => e.target.play().catch(() => {}), onmouseleave: e => e.target.pause() }));
      else { thumb.style.backgroundImage = `url("${view(val)}")`; if (f.contain) thumb.style.backgroundSize = '80% auto'; }
      const input = h('input', { type: 'file', accept: isV ? 'video/mp4' : 'image/jpeg,image/png,image/webp', hidden: true, onchange: async e => {
        const file = e.target.files[0]; if (!file) return;
        btn.disabled = true; btn.textContent = 'Uploading…';
        try { obj[f.name] = await upload(file, f.type); touch(); toast('Uploaded. Press Publish to put it on the site.'); } catch (err) { toast(err.message, true); }
        redraw();
      } });
      const btn = h('button', { type: 'button', class: 'btn btn--sm', onclick: () => input.click() }, val ? 'Replace' : 'Upload');
      return wrap(h('span', { class: 'lab' }, f.label), h('div', { class: 'media' }, thumb, h('div', {}, val && h('p', { class: 'media__name' }, fileName(val)), h('div', { class: 'media__btns' }, btn, input,
        val && isV && h('a', { class: 'btn btn--sm btn--quiet', href: view(val), target: '_blank', rel: 'noopener' }, 'Play'),
        val && f.optional && h('button', { type: 'button', class: 'btn btn--sm btn--quiet', onclick: () => { obj[f.name] = ''; touch(); redraw(); } }, 'Remove')))));
    }
    if (f.type === 'list') {
      const a = Array.isArray(val) ? val : (obj[f.name] = []), fixed = f.min === f.max, okey = f.name;
      const title = (d, i) => (typeof f.title === 'function' ? f.title(d, i) : d[f.title]) || `New ${f.one}`;
      const move = (i, d) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; if (S.open[okey] === i) S.open[okey] = j; touch(); redraw(); };
      return h('div', { class: 'field' }, h('span', { class: 'lab' }, `${f.label}${fixed ? '' : ` (${a.length})`}`), h('div', { class: 'items' }, a.map((d, i) => {
        const open = S.open[okey] === i, tEl = h('span', { class: 'item__t' }, title(d, i));
        const it = h('div', { class: 'item' + (open ? ' is-open' : '') },
          h('div', { class: 'item__head', onclick: e => { if (e.target.closest('button')) return; S.open[okey] = open ? -1 : i; redraw(); } },
            h('span', { class: 'item__n' }, String(i + 1).padStart(2, '0')),
            f.pic && (pv => h('span', { class: 'item__pic', style: pv ? `background-image:url("${view(pv)}")${f.contain ? ';background-size:84% auto' : ''}` : '' }))(typeof f.pic === 'function' ? f.pic(d) : d[f.pic]),
            tEl,
            !fixed && h('button', { type: 'button', class: 'btn btn--sm btn--quiet', 'aria-label': 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
            !fixed && h('button', { type: 'button', class: 'btn btn--sm btn--quiet', 'aria-label': 'Move down', disabled: i === a.length - 1, onclick: () => move(i, 1) }, '↓'),
            !fixed && h('button', { type: 'button', class: 'btn btn--sm btn--quiet', 'aria-label': 'Remove', disabled: a.length <= f.min, onclick: () => { if (!confirm(`Remove this ${f.one}?`)) return; a.splice(i, 1); S.open[okey] = -1; touch(); redraw(); } }, 'Remove'),
            h('button', { type: 'button', class: 'btn btn--sm', 'aria-expanded': String(open), onclick: () => { S.open[okey] = open ? -1 : i; redraw(); } }, open ? 'Close' : 'Edit')),
          open && h('div', { class: 'item__body' }, f.fields.map(x => field(x, d, redraw))));
        it._retitle = () => { tEl.textContent = title(d, i); };
        return it;
      })),
      !fixed && h('button', { type: 'button', class: 'btn add', disabled: a.length >= f.max, onclick: () => { a.push({ ...f.blank }); S.open[okey] = a.length - 1; touch(); redraw(); } }, `+ Add a ${f.one}`),
      !fixed && a.length >= f.max && h('span', { class: 'hint' }, `That's the most the set can hold (${f.max}).`));
    }
  }

  /* ---------- screens ---------- */
  function paintState() {
    const s = document.querySelector('.state'), b = document.querySelector('#publish');
    if (!s) return;
    s.className = 'state' + (S.dirty ? ' is-dirty' : '');
    s.textContent = S.busy ? 'Publishing…' : S.dirty ? 'Changes not published yet' : 'Everything is published';
    b.disabled = S.busy || !S.dirty;
  }
  function editor() {
    const sec = SECTIONS[S.sec], y = scrollY;
    const redraw = () => editor();
    const simple = sec.fields.filter(f => f.type !== 'list'), lists = sec.fields.filter(f => f.type === 'list');
    const at = f => (S.data[f.at || sec.key] ||= {});
    app.replaceChildren(
      h('header', { class: 'top' },
        h('p', { class: 'top__brand' }, 'Out of Syllabus', h('b', {}, DEMO ? 'Site editor · practice mode, nothing is saved' : 'Site editor')),
        h('span', { class: 'state' }),
        h('a', { class: 'btn', href: SITE, target: '_blank', rel: 'noopener' }, 'View site'),
        h('button', { type: 'button', class: 'btn btn--main', id: 'publish', onclick: publish }, 'Publish'),
        !DEMO && h('button', { type: 'button', class: 'btn', onclick: () => { if (S.dirty && !confirm('You have changes that are not published. Sign out anyway?')) return; localStorage.removeItem(KEY); S.key = ''; S.dirty = false; door(); } }, 'Sign out')),
      h('div', { class: 'wrap' },
        h('nav', { class: 'nav', 'aria-label': 'Parts of the site' }, SECTIONS.map((s, i) => h('button', { type: 'button', 'aria-current': String(i === S.sec), onclick: () => { S.sec = i; S.open = {}; editor(); scrollTo(0, 0); } }, h('i', {}, s.n), s.label))),
        h('main', { class: 'pane' }, h('h2', {}, sec.label), h('p', { class: 'pane__help' }, sec.help),
          simple.length ? h('div', { class: 'card' }, simple.map(f => field(f, at(f), redraw))) : null,
          lists.map(f => h('div', { class: 'card' }, field(f, at(f), redraw))))));
    paintState(); scrollTo(0, y);
  }
  function door(err) {
    const input = h('input', { id: 'key', type: 'password', autocomplete: 'off', placeholder: 'github_pat_…' });
    const go = async e => {
      e.preventDefault(); S.key = input.value.trim(); if (!S.key) return;
      app.replaceChildren(h('div', { class: 'loading' }, 'Opening the editor…'));
      try { const r = await gh(`/repos/${REPO}`); if (!r.permissions || !r.permissions.push) throw new Error('This key can read the site but not change it. Create it again with Contents set to "Read and write".'); await load(); localStorage.setItem(KEY, S.key); editor(); }
      catch (x) { S.key = ''; door(x.status === 401 ? 'That key was not accepted. Check you copied all of it.' : x.message); }
    };
    app.replaceChildren(h('div', { class: 'door' }, h('form', { class: 'door__card', onsubmit: go },
      h('p', { class: 'door__brand' }, 'Out of Syllabus Productions'), h('h1', {}, 'Site editor'),
      h('p', {}, 'Change the words, pictures and clips on the website.'),
      h('label', { for: 'key' }, 'Access key'), input,
      h('button', { class: 'btn btn--main', type: 'submit' }, 'Open the editor'),
      err && h('p', { class: 'door__err', role: 'alert' }, err),
      h('details', {}, h('summary', {}, 'Where do I get an access key?'), h('ol', {},
        h('li', {}, 'On github.com open Settings → Developer settings → Personal access tokens → Fine-grained tokens.'),
        h('li', {}, 'Generate a new token for the out-of-syllabus repository only.'),
        h('li', {}, 'Under Repository permissions set Contents to "Read and write".'),
        h('li', {}, 'Copy the token and paste it here. This browser remembers it.'))))));
    input.focus();
  }
  (async () => {
    if (!DEMO && !S.key) return door();
    app.replaceChildren(h('div', { class: 'loading' }, 'Opening the editor…'));
    try { await load(); editor(); } catch (e) { if (DEMO) app.replaceChildren(h('div', { class: 'loading' }, 'Could not open: ' + e.message)); else { localStorage.removeItem(KEY); S.key = ''; door(e.status === 401 ? 'Your access key has expired. Paste a new one.' : e.message); } }
  })();
})();
