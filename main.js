/* =========================================================
   Out of Syllabus Productions · Concept I · The scan
   A film set captured as a point cloud. Scroll flies the camera
   through it; every section is a survey callout on one object.
   Without WebGL, GSAP or motion, the page stays a plain document.
   ========================================================= */

import { loadContent, sized } from './content.js?v=12';
const CONTENT = await loadContent();                         // the editable wording and media go on the page before anything reads it

const root = document.documentElement;
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const pad2 = n => String(n).padStart(2, '0');

let viewer = null;

/* ---------------------------------------------------------
   Content behaviour that works with or without the viewer
   --------------------------------------------------------- */
const MAIL = (CONTENT && CONTENT.contact && CONTENT.contact.email) || 'business@outofsyllabusproductions.com';
const reel = $('#reel');
const reelSrc = () => (innerWidth < 760 ? reel.dataset.src.replace(/^(media\/[^/]+)-720\.mp4$/, '$1-480.mp4') : reel.dataset.src);   // the first reel has a lighter phone copy
const armReel = () => { if (!reel.getAttribute('src')) reel.src = reelSrc(); };

const snd = $('#snd');
snd.addEventListener('click', () => {
  armReel();
  reel.muted = !reel.muted;
  if (!reel.muted) reel.play().catch(() => {});
});
const syncSnd = () => {
  snd.setAttribute('aria-pressed', String(!reel.muted));
  snd.textContent = reel.muted ? 'Sound off' : 'Sound on';
};
reel.addEventListener('volumechange', syncSnd);

// full screen: the monitor grows to fill the page, so it works in every browser (in-app ones too);
// where the browser also allows real full screen, its own bars are hidden as well
const feedBox = $('#feed'), fullBtn = $('#full');
const reelIsFull = () => root.classList.contains('reel-full');
const nativeFull = () => document.fullscreenElement || document.webkitFullscreenElement;
function reelFull(on) {
  if (on === reelIsFull()) return;
  root.classList.toggle('reel-full', on);
  fullBtn.textContent = on ? 'Close' : 'Full screen';
  fullBtn.setAttribute('aria-label', on ? 'Close full screen' : 'Play the showreel full screen');
  if (on) {
    feedBox.setAttribute('data-lenis-prevent', '');
    armReel();
    reel.muted = false;
    reel.play().catch(() => {});
    reel.controls = true;
    try {
      const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
      const p = rq && rq.call(el);
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* refused: the page-sized monitor is the full screen */ }
  } else {
    feedBox.removeAttribute('data-lenis-prevent');
    reel.controls = root.classList.contains('flat');
    try { if (nativeFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* already out */ }
  }
}
let hadNative = false;
['fullscreenchange', 'webkitfullscreenchange'].forEach(n => document.addEventListener(n, () => {
  if (nativeFull()) hadNative = true;
  else if (hadNative) { hadNative = false; reelFull(false); }   // Esc or the browser's own exit closes the monitor too
}));
fullBtn.addEventListener('click', () => reelFull(!reelIsFull()));
reel.addEventListener('click', e => { if (root.classList.contains('motion') && !reelIsFull()) { e.preventDefault(); reelFull(true); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && reelIsFull()) { e.stopImmediatePropagation(); reelFull(false); } }, true);
['wheel', 'touchmove'].forEach(n => feedBox.addEventListener(n, e => { if (reelIsFull()) e.stopPropagation(); }));

// in-page links: land on the stop, set the hash, move focus
function goTo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (viewer) viewer.jump(el);
  else el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  history.replaceState(null, '', '#' + id);
  el.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  let id = a.getAttribute('href').slice(1);
  if (id === 'main') id = 'top';
  if (id === 'top' && viewer && a.classList.contains('hud__logo')) id = 'gate';   // with the viewer running, the logo goes back to the title card
  if (!document.getElementById(id)) return;
  e.preventDefault();
  goTo(id);
});

// scan notes (FAQ)
const notes = $$('.note');
function openNote(i, on = true) {
  notes.forEach((n, k) => {
    const open = on && k === i;
    n.classList.toggle('is-open', open);
    $('.note__q', n).setAttribute('aria-expanded', String(open));
  });
}
notes.forEach((n, i) => $('.note__q', n).addEventListener('click', () => {
  if (viewer) { openNote(i); viewer.toStep('faq', i); }
  else openNote(i, !n.classList.contains('is-open'));
}));

/* ---------------------------------------------------------
   Takes open large: the clip where one exists, the still otherwise
   --------------------------------------------------------- */
const ICON = {
  prev: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5"/></svg>',
  next: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 3l5 5-5 5"/></svg>',
  play: '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2 1l7 4-7 4z"/></svg>',
  open: '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M0 0h4v1.4H1.4V4H0zM10 10H6V8.6h2.6V6H10z"/></svg>',
};
const TAKES = $$('.take').map((el, i) => {
  const media = el.dataset.media;
  const clip = el.dataset.clip || '', yt = el.dataset.yt || '', plays = !!(clip || yt);
  const img = $('img', el);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'take__open';
  btn.setAttribute('aria-label', `${plays ? 'Play' : 'View'} take ${pad2(i + 1)} large`);
  img.replaceWith(btn);
  btn.appendChild(img);
  btn.insertAdjacentHTML('beforeend', `<span class="take__badge" aria-hidden="true">${plays ? ICON.play + 'Play take' : ICON.open + 'View large'}</span>`);
  btn.addEventListener('click', () => openTake(i));
  return { el, btn, img, media, clip, yt, title: (el.dataset.title || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), tall: el.hasAttribute('data-v'), fmt: $('.take__f', el).textContent.trim() };
});
const vw = { el: $('#viewer'), stage: $('#viewer-stage'), title: $('#viewer-title'), count: $('#viewer-count'), k: -1 };
const behind = ['.skip', '#hud', '#rail', '#inst', '#main'].map(q => $(q));
function dropClip() {
  const v = $('video', vw.stage);
  if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
  vw.stage.textContent = '';
}
function showLarge(k) {
  const n = TAKES.length;
  k = (k + n) % n;
  vw.k = k;
  const tk = TAKES[k], side = innerWidth < 760 ? 900 : 1600;
  vw.title.innerHTML = `Take <b>${pad2(k + 1)}</b><span>${tk.title || tk.fmt} · ${tk.yt ? 'YouTube' : tk.clip ? 'Clip' : 'Still'}</span>`;
  vw.count.textContent = `${pad2(k + 1)} / ${pad2(n)}`;
  dropClip();
  const still = sized(tk.media, 'l');
  vw.stage.insertAdjacentHTML('beforeend', '<p class="viewer__wait" aria-hidden="true">Loading take</p>');
  let node;
  if (tk.yt) {
    node = document.createElement('iframe');
    node.className = 'viewer__yt' + (tk.tall ? ' is-tall' : '');
    node.title = `Take ${pad2(k + 1)}, video`;
    node.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    node.allowFullscreen = true;
    node.referrerPolicy = 'strict-origin-when-cross-origin';
    node.src = `https://www.youtube-nocookie.com/embed/${tk.yt}?autoplay=1&rel=0&playsinline=1`;
  } else if (tk.clip) {
    node = document.createElement('video');
    node.controls = true; node.loop = true; node.muted = true; node.playsInline = true;
    node.setAttribute('playsinline', '');
    node.setAttribute('aria-label', `Take ${pad2(k + 1)}, clip`);
    node.poster = still;
    node.src = tk.clip;
    node.play().catch(() => {});
  } else {
    node = new Image();
    node.alt = tk.img.alt;
    node.addEventListener('load', () => {
      if (node.naturalWidth < 900) { node.style.maxWidth = node.naturalWidth * 1.5 + 'px'; node.style.maxHeight = node.naturalHeight * 1.5 + 'px'; }
      node.classList.add('is-ready');
    });
    node.src = still;
  }
  vw.stage.appendChild(node);
}
function openTake(k) {
  if (!vw.el.hidden) return;
  vw.el.hidden = false;
  root.classList.add('is-viewing');
  behind.forEach(el => { if (el) el.inert = true; });
  if (viewer) viewer.pause(true);
  showLarge(k);
  $('#viewer-close').focus();
}
function closeTake() {
  if (vw.el.hidden) return;
  dropClip();
  vw.el.hidden = true;
  root.classList.remove('is-viewing');
  behind.forEach(el => { if (el) el.inert = false; });
  const btn = TAKES[vw.k].btn;
  if (viewer) { viewer.pause(false); viewer.toStep('work', vw.k + 1); btn.focus({ preventScroll: true }); }
  else { btn.focus({ preventScroll: true }); btn.scrollIntoView({ block: 'nearest' }); }
}
$('#viewer-close').addEventListener('click', closeTake);
$('#viewer-prev').addEventListener('click', () => showLarge(vw.k - 1));
$('#viewer-next').addEventListener('click', () => showLarge(vw.k + 1));

document.addEventListener('keydown', e => {
  if (!vw.el.hidden) {
    const onClip = e.target.closest && e.target.closest('video');
    if (e.key === 'Escape') { e.preventDefault(); closeTake(); }
    else if (e.key === 'ArrowRight' && !onClip) { e.preventDefault(); showLarge(vw.k + 1); }
    else if (e.key === 'ArrowLeft' && !onClip) { e.preventDefault(); showLarge(vw.k - 1); }
    return;
  }
  if (viewer) viewer.key(e);
});

// the brief: builds an email in the visitor's own mail app
const form = $('#brief');
const formMsg = $('#form-msg');
function say(text, kind) {
  formMsg.hidden = false;
  formMsg.className = 'form__msg ' + kind;
  formMsg.textContent = text;
}
function mark(el, bad) {
  if (bad) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'form-msg'); }
  else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
}
form.addEventListener('input', e => { if (e.target.matches('[aria-invalid]')) mark(e.target, false); });
let sending = false;
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  const data = new FormData(form);
  const v = k => String(data.get(k) || '').trim();
  const nameEl = $('#f-name'), mailEl = $('#f-email');
  const badName = v('name').length < 2;
  const badMail = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'));
  mark(nameEl, badName);
  mark(mailEl, badMail);
  if (badName || badMail) {
    say(badName && badMail ? 'Two readings missing: we need your name and an email we can reply to.'
      : badName ? 'One reading missing: we need your name.'
      : 'One reading missing: we need an email we can reply to.', 'is-err');
    (badName ? nameEl : mailEl).focus();
    return;
  }
  const lines = [
    `Name: ${v('name')}`,
    v('company') && `Company: ${v('company')}`,
    `Looking for: ${v('type')}`,
    v('when') && `Needed by: ${v('when')}`,
    v('budget') && `Budget: ${v('budget')}`,
    `Reply to: ${v('email')}`,
    v('message') && `\n${v('message')}`,
  ].filter(Boolean);
  const subject = `New brief: ${v('type').toLowerCase()} for ${v('company') || v('name')}`;
  if (v('website')) { say('Brief sent. We will reply within a working day.', 'is-ok'); return; }   // a filled trap field means a bot
  const btn = $('button[type=submit]', form), label = btn.textContent;
  sending = true; btn.disabled = true; btn.textContent = 'Sending…';
  let sent = false;
  try {
    // the brief goes to the studio's inbox through FormSubmit; the address has to be confirmed there once
    const r = await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(MAIL), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: subject, _template: 'table', _captcha: 'false', _replyto: v('email'),
        Name: v('name'), Company: v('company') || '-', 'Looking for': v('type'), 'Needed by': v('when') || '-', Budget: v('budget') || '-', Email: v('email'), Message: v('message') || '-' }),
    });
    const j = await r.json().catch(() => ({}));
    sent = r.ok && String(j.success) === 'true';
  } catch (err) { sent = false; }
  sending = false; btn.disabled = false; btn.textContent = label;
  if (sent) { form.reset(); say('Brief sent. We will reply within a working day.', 'is-ok'); return; }
  // the service did not take it: fall back to the visitor's own email app so the brief is not lost
  location.href = `mailto:${MAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  say("We couldn't send it from here, so your email app should have opened with the brief filled in. If it didn't, write to " + MAIL + ".", 'is-err');
});
$('#f-msg').setAttribute('data-lenis-prevent', '');

/* ---------------------------------------------------------
   Boot: only switch the viewer on when everything is really there
   --------------------------------------------------------- */
function flat() {
  root.classList.add('flat');
  reel.controls = true;
  armReel();
}

(async function boot() {
  if (root.classList.contains('flat') || reduced || innerHeight < 560 || !window.gsap || !window.ScrollTrigger) return flat();
  let gaveUp = false;
  const giveUp = setTimeout(() => { gaveUp = true; flat(); }, 6000);
  let THREE, renderer;
  try {
    THREE = await import('three');
    await Promise.race([document.fonts.load('400 96px Michroma'), new Promise(r => setTimeout(r, 900))]).catch(() => {});
    if (gaveUp) return;
    renderer = new THREE.WebGLRenderer({ canvas: $('#world'), antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch (err) {
    clearTimeout(giveUp);
    if (!gaveUp) flat();
    return;
  }
  clearTimeout(giveUp);
  root.classList.add('motion');
  try { viewer = startViewer(THREE, renderer); }
  catch (err) { console.error(err); root.classList.remove('motion'); flat(); }
})();

/* =========================================================
   THE VIEWER
   ========================================================= */
function startViewer(THREE, renderer) {
  const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  let W = innerWidth, H = innerHeight, phone = W < 760, heroRest = 0;
  const Q = phone ? 0.34 : (W < 1100 ? 0.62 : 1);
  const baseDpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
  let dpr = baseDpr;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const raw = hex => { const n = parseInt(hex.slice(1), 16); return V((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  // brand colours: the green of the logo is the room, the beige is the light in it
  const BG = raw('#056061'), BG_MODE = raw('#021c1d'), ICE = raw('#f9f8da'), ACC = raw('#fffdf0');
  const ACC_ADD = V(Math.max(0, ACC.x - BG.x), Math.max(0, ACC.y - BG.y), Math.max(0, ACC.z - BG.z));   // for a layer added onto the green
  const clearCol = new THREE.Color();
  let bgK = -1;

  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x056061, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 90);

  const lenis = window.Lenis ? new window.Lenis({ lerp: 0.1, smoothWheel: true }) : null;
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
  }

  /* ---------- the set, as points ---------- */
  const world = buildWorld(THREE, Q);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(world.P, 3));
  geo.setAttribute('aData', new THREE.BufferAttribute(world.D, 4));
  geo.setAttribute('aExtra', new THREE.BufferAttribute(world.E, 2));
  geo.boundingSphere = new THREE.Sphere(V(0, 1, 1), 40);
  const TOTAL = world.P.length / 3;

  const U = {
    uTime: { value: 0 }, uScan: { value: -99 }, uScan2: { value: 99 }, uGc: { value: V(.3, 2.7, -.2) }, uGr: { value: V(.7526, 0, .6585) }, uPx: { value: dpr }, uScale: { value: 1000 }, uSize: { value: 0.0135 },
    uFocus: { value: new THREE.Vector2(-9, -9) }, uFocusAmt: { value: 0 },
    uGlow: { value: V(.42, .42, .42) }, uRays: { value: V(0, 0, 0) },
    uRayO: { value: V(0, 0, 0) }, uRayD: { value: V(0, 0, -1) }, uBeam: { value: 0 },
    uDepth: { value: 0 }, uTherm: { value: 0 },
    uIce: { value: ICE }, uAcc: { value: ACC }, uBg: { value: BG.clone() },
    uPulse: { value: -1 }, uOrigin: { value: world.station.clone() },
    uClap: { value: 0.34 }, uHinge: { value: world.hinge }, uAxis: { value: world.hingeAxis },
    uTake: { value: 0 }, uFlash: { value: 0 }, uSubject: { value: 1 }, uGain: { value: 1 },
    uForm: { value: 1 }, uNameA: { value: .4 },
    uLit: { value: V(1, 1, 1) }, uGateC: { value: V(0, 0, 0) }, uGateR: { value: V(1, 0, 0) }, uGateW: { value: 1 },
    uTorch: { value: new THREE.Vector2(0, 0) }, uTorchA: { value: 0 }, uAspect: { value: 1 },
  };

  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aData;
      attribute vec2 aExtra;
      attribute vec4 aHome;
      uniform float uForm, uNameA, uGateW, uTorchA, uAspect;
      uniform vec3 uLit, uGateC, uGateR;
      uniform vec2 uTorch;
      uniform float uTime, uScan, uScan2, uPx, uScale, uSize;
      uniform vec3 uGc, uGr;
      uniform vec2 uFocus;
      uniform float uFocusAmt;
      uniform vec3 uGlow, uRays;
      uniform vec3 uRayO, uRayD;
      uniform float uBeam, uDepth, uTherm;
      uniform vec3 uIce, uAcc, uBg;
      uniform float uPulse;
      uniform vec3 uOrigin;
      uniform float uClap;
      uniform vec3 uHinge, uAxis;
      uniform float uTake, uFlash, uSubject, uGain;
      varying vec3 vCol;
      varying float vA;

      float pick(vec3 v, float i){ return i < .5 ? v.x : (i < 1.5 ? v.y : v.z); }
      vec3 thermal(float t){
        vec3 c0 = vec3(.06,.03,.2), c1 = vec3(.42,.08,.56), c2 = vec3(.9,.22,.22), c3 = vec3(1.,.68,.12), c4 = vec3(1.,.97,.82);
        return t < .25 ? mix(c0,c1,t/.25) : t < .5 ? mix(c1,c2,(t-.25)/.25) : t < .75 ? mix(c2,c3,(t-.5)/.25) : mix(c3,c4,(t-.75)/.25);
      }
      vec3 depthRamp(float t){
        vec3 c0 = vec3(1.,.99,.86), c1 = vec3(.64,.84,.84), c2 = vec3(.28,.53,.54), c3 = vec3(.08,.3,.31);
        return t < .33 ? mix(c0,c1,t/.33) : t < .66 ? mix(c1,c2,(t-.33)/.33) : mix(c2,c3,(t-.66)/.34);
      }

      void main(){
        float obj = aData.x, part = aData.y, seed = aData.z, kind = aData.w;
        vec3 p = position;

        // the clapper stick swings on its hinge
        if (obj > 7.5 && obj < 8.5 && part > .5 && part < 1.5){
          vec3 r = p - uHinge; float c = cos(uClap), s = sin(uClap);
          p = uHinge + r*c + cross(uAxis, r)*s + uAxis*dot(uAxis, r)*(1.-c);
        }
        // dust drifts
        if (kind > 2.5 && kind < 3.5){
          p += vec3(sin(uTime*.11+seed*40.), sin(uTime*.07+seed*17.)*.4, cos(uTime*.09+seed*23.))*.3;
        }
        // the title card: every point that is not floor or dust has a second place, in the name, and leaves it on its own cue
        float moves = step(0., aHome.w);
        float fm = clamp(uForm * 2.2 - aHome.w * 1.2, 0., 1.);
        fm = mix(1., fm * fm * (3. - 2. * fm), moves);
        float inName = 1. - fm;
        if (inName > .001){
          vec3 hp = aHome.xyz + vec3(sin(uTime*.7 + seed*50.), cos(uTime*.6 + seed*31.), sin(uTime*.5 + seed*13.)) * .012;
          vec3 arc = (vec3(fract(seed*17.3), fract(seed*29.7), fract(seed*43.1)) - .5) * vec3(.8, .5, .8) + vec3(0., .5, 0.);
          float bow = sin(fm * 3.14159);
          vec3 q = mix(hp, p, fm) + arc * bow - vec3(.3, 0., -.2);
          float th = bow * .42, cs = cos(th), sn = sin(th);                       // the whole flight turns a little about the middle of the set
          p = vec3(q.x*cs - q.z*sn, q.y, q.x*sn + q.z*cs) + vec3(.3, 0., -.2);
        }

        float isF = step(uFocus.x - .5, obj) * step(obj, uFocus.y + .5);
        float f = isF * uFocusAmt;

        // scanner beam under the pointer
        vec3 rel = p - uRayO; float al = dot(rel, uRayD);
        float d = length(rel - uRayD*al);
        float beam = uBeam * exp(-d*d*mix(15., 2.6, inName)) * step(.2, al);
        float tick = floor(uTime*24.);
        float n1 = fract(sin(seed*91.7 + tick*.37)*43758.5);
        float n2 = fract(sin(seed*37.3 + tick*.71)*24634.6);
        p += (vec3(n1, n2, fract(n1*7.3+n2*3.1)) - .5) * beam * .05;
        p += normalize(rel - uRayD*al + vec3(.0001)) * beam * .16 * inName;      // the name parts around the pointer
        float bk = beam * (1. - .7 * inName);

        // the opening scan, in two passes: a rough one that leaves stripes of loose samples, then a fine one back that fills in and trues them up
        // the beam crosses the screen, so a point is measured by where it stands on the screen
        vec4 c0 = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        float su = c0.x / max(c0.w, .001), sv = c0.y / max(c0.w, .001);
        float coarse = step(fract(su * 38.), .3);
        float b1 = uScan - su, b2 = su - uScan2;
        float v1 = smoothstep(0., .012, b1) * coarse, v2 = smoothstep(0., .012, b2);
        float vis = max(v1, v2);
        float e1 = exp(-max(b1, 0.) * 20.) * step(0., b1), e2 = exp(-max(b2, 0.) * 15.) * step(0., b2);
        float edge = max(e1 * coarse, e2);
        float glint = exp(-max(b1, 0.) * 70.) * step(0., b1) * (1. - coarse) * (1. - v2);
        float rough = v1 * (1. - v2);
        p += (vec3(n1, n2, fract(n1*7.3+n2*3.1)) - .5) * edge * .13;                                        // fresh samples are noisy
        p += (vec3(fract(seed*17.3), fract(seed*29.7), fract(seed*43.1)) - .5) * rough * .075;              // rough ones sit a little off until the fine pass

        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float dist = max(.001, -mv.z);
        float pr = length(p.xz - uOrigin.xz);
        float pulse = exp(-abs(pr - uPulse) * 3.5) * step(0., uPulse) * .5;

        float a = .66; float sz = 1.;
        vec3 col = uIce * (.7 + .3 * fract(seed*13.7));
        float heat = aExtra.y;

        if (kind < .5) { a = .66; }
        else if (kind < 1.5) { a = .72 * f; sz = .8; }
        else if (kind < 2.5) {
          float on = pick(uRays, part);
          float w = .5 + .5 * sin(aExtra.x * 9. - uTime * 2.4 + fract(seed*5.) * 6.283);
          a = on * (.16 + .8 * w*w*w) * (1. - aExtra.x * .7);
          col = mix(uIce, uAcc, .8); sz = .8;
          heat = .8 * on * (1. - aExtra.x*.6);
        }
        else if (kind < 3.5) { a = .18; sz = .8; }
        else if (kind < 4.5) {
          float g = pick(uGlow, part);
          a = .3 + .65 * g; col = mix(col, mix(uIce, uAcc, .65), g); sz = 1. + .35*g; heat = mix(.28, 1., g);
        }
        else if (kind < 5.5) { a = .95 * step(abs(part - 10. - uTake), .5); col = uAcc; }
        else { a = .36; sz = .95; }

        // standing in the name, every point is lit the same
        a = mix(a, uNameA * (.75 + .5 * fract(seed*23.3)), inName);
        sz = mix(sz, 1., inName);
        col = mix(col, mix(uIce * (.78 + .22 * fract(seed*13.7)), uAcc, step(.93, fract(seed*61.7))), inName);
        if (kind > 5.5) a *= mix(.55, 1., uForm);
        // lights up: the name stands in the dark until the three set lights come on, and a torch follows the pointer
        if (inName > .001){
          float un = dot(aHome.xyz - uGateC, uGateR) / max(uGateW * .5, .001);
          vec3 lg = exp(-pow((vec3(un) - vec3(-.66, 0., .66)) / .5, vec3(2.))) * uLit;
          float lit = clamp(1.5 * (lg.x + lg.y + lg.z), 0., 1.);
          vec2 td = (vec2(su, sv) - uTorch) * vec2(uAspect, 1.);
          float tor = exp(-dot(td, td) / .04) * uTorchA;
          a = mix(a, a * min(1.3, .24 + .76 * lit + tor * .95), inName);
          col = mix(col, mix(col, uAcc, .55), tor * inName);
          sz *= 1. + .3 * tor * inName;
        }

        col = mix(col, uAcc, f * .82);
        a *= mix(1., .28, uFocusAmt * (1. - isF));
        a = mix(a, min(1., a*1.3), f);
        sz *= 1. - f * .14;
        if (obj > 1.5 && obj < 2.5) a *= uSubject;

        float dn = clamp((dist - 1.) / 13., 0., 1.);
        col = mix(col, depthRamp(dn) * (.75 + .25*fract(seed*13.7)), uDepth);
        col = mix(col, thermal(clamp(heat + (fract(seed*7.1)-.5)*.1, 0., 1.)), uTherm);

        col += mix(uAcc, vec3(1.), .35) * (edge * 1.25 + glint);
        col += (uIce * .5 + uAcc * .5) * pulse;
        col = mix(col, mix(vec3(1.), uAcc, .4), bk * .8);
        a = a * vis * (1. - .35 * rough) + edge * .45 * vis + glint * .4;
        a += (bk * .5 + pulse * .22) * vis;
        if (obj > 7.5 && obj < 8.5) { col = mix(col, vec3(1.), uFlash*.8); a += uFlash*.25*vis; }

        a *= smoothstep(.18, .6, dist) * mix(1., .5, smoothstep(7., 22., dist));
        float ps = uSize * sz * (1. + bk * 1.2 + edge * .8) * uScale / dist;
        float minPs = 1.25 * uPx;
        float maxPs = 4.6 * uPx;
        a *= clamp(ps / minPs, .3, 1.) * mix(1., .58, smoothstep(2.2 * uPx, maxPs, ps));
        gl_PointSize = clamp(ps, minPs, maxPs);
        vCol = max(col - uBg, vec3(0.));                 // points are added onto the room's colour, so they carry only the difference and a full stack lands on the colour meant
        vA = clamp(a * uGain, 0., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol;
      varying float vA;
      void main(){
        float r = length(gl_PointCoord - .5);
        float a = smoothstep(.5, .14, r) * vA;
        if (a < .004) discard;
        gl_FragColor = vec4(vCol, a);
      }`,
  }));
  points.frustumCulled = false;
  scene.add(points);

  /* ---------- the title card: the same points, standing as the name before they are a set ---------- */
  const HOME = new Float32Array(TOTAL * 4);
  const homeAttr = new THREE.BufferAttribute(HOME, 4);
  geo.setAttribute('aHome', homeAttr);
  const NAME = ['OUT OF', 'SYLLABUS'];
  const gateEl = $('#gate');
  // the name hangs over the middle of the set and faces the way the overview looks at it, so the move in is a crane, not a swing
  let nameOrder = null;
  const GATE = { c: V(.3, 2.7, -.2), dir: V(-.6585, 0, .7526), d: 14, p: V(0, 0, 0), sy: .06, w: 0, h: 0 };
  function layName() {
    const tanF = Math.tan((W / H < .8 ? 60 : 42) * Math.PI / 360);
    const viewH = 2 * GATE.d * tanF, viewW = viewH * W / H, focal = H / (2 * tanF);
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const fs = 140, lh = fs * 1.2, font = `400 ${fs}px Michroma, Eurostile, "Arial Black", sans-serif`;
    cx.font = font;
    cv.width = Math.ceil(Math.max(...NAME.map(s => cx.measureText(s).width))) + 12;
    cv.height = Math.ceil(lh * NAME.length) + 12;
    cx.font = font; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.fillStyle = '#fff';
    NAME.forEach((s, i) => cx.fillText(s, cv.width / 2, 6 + lh * i + fs * .9));
    const px = cx.getImageData(0, 0, cv.width, cv.height).data, cells = [];
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let x = 0; x < cv.width; x++) for (let y = 0; y < cv.height; y++) {    // column by column, so the cells run left to right
      if (px[(y * cv.width + x) * 4 + 3] < 120) continue;
      cells.push(x, y);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const n = cells.length / 2, ratio = n ? (y1 - y0 + 1) / (x1 - x0 + 1) : .3;
    const wide = Math.min(viewW * (phone ? .84 : .6), viewH * (phone ? .24 : .36) / ratio), k = wide / (x1 - x0 + 1 || 1);
    const R = V(GATE.dir.z, 0, -GATE.dir.x), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let sd = 20427, face = 0;
    const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let r = Math.imul(sd ^ sd >>> 15, 1 | sd); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
    if (!nameOrder) {                                               // every point that moves, ranked by where it stands across the set
      const idx = [], key = new Float32Array(TOTAL);
      for (let i = 0; i < TOTAL; i++) {
        const kind = world.D[i * 4 + 3];
        if (kind > 5.5 || (kind > 2.5 && kind < 3.5)) continue;       // the floor and the dust stay where they are
        key[i] = world.P[i * 3] * R.x + world.P[i * 3 + 2] * R.z;
        idx.push(i);
      }
      idx.sort((a, b) => key[a] - key[b]);
      nameOrder = Uint32Array.from(idx);
    }
    for (let i = 0; i < TOTAL; i++) { const o = i * 4; HOME[o] = world.P[i * 3]; HOME[o + 1] = world.P[i * 3 + 1]; HOME[o + 2] = world.P[i * 3 + 2]; HOME[o + 3] = -1; }
    const M = nameOrder.length;
    for (let j = 0; n && j < M; j++) {
      const o = nameOrder[j] * 4;
      let q = j / M + (rnd() - .5) * .05;
      q = q < 0 ? -q : q >= 1 ? 1.999999 - q : q;                    // folded back at the ends, so nothing piles up on the first and last columns
      const c = Math.min(n - 1, Math.floor(q * n)) * 2;
      const u = (cells[c] + rnd() - .5 - mx) * k, v = (my - cells[c + 1] - rnd() + .5) * k;
      const deep = rnd() > .62, z = deep ? -Math.pow(rnd(), 1.6) * 2 : (rnd() - .5) * .08;   // most on the face, the rest trailing away behind it
      if (!deep) face++;
      HOME[o] = GATE.c.x + R.x * u + GATE.dir.x * z;
      HOME[o + 1] = GATE.c.y + v;
      HOME[o + 2] = GATE.c.z + R.z * u + GATE.dir.z * z;
      HOME[o + 3] = clamp(.5 + u / wide) * .6 + rnd() * .4;         // left to right, the way the sweep ran
    }
    homeAttr.needsUpdate = true;
    GATE.w = wide; GATE.h = wide * ratio; GATE.sy = phone ? .05 : .06;
    U.uGateC.value.copy(GATE.c); U.uGateR.value.copy(R); U.uGateW.value = wide;
    GATE.p.copy(GATE.c).addScaledVector(GATE.dir, GATE.d); GATE.p.y -= .9;
    // as many points as it takes to read as a cloud, not a solid: fewer points or bigger letters, brighter points
    U.uNameA.value = clamp((phone ? 1.95 : 1.45) * n * Math.pow(k * focal / GATE.d, 2) / (face * .8 + 1), .1, .78);
    if (gateEl) {
      const mid = H * (.5 - GATE.sy), half = GATE.h / 2 / GATE.d * focal;
      gateEl.style.setProperty('--name-top', Math.round(mid - half) + 'px');
      gateEl.style.setProperty('--name-bot', Math.round(mid + half) + 'px');
    }
  }

  /* ---------- screens made of dots: the monitor feed and the camera's frame ---------- */
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  function dotScreen(w, h, cells) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uMap: { value: blank }, uHas: { value: 0 }, uShow: { value: 0 }, uCells: { value: cells }, uAspect: { value: w / h }, uOpacity: { value: 1 }, uPlate: { value: .8 }, uAcc: { value: ACC } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap;
        uniform float uHas, uShow, uCells, uAspect, uOpacity, uPlate;
        uniform vec3 uAcc;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec2 g = vec2(uCells, max(1., floor(uCells / uAspect)));
          vec2 cell = floor(vUv * g);
          vec2 f = fract(vUv * g) - .5;
          vec2 cuv = (cell + .5) / g;
          vec3 tex = texture2D(uMap, cuv).rgb * uHas;
          float lum = dot(tex, vec3(.299, .587, .114));
          float rad = mix(.24, .6, sqrt(lum));
          float dotm = smoothstep(rad, rad - .18, length(f));
          float k = uShow * 1.35 - (cuv.x * .85 + hash(cell) * .3);
          float wipe = smoothstep(0., .1, k);
          float front = wipe * (1. - smoothstep(.1, .3, k));
          vec3 col = (tex * 1.15 + uAcc * front * .9) * dotm;
          float a = mix(uPlate, 1., dotm) * wipe * uOpacity;
          gl_FragColor = vec4(col, a);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.scale.set(w, h, 1);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, u: mat.uniforms };
  }

  // monitor on the cart: the showreel
  const mon = dotScreen(world.screen.w, world.screen.h, phone ? 84 : 128);
  mon.mesh.position.copy(world.screen.c);
  mon.mesh.rotation.y = world.screen.yaw;
  mon.u.uPlate.value = .95;
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const tune = t => { t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
  loader.load(reel.poster, t => { if (!mon.u.uHas.value) { mon.u.uMap.value = tune(t); mon.u.uHas.value = 1; } }, undefined, () => {});
  const reelTex = tune(new THREE.VideoTexture(reel));
  reel.addEventListener('playing', () => { mon.u.uMap.value = reelTex; mon.u.uHas.value = 1; }, { once: true });

  /* ---------- selected takes: ten frames hung down the cine camera's line of sight ---------- */
  const FR = world.frame;                       // { lens, c, hh }
  const takes = TAKES.map(tk => ({ id: tk.media, v: tk.el.hasAttribute('data-v'), fmt: tk.fmt }));
  const NT = takes.length;
  const TZ0 = -3.6, DY = [0, .1, -.08, .12, -.1, .08, -.12, .1, -.06, 0], CELLS = [20, 28, 40, 56, 80, 112, 160, 220];
  // pose 0 is the title, 1..NT one take each, the last one the end card; layTakes() fills them in
  const WORK_POSES = Array.from({ length: NT + 2 }, (_, i) => [V(1.5, 2.1, 6.8), V(.15, 1.6, 0), i ? 1 : 1.32]);
  const fly = { gap: 6, amt: 0, live: false, sy: 0, titleC: V(0, 0, 0), cutC: V(0, 0, 0) };
  const tkTags = document.createElement('div');
  tkTags.className = 'tktags';
  tkTags.setAttribute('aria-hidden', 'true');
  $('#tags').after(tkTags);
  const tkF = takes.map((tk, k) => {
    const s = dotScreen(1, 1, 56);
    s.mesh.material.side = THREE.FrontSide;
    s.mesh.visible = false;
    s.u.uOpacity.value = 0;
    s.u.uAspect.value = tk.v ? 9 / 16 : 16 / 9;
    const el = document.createElement('span');
    el.className = 'tktag';
    el.style.visibility = 'hidden';
    el.innerHTML = `<b>T${pad2(k + 1)}</b>${tk.fmt.split('·')[0].trim()}<i></i>`;
    tkTags.appendChild(el);
    return { mesh: s.mesh, u: s.u, k, hh: tk.v ? .96 : .675, hw: tk.v ? .54 : 1.2, c: V(0, 1.42, TZ0), corner: V(0, 0, 0), el, dist: $('i', el),
      asked: false, ready: false, armed: false, shown: false, cells: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  });
  const flyPos = new Float32Array(700 * 6);
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.LineBasicMaterial({ color: 0xf9f8da, transparent: true, opacity: 0, depthTest: false });
  const flyLines = new THREE.LineSegments(flyGeo, flyMat);
  flyLines.frustumCulled = false; flyLines.renderOrder = 2;   // under the take screens (3), so a take in front covers the markers behind it
   flyLines.visible = false;
  scene.add(flyLines);

  // words made of points: the title you fly through, and the cut at the far end
  function pointText(lines) {
    const fam = getComputedStyle($('#h-work')).fontFamily || 'sans-serif';
    const fs = 170, lh = fs * 1.06, cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const font = `400 ${fs}px ${fam}`;
    cx.font = font;
    const wpx = Math.ceil(Math.max(...lines.map(l => cx.measureText(l).width))) + 24, hpx = Math.ceil(lh * lines.length + fs * .16);
    cv.width = wpx; cv.height = hpx;
    cx.font = font; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => cx.fillText(l, wpx / 2, fs * .9 + i * lh));
    const data = cx.getImageData(0, 0, wpx, hpx).data, sc = 1 / wpx;            // one unit wide: the object's scale sets the real size
    const step = Math.max(2, Math.round(wpx / (phone ? 210 : 300)));
    const pos = [], rnd = [];
    for (let y = 0; y < hpx; y += step) for (let x = 0; x < wpx; x += step) {
      if (data[(y * wpx + x) * 4 + 3] < 120) continue;
      pos.push((x - wpx / 2 + (Math.random() - .5) * step * .5) * sc, (hpx / 2 - y + (Math.random() - .5) * step * .5) * sc, (Math.random() - .5) * .02);
      rnd.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uScale: U.uScale, uTime: U.uTime, uSize: { value: .006 }, uOpacity: { value: 0 }, uSpan: { value: hpx * sc }, uAcc: { value: ACC }, uInk: { value: ICE } },
      vertexShader: /* glsl */`
        attribute float aR;
        uniform float uScale, uSize, uTime, uSpan;
        varying float vK;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uSize * uScale / max(.05, -mv.z), 1.2, 24.);
          float band = (fract(uTime * .17) * 1.5 - .75) * uSpan;               // a scan line that climbs the letters
          vK = smoothstep(uSpan * .13, 0., abs(position.y - band)) + step(.975, aR) * .7;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uAcc, uInk;
        uniform float uOpacity;
        varying float vK;
        void main(){
          float d = length(gl_PointCoord - .5);
          if (d > .5) discard;
          gl_FragColor = vec4(mix(uInk, uAcc, clamp(vK, 0., 1.)), uOpacity * smoothstep(.5, .3, d));
        }`,
    });
    const obj = new THREE.Points(g, m);
    obj.frustumCulled = false; obj.renderOrder = 5; obj.visible = false;
    scene.add(obj);
    return { obj, u: m.uniforms, h0: hpx * sc, size0: step * sc * .68 };
  }
  let titleTx = null, cutTx = null;

  const fitDist = (w, h, fw, fh) => { const th = 2 * Math.tan(camera.fov * Math.PI / 360); return Math.max(h / (fh * th), w / (fw * th * camera.aspect)); };
  function layTakes() {
    // the takes sit in what is left between the HUD above and the bar below
    const top = phone ? 104 : 84, bot = phone ? 222 : clamp(H * .13, 84, 132) + 148, avail = Math.max(200, H - top - bot);
    fly.sy = .5 - (top + avail / 2) / H;
    const fw = phone ? .86 : .44, fh = Math.min(.58, avail / H * .92), xo = phone ? .26 : 1.15;
    const D = tkF.map(f => fitDist(f.hw * 2, f.hh * 2, fw, fh));
    fly.gap = Math.max(6, Math.max(...D) / .72);
    let n = 0;
    const seg = (ax, ay, az, bx, by, bz) => { if (n + 6 <= flyPos.length) { flyPos.set([ax, ay, az, bx, by, bz], n); n += 6; } };
    const L = FR.lens;
    tkF.forEach((f, k) => {
      const x = k % 2 ? xo : -xo, y = 1.42 + DY[k % DY.length] * (phone ? .5 : 1), z = TZ0 - k * fly.gap;
      f.c.set(x, y, z);
      f.corner.set(x - f.hw, y - f.hh, z);
      f.mesh.position.copy(f.c);
      f.mesh.scale.set(f.hw * 2, f.hh * 2, 1);
      WORK_POSES[k + 1][0].set(x * .15, y + .03, z + D[k]);                  // the eye stays near the axis, so the next take shows on the other side
      WORK_POSES[k + 1][1].set(x * .35, y, z);
      const x0 = x - f.hw - .05, x1 = x + f.hw + .05, y0 = y - f.hh - .05, y1 = y + f.hh + .05, t = .17;
      seg(x0, y0, z, x0 + t, y0, z); seg(x0, y0, z, x0, y0 + t, z);            // corner brackets
      seg(x1, y0, z, x1 - t, y0, z); seg(x1, y0, z, x1, y0 + t, z);
      seg(x0, y1, z, x0 + t, y1, z); seg(x0, y1, z, x0, y1 - t, z);
      seg(x1, y1, z, x1 - t, y1, z); seg(x1, y1, z, x1, y1 - t, z);
      seg(x, y0, z, x, 0, z); seg(x - .3, 0, z, x + .3, 0, z);                 // plumb line, and its mark on the floor
      seg(0, 0, z, x, 0, z);
    });
    // the cut hangs far enough past take 10 that the eye has left the last take behind when it gets there
    const cw = phone ? 2.5 : 4.2, ch = cw * (cutTx ? cutTx.h0 : .3), dc = fitDist(cw, ch, phone ? .8 : .42, .4);
    const zEnd = TZ0 - (NT - 1) * fly.gap - 1.6 - dc;
    seg(L.x, L.y, L.z, 0, L.y, zEnd);                                          // the line of sight, out of the lens
    seg(0, 0, L.z, 0, 0, zEnd);                                                // range line on the floor, a tick every metre
    for (let z = Math.floor(L.z); z > zEnd; z--) { const w = z % 5 === 0 ? .15 : .06; seg(-w, 0, z, w, 0, z); }
    flyGeo.setDrawRange(0, n / 3);
    flyGeo.attributes.position.needsUpdate = true;

    const P0 = WORK_POSES[0][0].set(1.5, 2.1, 6.8), T0 = WORK_POSES[0][1].set(.15, 1.6, 0);
    const tw = phone ? 1.5 : 1.72, E0 = V(0, 0, 0).copy(P0);
    if (phone) {
      // a narrow screen pulls the eye back, so the title hangs on that longer line of sight, at the distance where it fits the width
      E0.sub(T0).multiplyScalar(WORK_POSES[0][2]).add(T0);
      fly.titleC.copy(T0).sub(E0).normalize().multiplyScalar(fitDist(tw, tw * (titleTx ? titleTx.h0 : .4), .8, .4)).add(E0);
    } else {
      fly.titleC.copy(P0).lerp(WORK_POSES[1][0], .36);
      fly.titleC.y += .2;
    }
    const rise = dc * 2 * Math.tan(camera.fov * Math.PI / 360) * (phone ? .04 : .1);   // the word sits above centre, the card below it
    fly.cutC.set(0, 1.5 + rise, zEnd);
    WORK_POSES[NT + 1][0].set(0, 1.5, zEnd + dc);
    WORK_POSES[NT + 1][1].set(0, 1.5, zEnd);
    if (titleTx) { titleTx.obj.position.copy(fly.titleC); titleTx.obj.scale.setScalar(tw); titleTx.obj.lookAt(E0); titleTx.u.uSize.value = titleTx.size0 * tw; }
    if (cutTx) { cutTx.obj.position.copy(fly.cutC); cutTx.obj.scale.setScalar(cw); cutTx.u.uSize.value = cutTx.size0 * cw; }
  }
  layTakes();
  Promise.race([document.fonts && document.fonts.load ? document.fonts.load('400 40px Michroma').catch(() => {}) : Promise.resolve(), new Promise(r => setTimeout(r, 2500))])
    .then(() => { titleTx = pointText(['SELECTED', 'TAKES']); cutTx = pointText(['CUT.']); layTakes(); });

  const nearer = [], cutEl = document.querySelector('#work .cut');
  function flyTick(dt, onWork) {
    fly.amt = damp(fly.amt, onWork ? 1 : 0, 4, dt);
    const vis = fly.amt > .01, cp = camera.position;
    flyLines.visible = vis;
    flyMat.opacity = fly.amt * .7;
    if (titleTx) {
      const a = cp.z > fly.titleC.z - .3 ? fly.amt * clamp((cp.distanceTo(fly.titleC) - .45) / 1.2) : 0;
      titleTx.u.uOpacity.value = a; titleTx.obj.visible = a > .01;
    }
    if (cutTx) {
      const d = cp.z - fly.cutC.z, a = fly.amt * clamp((d - 1) / 2) * clamp((fly.gap * 2.3 - d) / (fly.gap * .7));
      cutTx.u.uOpacity.value = a; cutTx.obj.visible = a > .01;
    }
    const there = onWork && cp.z < TZ0 - (NT - 1) * fly.gap + .3;              // the end card waits until the eye is past take 10
    if (there !== fly.there) { fly.there = there; if (cutEl) cutEl.classList.toggle('is-there', there); }
    if (!vis && !fly.live) return;
    fly.live = vis;
    const range = fly.gap * 2.5, past = cp.z < fly.titleC.z + .2 || cp.distanceTo(fly.titleC) < 1.5;   // nothing plays behind the title
    for (const f of tkF) {
      const dz = cp.z - f.c.z;                                                 // metres still to fly
      if (vis && !f.asked && dz < range + fly.gap && dz > -fly.gap) {
        f.asked = true;
        loadTake(f.k).then(tex => { if (tex) { f.u.uMap.value = tex; f.u.uHas.value = 1; } f.ready = true; });
      }
      const want = onWork && past && dz > .3 && dz < range;
      if (want && f.ready && !f.armed) { f.armed = true; gsap.to(f.u.uShow, { value: 1, duration: .9, ease: 'power2.out', overwrite: true }); }
      else if (!want && f.armed) { f.armed = false; gsap.to(f.u.uShow, { value: 0, duration: .3, ease: 'power1.in', overwrite: true }); }
      const close = clamp((dz - .45) / 1.3);
      f.u.uOpacity.value = fly.amt * close;
      const on = vis && f.u.uShow.value > .01 && close > .01;
      f.mesh.visible = on;
      let show = false;
      if (!f.k) nearer.length = 0;
      if (on) {
        project(tmp2.set(f.c.x - f.hw, f.c.y + f.hh, f.c.z), sp); f.x0 = sp.x; f.y0 = sp.y;
        project(tmp2.set(f.c.x + f.hw, f.c.y - f.hh, f.c.z), sp); f.x1 = sp.x; f.y1 = sp.y;
        const px = Math.abs(f.x1 - f.x0) * dpr / 3.4;                           // the dot grid steps up as the take gets closer
        let c = CELLS[0];
        for (const v of CELLS) if (v <= px) c = v;
        if (c !== f.cells) { f.cells = c; f.u.uCells.value = c; }
        show = sp.z < 1 && f.u.uShow.value > .6 && close > .5 && f.x0 > 6 && f.x0 < W - 110 && f.y0 > 78 && f.y0 < H - 80;
        for (let i = 0; show && i < nearer.length; i += 4) if (f.x0 > nearer[i] - 4 && f.x0 < nearer[i + 2] && f.y0 - 9 > nearer[i + 1] - 16 && f.y0 - 9 < nearer[i + 3]) show = false;   // no label on top of a nearer take
        if (dz > .7) nearer.push(Math.min(f.x0, f.x1), Math.min(f.y0, f.y1), Math.max(f.x0, f.x1), Math.max(f.y0, f.y1));
        if (show) {
          project(tmp2.set(f.c.x - f.hw - .05, f.c.y + f.hh + .05, f.c.z), sp);   // the label sits on the corner bracket, not across it
          f.el.style.transform = `translate(${sp.x.toFixed(1)}px,${(sp.y - 5).toFixed(1)}px) translateY(-100%)`;
          if (frameN % 6 === 0) f.dist.textContent = dz.toFixed(1) + ' m';
        }
      }
      if (show !== f.shown) { f.shown = show; f.el.style.visibility = show ? 'visible' : 'hidden'; }
    }
  }
  function hitTake(x, y) {
    if (curOn !== 2 || fly.amt < .5) return -1;
    let best = -1, bz = 1e9;
    for (const f of tkF) {
      const dz = camera.position.z - f.c.z;
      if (!f.mesh.visible || f.u.uShow.value < .6 || dz < .7 || dz > bz) continue;
      if (x > Math.min(f.x0, f.x1) && x < Math.max(f.x0, f.x1) && y > Math.min(f.y0, f.y1) && y < Math.max(f.y0, f.y1)) { best = f.k; bz = dz; }
    }
    return best;
  }

  /* ---------- dimension lines on the floor ---------- */
  const dimPos = [];
  world.dims.forEach(({ a, b }) => {
    dimPos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * .12, nz = dx / l * .12;
    dimPos.push(a.x - nx, a.y, a.z - nz, a.x + nx, a.y, a.z + nz, b.x - nx, b.y, b.z - nz, b.x + nx, b.y, b.z + nz);
  });
  const dimGeo = new THREE.BufferGeometry();
  dimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dimPos), 3));
  const dimMat = new THREE.LineBasicMaterial({ color: 0xf9f8da, transparent: true, opacity: 0, depthTest: false });
  const dimLines = new THREE.LineSegments(dimGeo, dimMat);
  dimLines.frustumCulled = false;
  scene.add(dimLines);

  /* ---------- the sweep that reveals everything ---------- */
  const SCAN0 = -7.2, SCAN1 = 7.6;
  // the beam is drawn straight onto the screen: full height, edge to edge, whatever the camera is doing
  const scanMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uAcc: { value: ACC_ADD }, uA: { value: 1 }, uDir: { value: 1 }, uHead: { value: -2 }, uW: { value: .26 }, uTime: U.uTime },
    vertexShader: /* glsl */`
      varying vec2 vUv; uniform float uHead, uDir, uW;
      void main(){ vUv = uv; gl_Position = vec4(uHead + (position.x * .5 - .5 * uDir) * uW, position.y, 0., 1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform vec3 uAcc; uniform float uA, uDir, uTime;
      void main(){
        float x = uDir > 0. ? vUv.x : 1. - vUv.x;                       // 1 at the leading edge
        float core = smoothstep(.988, 1., x);
        float glow = pow(x, 9.) * .34;
        float lines = step(.55, fract(vUv.y * 110. + uTime * 3.));
        float trail = pow(x, 2.2) * .1 * (.35 + .65 * lines);
        float a = (core * .95 + glow + trail) * uA * (.9 + .1 * sin(uTime * 47.));
        gl_FragColor = vec4(uAcc, a);
      }`,
  });
  const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), scanMat);
  scanPlane.frustumCulled = false;
  scanPlane.renderOrder = 10;
  scene.add(scanPlane);

  /* ---------- lights up: three beams drop onto the name, and a torch glow follows the pointer ---------- */
  const litMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: ICE }, uAcc: { value: ACC_ADD }, uLit: U.uLit, uK: { value: 0 }, uAspect: U.uAspect, uTime: U.uTime,
      uTorch: U.uTorch, uTorchA: U.uTorchA, uPool: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] }, uPoolW: { value: .2 } },
    vertexShader: /* glsl */`
      varying vec2 vN;
      void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vN;
      uniform vec3 uCol, uAcc, uLit; uniform float uK, uAspect, uTime, uTorchA, uPoolW; uniform vec2 uTorch; uniform vec2 uPool[3];
      float cone(vec2 pool, float lean){
        vec2 apex = vec2(pool.x + lean, 1.3);
        float ty = (apex.y - vN.y) / (apex.y - pool.y);                 // 0 at the lamp, 1 where it lands
        float ax = mix(apex.x, pool.x, ty), w = mix(.02, uPoolW, clamp(ty, 0., 1.4));
        float d = (vN.x - ax) / w;
        float dust = .8 + .2 * sin(vN.x * 70. + vN.y * 9. + uTime * .6) * sin(vN.y * 23. - uTime * .35);
        return exp(-d * d * 1.6) * smoothstep(1.45, .95, ty) * mix(1., .55, clamp(ty, 0., 1.)) * dust;
      }
      void main(){
        float b = cone(uPool[0], -.34) * uLit.x + cone(uPool[1], .05) * uLit.y + cone(uPool[2], .36) * uLit.z;
        vec2 td = (vN - uTorch) * vec2(uAspect, 1.);
        float tor = exp(-dot(td, td) / .05) * uTorchA;
        vec3 c = uCol * b * .13 + mix(uCol, uAcc, .5) * tor * .07;
        gl_FragColor = vec4(c * uK, 1.);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const litPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), litMat);
  litPlane.frustumCulled = false;
  litPlane.renderOrder = 9;
  litPlane.visible = false;
  scene.add(litPlane);
  const LIT_AT = [.3, .78, 1.26], litPt = V(0, 0, 0);
  // a lamp striking: it catches, drops, and holds
  const strike = x => (x <= 0 ? 0 : x < .06 ? .85 : x < .13 ? .12 : x < .2 ? 1 : x < .27 ? .45 : 1);
  let litStart = reduced ? -99 : 1e9, litAvg = reduced ? 1 : 0, bgD = -1, torchSeen = -99, torchX = 0, torchY = 0;
  if (!reduced) U.uLit.value.set(0, 0, 0);
  window.addEventListener('pointermove', e => { torchX = e.clientX / W * 2 - 1; torchY = 1 - e.clientY / H * 2; torchSeen = t; }, { passive: true });

  /* ---------- the journey ---------- */
  const A = world.anchors;
  const STOPS = [
    { id: 'top', name: 'Set overview', side: 'l', mode: 'ease', pk: 1.2, lift: 2.6, anchor: () => A.monitor,
      poses: [[V(-7.4, 3.1, 8.4), V(.3, 1, -.4)], [V(-5.6, 2.7, 9.3), V(.3, 1, -.4)]] },
    { id: 'services', name: 'Lights · Services', side: 'r', mode: 'step', pk: 1.2, anchor: k => A.lights[k],
      poses: [[V(-.3, 1.7, 2.7), V(-2.1, 1.8, -.8)], [V(.5, 1.55, 2.9), V(2.2, 1.5, -.4)], [V(-.7, 1.8, .3), V(1.5, 2.2, -3.3)]] },
    { id: 'work', name: 'Camera · Work', side: 'l', mode: 'fly', pk: 1.32, anchor: () => null,
      poses: WORK_POSES },
    { id: 'numbers', name: 'Monitor · Numbers', side: 'r', mode: 'ease', pk: 1.2, anchor: () => A.monitorCorner,
      poses: [[V(-1.5, 1.72, 4.85), V(-3.02, 1.26, 2.5)], [V(-1.85, 1.64, 4.7), V(-3.02, 1.28, 2.5)]] },
    { id: 'process', name: 'Slate · Process', side: 'l', mode: 'drift', pk: 1.25, anchor: () => A.slate,
      poses: [[V(2.14, 1.14, 2.14), V(1.5, .93, 1.2)], [V(1.98, 1.1, 2.22), V(1.5, .93, 1.2)]] },
    { id: 'people', name: 'Chairs · People', side: 'r', mode: 'step', pk: 1.3, anchor: k => (k < 2 ? A.chairs[k] : A.guest),
      // the two founders' chairs, then the clients' chair once per testimonial, from a slightly different spot each time
      poses: n => [[V(2.3, 1.25, 3.3), V(2.55, .84, 1.5)], [V(3.9, 1.25, 3.1), V(3.55, .84, 1.3)]].concat(
        Array.from({ length: Math.max(0, n - 2) }, (_, q) => [V(4.3 - .14 * (q % 3), 1.25 + .03 * (q % 2), 7.3), V(4.44, .84, 5.5)])) },
    { id: 'faq', name: 'Notes · FAQ', side: 'l', mode: 'drift', pk: 1.35, anchor: () => A.datum,
      poses: [[V(-6.6, 5.3, 7.8), V(.4, .5, .2)], [V(-5.2, 5.9, 8.6), V(.4, .5, .2)]] },
    { id: 'contact', name: 'Plan · Contact', side: 'r', mode: 'ease', pk: 1.5, anchor: () => null,
      poses: [[V(.2, 17, 1.7), V(.2, 0, -.2)], [V(.2, 16, 1.6), V(.2, 0, -.2)]] },
  ];
  const KP = [], KT = [], KK = [], KL = [];
  const S = STOPS.map((def, i) => {
    const el = document.getElementById(def.id);
    const stepEls = $$('.step', el);
    if (typeof def.poses === 'function') def.poses = def.poses(stepEls.length);
    const s = { ...def, i, el, panel: $('[data-panel]', el), stepEls, n: stepEls.length, k: 0, i0: KP.length, top: 0, hold: 1, end: 1,
      countEl: $('[data-count]', el), ticksEl: $('[data-ticks]', el), ticks: [] };
    def.poses.forEach(([p, t, pk]) => { KP.push(p); KT.push(t); KK.push(pk || def.pk); KL.push(def.lift || 0); });
    if (s.ticksEl) {
      stepEls.forEach((st, k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', `Show ${st.dataset.label || 'step ' + (k + 1)}`);
        b.addEventListener('click', () => toStep(def.id, k));
        s.ticksEl.appendChild(b);
        s.ticks.push(b);
      });
      const what = def.id === 'work' ? 'take' : 'step';
      s.nav = [-1, 1].map(d => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'stepnav';
        b.innerHTML = d < 0 ? ICON.prev : ICON.next;
        b.setAttribute('aria-label', `${d < 0 ? 'Previous' : 'Next'} ${what}`);
        b.addEventListener('click', () => { const k = s.k + d; if (k >= 0 && k < s.n) toStep(def.id, k); });
        return b;
      });
      s.ticksEl.parentNode.prepend(s.nav[0]);
      s.ticksEl.parentNode.append(s.nav[1]);
      s.nav[0].setAttribute('aria-disabled', 'true');
    }
    stepEls.forEach((st, k) => st.classList.toggle('is-on', k === 0));
    if (s.ticks[0]) s.ticks[0].setAttribute('aria-current', 'true');
    return s;
  });
  const byId = Object.fromEntries(S.map(s => [s.id, s]));
  // the work stop has three phases: the title, a take, the cut
  function workPhase(s) {
    const k = s.k, ph = k === 0 ? 'title' : k > NT ? 'cut' : 'take';
    s.el.dataset.phase = ph;
    if (s.countEl) s.countEl.textContent = ph === 'take' ? `${pad2(k)} / ${pad2(NT)}` : ph === 'title' ? `${NT} takes` : 'End of roll';
  }
  workPhase(byId.work);
  const posCurve = new THREE.CatmullRomCurve3(KP, false, 'centripetal');
  const NK = KP.length;
  openNote(0);

  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  let vh = H;
  const TRANSIT = 0.9;
  function measure() {
    vh = probe.offsetHeight || innerHeight;
    const sy = window.scrollY;
    S.forEach(s => { s.top = s.el.getBoundingClientRect().top + sy; });
    const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    S.forEach((s, i) => {
      if (i < S.length - 1) { s.end = S[i + 1].top; s.hold = Math.max(vh * .2, s.end - s.top - TRANSIT * vh); }
      else { s.end = Math.max(s.top + 1, max); s.hold = s.end - s.top; }
    });
  }

  /* ---------- labels pinned to the cloud ---------- */
  const tagsEl = $('#tags');
  const tags = world.tags.map(t => {
    const el = document.createElement('span');
    el.className = 'tag' + (t.dim ? ' tag--dim' : '');
    el.textContent = t.label;
    if (t.go) { el.dataset.go = t.go; el.addEventListener('click', () => goTo(t.go)); }
    tagsEl.appendChild(el);
    return { ...t, el, shown: true };
  });

  const leaderEl = $('#leader'), lPath = $('.leader__line', leaderEl), lMark = $('.leader__mark', leaderEl), lText = $('text', lMark);
  const feedEl = $('#feed');
  const roN = $('#ro-n'), roStop = $('#ro-stop'), roPts = $('#ro-pts'), roXyz = $('#ro-xyz');
  const bootEl = $('#boot'), bootPct = $('#boot-pct'), bootBar = $('#boot-bar');
  const railLinks = $$('#rail a');
  const liveEl = $('#live');
  const prevBtn = $('#nav-prev'), nextBtn = $('#nav-next'), nowBtn = $('#nav-now'), sheet = $('#sheet');
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const flag = (el, name, on) => { if (on) el.setAttribute(name, 'true'); else el.removeAttribute(name); };

  /* ---------- state ---------- */
  let isUnder = false;
  const placed = [];
  let t = 0, curOn = -2, curNear = -1, introDone = false, jumping = false, lock = null;
  let focusAmt = 0, shiftX = 0, shiftY = 0, tagsAmt = 0, mx = 0, my = 0, pmx = 0, pmy = 0, lastMove = -99, overUI = false, beam = 0;
  let pulseAt = 4, frameN = 0, counted = false, paused = false, ik = 1, pcx = -1, pcy = -1;
  let jumpTok = 0, navIdx = -1, lockTok = 0, modeNow = 'points', cursorZoom = false, cursorPick = false;
  const intro = { scan: SCAN0, scan2: 99, dir: 1, k: 1 };
  let gateNow = null, formK = 1;
  const sph = new THREE.Spherical();
  const camPos = V(0, 0, 0), camTgt = V(0, 0, 0), wantPos = V(0, 0, 0), wantTgt = V(0, 0, 0), tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
  const sp = { x: 0, y: 0, z: 0 };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let first = true;

  function project(v, out) {
    tmp.copy(v).project(camera);
    out.x = (tmp.x * .5 + .5) * W; out.y = (-tmp.y * .5 + .5) * H; out.z = tmp.z;
    return out;
  }

  /* ---------- step hooks ---------- */
  const takeTex = new Map();
  function loadTake(i) {
    if (i < 0 || i >= takes.length) return Promise.resolve(null);
    if (!takeTex.has(i)) {
      const k = takes[i], big = !phone;
      const size = k.v ? (big ? 'w_540,h_960' : 'w_360,h_640') : (big ? 'w_960,h_540' : 'w_640,h_360');
      takeTex.set(i, new Promise(res => loader.load(sized(k.id, 'm'), tex => res(tune(tex)), undefined, () => res(null))));
    }
    return takeTex.get(i);
  }
  let clapTl = null;
  function clap(k) {
    if (clapTl) clapTl.kill();
    clapTl = gsap.timeline()
      .to(U.uClap, { value: .62, duration: .16, ease: 'power2.out' })
      .add(() => { U.uTake.value = k; })
      .to(U.uClap, { value: 0, duration: .09, ease: 'power3.in' })
      .fromTo(U.uFlash, { value: 1 }, { value: 0, duration: .6, ease: 'power2.out' })
      .to(U.uClap, { value: .34, duration: .55, ease: 'power2.out' }, '-=.2');
  }
  function countUp() {
    if (counted) return; counted = true;
    $$('[data-count-to]').forEach(b => {
      const to = +b.dataset.countTo, o = { v: 0 };
      gsap.to(o, { v: to, duration: 1.3, ease: 'power2.out', onUpdate: () => { b.textContent = fmt(o.v); } });
    });
  }

  function setStep(s, k) {
    if (s.k === k) return;
    s.k = k;
    s.stepEls.forEach((el, i) => el.classList.toggle('is-on', i === k));
    if (s.countEl) s.countEl.textContent = `${pad2(k + 1)} / ${pad2(s.n)}`;
    s.ticks.forEach((b, i) => flag(b, 'aria-current', i === k));
    if (s.nav) { flag(s.nav[0], 'aria-disabled', k === 0); flag(s.nav[1], 'aria-disabled', k === s.n - 1); }
    if (s.id === 'people') {                                  // the testimonial steps carry their own heading
      const h = $('#h-people'), quote = s.stepEls[k].classList.contains('quote');
      if (h && h.dataset.main) h.textContent = quote && h.dataset.clients ? h.dataset.clients : h.dataset.main;
    }
    if (s.id === 'faq') openNote(k);
    if (s.id === 'work') workPhase(s);
    if (curOn !== s.i) return;
    if (s.id === 'process') clap(k);
  }
  function setOn(on) {
    if (curOn >= 0) S[curOn].el.classList.remove('is-on');
    curOn = on;
    root.dataset.stop = on < 0 ? '' : S[on].id;
    if (on < 0) return;
    const s = S[on];
    s.el.classList.add('is-on');
    if (s.id === 'process') clap(s.k);
    if (s.id === 'numbers') countUp();
  }
  function syncReel() {
    const want = introDone && !document.hidden && !paused && ((curNear === 0 && !gateNow) || curNear === 3);
    if (want) { armReel(); if (reel.paused) reel.play().catch(() => {}); }
    else if (!reel.paused) reel.pause();
  }
  function setNear(i) {
    curNear = i;
    railLinks.forEach((a, k) => flag(a, 'aria-current', k === i));
    mapStops.forEach((m, k) => m.el.classList.toggle('is-on', k === i));
    flag(prevBtn, 'aria-disabled', i === 0);
    flag(nextBtn, 'aria-disabled', i === S.length - 1);
    roN.textContent = pad2(i + 1);
    roStop.textContent = S[i].name;
    if (introDone) liveEl.textContent = `Stop ${i + 1} of ${S.length}: ${S[i].name}`;
    syncReel();
  }
  document.addEventListener('visibilitychange', syncReel);

  /* ---------- travel ---------- */
  let quickGo = false;                                       // the tour's first move leaves at full speed, no slow wind-up
  function scrollToY(y, done, slow) {
    const dist = Math.abs(y - window.scrollY);
    const dur = typeof slow === 'number' ? slow : slow ? clamp(dist / vh * 1.25, 1.5, 4.5) : clamp(dist / vh * .34, .9, 2.6);
    const tok = ++jumpTok, fast = quickGo;
    quickGo = false;
    jumping = true;
    let ended = false;
    const fin = () => { if (ended || tok !== jumpTok) return; ended = true; jumping = false; navIdx = -1; done && done(); };
    if (lenis) lenis.scrollTo(y, { duration: dur, force: true, easing: fast ? x => 1 - Math.pow(1 - x, 3) : x => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), onComplete: fin });
    else window.scrollTo({ top: y, behavior: 'smooth' });
    setTimeout(fin, dur * 1000 + 400);
  }
  // the title card sits above the first stop: stepping off it is slow enough to watch the name come apart
  const inGate = () => S[0].top > 8 && window.scrollY < S[0].top - 4;
  const GATE_IN = 2.5;
  function toTitle() {
    tourStop();
    navIdx = 0;
    scrollToY(0, null, clamp(window.scrollY / vh * .5, 1.2, 2.6));
  }
  function jump(el) {
    if (el === gateEl) return toTitle();
    const s = S.find(x => x.el === el);
    if (!s) return;
    tourStop();
    navIdx = s.i;
    scrollToY(Math.ceil(s.top), null, s.i === 0 && inGate() ? GATE_IN : false);
  }
  function toStep(id, k, auto) {
    const s = byId[id];
    if (!s || !s.n) return;
    if (!auto) tourStop();
    const tok = ++lockTok, free = () => { if (tok === lockTok) lock = null; };
    lock = { i: s.i, k };
    setStep(s, k);
    scrollToY(s.top + s.hold * ((k + .4) / s.n), auto ? () => { free(); tourWait(); } : free, auto);
    setTimeout(free, 5200);
  }

  /* ---------- walking the stops: previous / next, the sheet, the keys ---------- */
  const mqPhone = matchMedia('(max-width:759px)');
  const navBase = () => (jumping && navIdx >= 0 ? navIdx : curNear);
  function walkTo(i) {
    if (i < 0 || i >= S.length) return;
    tourStop();
    const a = document.activeElement, st = a && a.closest && a.closest('.stop');
    if (st && st !== S[i].el) a.blur();
    navIdx = i;
    scrollToY(Math.ceil(S[i].top), null, i === 0 && inGate() ? GATE_IN : false);
    history.replaceState(null, '', '#' + S[i].id);
  }
  function stepBy(d) {
    const s = S[curNear];
    if (curOn === s.i && s.n > 1 && !jumping || (lock && lock.i === s.i)) {
      const k = s.k + d;
      if (k >= 0 && k < s.n) return toStep(s.id, k);
    }
    walkTo(navBase() + d);
  }
  prevBtn.addEventListener('click', () => walkTo(navBase() - 1));
  nextBtn.addEventListener('click', () => walkTo(navBase() + 1));

  function sheetOpen(on, focus) {
    on = on && mqPhone.matches;
    sheet.classList.toggle('is-open', on);
    if (mqPhone.matches) nowBtn.setAttribute('aria-expanded', String(on));
    if (on && focus !== false) setTimeout(() => { if (sheet.classList.contains('is-open')) (railLinks[curNear] || railLinks[0]).focus({ preventScroll: true }); }, 80);
  }
  function syncNav() {
    if (mqPhone.matches) { nowBtn.removeAttribute('aria-disabled'); nowBtn.removeAttribute('tabindex'); nowBtn.setAttribute('aria-expanded', 'false'); }
    else { nowBtn.setAttribute('aria-disabled', 'true'); nowBtn.tabIndex = -1; nowBtn.removeAttribute('aria-expanded'); }
    sheet.classList.remove('is-open');
  }
  syncNav();
  mqPhone.addEventListener('change', syncNav);
  nowBtn.addEventListener('click', () => { if (mqPhone.matches) sheetOpen(!sheet.classList.contains('is-open')); });
  sheet.addEventListener('click', e => { if (e.target.closest('a')) sheetOpen(false); });
  document.addEventListener('pointerdown', e => {
    if (sheet.classList.contains('is-open') && !e.target.closest('#sheet, #nav-now')) sheetOpen(false);
    if (!keysEl.hidden && !e.target.closest('#keys, #keys-btn')) keysOpen(false);
  });

  const keysBtn = $('#keys-btn'), keysEl = $('#keys');
  function keysOpen(on) { keysEl.hidden = !on; keysBtn.setAttribute('aria-expanded', String(on)); }
  keysBtn.addEventListener('click', () => keysOpen(keysEl.hidden));

  function key(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, el = e.target && e.target.closest ? e.target : document.body;
    if (/^(Shift|Control|Alt|Meta|CapsLock)$/.test(k)) return;
    const field = el.closest('input, textarea, select, [contenteditable="true"], .notes');
    const control = el.closest('button, a, summary, video');
    const space = k === ' ' || k === 'Spacebar';
    if (!introDone) {
      if (k === 'Escape' || (k === 'Enter' && !field && (!control || control === skipBtn))) { e.preventDefault(); skipIntro(); }
      return;
    }
    const wasTour = tour.on;
    if (wasTour && control !== tourBtn) tourStop();          // any key hands the walk back
    if (k === 'Escape') {
      if (sheet.classList.contains('is-open')) { e.preventDefault(); sheetOpen(false); nowBtn.focus(); }
      else if (!keysEl.hidden) { e.preventDefault(); keysOpen(false); keysBtn.focus(); }
      return;
    }
    if (field) return;                                       // typing, or reading the notes: the keys stay with the page
    if (control && (space || k === 'Enter')) return;         // buttons and links keep their own keys
    const i = navBase(), last = S.length - 1;
    let used = true;
    if (k === 'ArrowDown' || k === 'PageDown' || (space && !e.shiftKey)) { if (inGate()) walkTo(0); else if (i < last) walkTo(i + 1); else used = false; }
    else if (k === 'ArrowUp' || k === 'PageUp' || (space && e.shiftKey)) { if (i > 0 && !(i === last && window.scrollY > S[last].top + 8)) walkTo(i - 1); else if (i === 0 && S[0].top > 8 && window.scrollY > 8) toTitle(); else used = false; }
    else if (k === 'Home') toTitle();
    else if (k === 'Enter' && inGate()) walkTo(0);
    else if (k === 'End') walkTo(last);
    else if (k === 'ArrowRight') stepBy(1);
    else if (k === 'ArrowLeft') stepBy(-1);
    else if (k.length === 1 && k >= '1' && k <= String(S.length)) goTo(S[+k - 1].id);
    else if (k === 'm' || k === 'M') cycleMode();
    else if (k === 't' || k === 'T') { if (!wasTour) tourStart(); }
    else if (k === '?') keysOpen(keysEl.hidden);
    else if (k === 'Enter' && curOn === 2 && S[2].k >= 1 && S[2].k <= NT) openTake(S[2].k - 1);
    else used = false;
    if (used) e.preventDefault();
  }

  /* ---------- the tour: every stop, hands free ---------- */
  const tourBtn = $('#tour'), tourLbl = $('span', tourBtn), tourBar = $('.tool__bar', tourBtn);
  const tour = { on: false, timer: 0 };
  const DWELL = { top: 3.2, services: 4.6, work: 2.1, numbers: 5.4, process: 4.2, people: 4.8, faq: 3.8 };
  function tourWait() {
    if (!tour.on) return;
    clearTimeout(tour.timer);
    tour.timer = setTimeout(tourNext, (DWELL[S[curNear].id] || 3) * 1000);
  }
  function tourNext() {
    if (!tour.on) return;
    if (inGate()) return scrollToY(Math.ceil(S[0].top), tourWait, quickGo ? 1.7 : GATE_IN + .3);   // the title card is the tour's first shot
    const s = S[curNear], last = S.length - 1;
    if (s.i === last) return tourStop(true);
    if (curOn === s.i && s.n > 1 && s.k < s.n - 1) return toStep(s.id, s.k + 1, true);
    const nx = S[s.i + 1];
    const a = document.activeElement, st = a && a.closest && a.closest('.stop');
    if (st && st !== nx.el) a.blur();                        // focus never stays behind in a stop the tour has left
    history.replaceState(null, '', '#' + nx.id);
    scrollToY(Math.ceil(nx.top), nx.i === last ? () => tourStop(true) : tourWait, true);
  }
  function tourStart() {
    if (tour.on || !introDone) return;
    tour.on = true;
    tourBtn.setAttribute('aria-pressed', 'true');
    tourLbl.textContent = 'Pause tour';
    liveEl.textContent = 'Tour playing. Scroll or press any key to take over.';
    sheetOpen(false);
    if (curNear === S.length - 1) scrollToY(0, tourWait, true);
    else { quickGo = true; tourNext(); quickGo = false; }   // the tour moves the instant it is asked: no wait, no slow start
  }
  function tourStop(done) {
    if (!tour.on) return;
    tour.on = false;
    clearTimeout(tour.timer);
    tourBtn.setAttribute('aria-pressed', 'false');
    tourLbl.textContent = 'Play tour';
    tourBar.style.transform = 'scaleX(0)';
    liveEl.textContent = done === true ? 'Tour complete.' : 'Tour paused.';
  }
  tourBtn.addEventListener('click', () => (tour.on ? tourStop() : tourStart()));
  const gateIn = $('#gate-in'), gateTour = $('#gate-tour');
  if (gateIn) gateIn.addEventListener('click', () => { walkTo(0); S[0].el.focus({ preventScroll: true }); });
  if (gateTour) gateTour.addEventListener('click', () => { if (!tour.on) tourStart(); });
  window.addEventListener('wheel', () => { if (tour.on) tourStop(); }, { passive: true });
  window.addEventListener('touchstart', e => { if (tour.on && !(e.target.closest && e.target.closest('#tour'))) tourStop(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) tourStop(); });

  function pause(on) {
    paused = on;
    if (on) tourStop();
    if (lenis) { if (on) lenis.stop(); else lenis.start(); }
    syncReel();
  }
  // keyboard users who tab into a callout that is not on screen get flown to it
  $('#main').addEventListener('focusin', e => {
    if (jumping) return;
    const el = e.target.closest('.stop');
    const s = el && S.find(x => x.el === el);
    if (s && s.i !== curOn && s.id !== 'contact') scrollToY(Math.ceil(s.top));
  });

  /* ---------- controls ---------- */
  const modeBtns = $$('.mode button');
  function setMode(m) {
    modeNow = m;
    root.dataset.mode = m;
    modeBtns.forEach(x => { const on = x.dataset.mode === m; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    gsap.to(U.uDepth, { value: m === 'depth' ? 1 : 0, duration: .8, ease: 'power2.inOut', overwrite: true });
    gsap.to(U.uTherm, { value: m === 'thermal' ? 1 : 0, duration: .8, ease: 'power2.inOut', overwrite: true });
    pulseAt = t;
  }
  const MODES = ['points', 'depth', 'thermal'];
  const cycleMode = () => setMode(MODES[(MODES.indexOf(modeNow) + 1) % MODES.length]);
  modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  root.dataset.mode = modeNow;
  if (finePointer) {
    window.addEventListener('pointermove', e => {
      pcx = e.clientX; pcy = e.clientY;
      mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; lastMove = t;
      overUI = !!(e.target.closest && e.target.closest('.panel, .hud, .rail, .inst, .feed, .end, .tag, .hot'));
    }, { passive: true });
  }

  /* ---------- objects you can fly to, and a plan of the set ---------- */
  const hots = [
    { p: A.camera, id: 'work' },
    ...A.lights.map((p, k) => ({ p, id: 'services', k })),
    { p: A.monitor, id: 'numbers' },
    { p: A.slate, id: 'process' },
    { p: A.chairs[2], id: 'people', k: 0 },
    { p: A.chairs[3], id: 'people', k: 1 },
  ];
  function flyHot(h) {
    if (h.k) { toStep(h.id, h.k); history.replaceState(null, '', '#' + h.id); byId[h.id].el.focus({ preventScroll: true }); }
    else goTo(h.id);
  }
  hots.forEach(h => {
    h.el = document.createElement('span');
    h.el.className = 'hot';
    h.el.style.visibility = 'hidden';
    h.shown = false;
    h.el.addEventListener('click', () => flyHot(h));
    tagsEl.appendChild(h.el);
  });
  function nearHot(x, y) {
    let best = null, bd = phone ? 40 : 54;
    for (const h of hots) {
      if (curOn >= 0 && S[curOn].id === h.id && (h.k == null || h.k === S[curOn].k)) continue;
      project(h.p, sp);
      if (sp.z >= 1) continue;
      const d = Math.hypot(sp.x - x, sp.y - y);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }
  function pick(x, y) {
    if (inGate()) return walkTo(0);                           // on the title card a click anywhere steps inside
    const tk = hitTake(x, y);
    if (tk >= 0) return openTake(tk);
    const h = nearHot(x, y);
    if (h) flyHot(h);
  }

  const mapEl = $('#map'), NS = 'http://www.w3.org/2000/svg';
  const MAPV = { x: -6.9, z: -5.6, s: 13.8 };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const a in attrs) n.setAttribute(a, attrs[a]); parent.appendChild(n); return n; };
  const mapSvg = mk('svg', { viewBox: `${MAPV.x} ${MAPV.z} ${MAPV.s} ${MAPV.s}`, focusable: 'false' }, mapEl);
  mapEl.setAttribute('aria-hidden', 'true');
  mk('rect', { class: 'map__set', x: -6, y: -4.2, width: 12, height: 11.2 }, mapSvg);
  mk('path', { class: 'map__set', d: world.wall.map(([x, z], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + z.toFixed(2)).join('') }, mapSvg);
  mk('path', { class: 'map__set', d: `M${world.station.x - .4} ${world.station.z}h.8M${world.station.x} ${world.station.z - .4}v.8` }, mapSvg);
  [A.lights[1], A.lights[2], A.chairs[2], A.chairs[3]].forEach(p => mk('circle', { class: 'map__obj', cx: p.x.toFixed(2), cy: p.z.toFixed(2), r: .2 }, mapSvg));
  mapEl.title = 'Plan of the set';
  const mapStops = [
    { x: -5.1, z: 6.1 }, { x: A.lights[0].x, z: A.lights[0].z }, { x: A.camera.x, z: A.camera.z }, { x: A.monitor.x, z: A.monitor.z },
    { x: A.slate.x, z: A.slate.z }, { x: (A.chairs[2].x + A.chairs[3].x) / 2, z: (A.chairs[2].z + A.chairs[3].z) / 2 }, { x: A.datum.x, z: A.datum.z }, { x: world.station.x, z: world.station.z },
  ].map(m => ({ ...m, el: mk('circle', { class: 'map__stop', cx: m.x.toFixed(2), cy: m.z.toFixed(2), r: .46 }, mapSvg) }));
  const mapEye = mk('path', { class: 'map__eye', d: 'M0 .45L-1.5 -2.7A3.1 3.1 0 0 1 1.5 -2.7Z' }, mapSvg);
  mapEl.addEventListener('click', e => {
    const r = mapEl.getBoundingClientRect();
    const x = MAPV.x + (e.clientX - r.left) / r.width * MAPV.s, z = MAPV.z + (e.clientY - r.top) / r.height * MAPV.s;
    let best = 0, bd = 1e9;
    mapStops.forEach((m, i) => { const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = i; } });
    sheetOpen(false);
    goTo(S[best].id);
  });

  /* ---------- drag to look around: it eases back when you let go ---------- */
  const canvas = renderer.domElement;
  const look = { yaw: 0, pitch: 0, ty: 0, tp: 0, id: -1, x: 0, y: 0, moved: 0, on: false, touch: false };
  canvas.addEventListener('pointerdown', e => {
    if (!introDone || (e.pointerType === 'mouse' && e.button !== 0)) return;
    look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; look.moved = 0; look.on = false; look.touch = e.pointerType === 'touch';
    if (!look.touch) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older engines */ } }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== look.id) return;
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    look.moved += Math.abs(dx) + Math.abs(dy);
    if (!look.on && look.moved > 6) { look.on = true; root.classList.add('is-drag'); }
    if (!look.on) return;
    look.ty = clamp(look.ty - dx / W * (look.touch ? 3 : 2.2), -.75, .75);
    if (!look.touch) look.tp = clamp(look.tp + dy / H * 1.3, -.26, .32);
  });
  const lookEnd = e => {
    if (e.pointerId !== look.id) return;
    const dragged = look.on;
    look.id = -1; look.on = false; look.ty = 0; look.tp = 0;
    root.classList.remove('is-drag');
    if (!dragged && e.type === 'pointerup') pick(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', lookEnd);
  canvas.addEventListener('pointercancel', lookEnd);

  /* ---------- keep it smooth: shed pixels, then points, when frames run slow ---------- */
  const QL = [];
  [[1, 1], [.75, 1], [.75, .78], [.5, .6]].forEach(([d, keep]) => {
    const q = { dpr: Math.max(1, baseDpr * d), keep }, last = QL[QL.length - 1];
    if (!last || last.dpr !== q.dpr || last.keep !== q.keep) QL.push(q);
  });
  let ql = 0, qN = -30, qSum = 0, qBad = 0, qLast = 0, qWas = 0, qTry = false, qHold = false;
  function setQuality(l) {
    ql = clamp(l, 0, QL.length - 1);
    const q = QL[ql];
    dpr = q.dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    U.uPx.value = dpr;
    U.uScale.value = (H * dpr) / (2 * Math.tan(camera.fov * Math.PI / 360));
    geo.setDrawRange(0, Math.floor(TOTAL * q.keep));
    U.uGain.value = Math.min(1.3, Math.pow(1 / q.keep, .6));
    if (introDone) roPts.textContent = fmt(TOTAL * q.keep);
    qN = -20; qSum = 0;
  }
  function watchFrames() {
    const now = performance.now(), d = now - qLast;
    qLast = now;
    if (qHold || !introSettled || d > 200) return;
    if (qN < 0) { qN++; return; }
    qSum += d;
    if (++qN < 50) return;
    const avg = qSum / qN;
    qSum = 0; qN = 0;
    if (qTry) {                                              // just stepped down: if nothing got faster the cap is elsewhere, so go back and leave it
      qTry = false; qBad = 0;
      if (avg > qWas * .9) { setQuality(ql - 1); qHold = true; }
    } else if (avg > 24 && ql < QL.length - 1) {
      if (++qBad >= 2) { qWas = avg; qBad = 0; qTry = true; setQuality(ql + 1); }
    } else qBad = 0;
  }

  function resize() {
    W = innerWidth; H = innerHeight; phone = W < 760; heroRest = 0;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W / H < .8 ? 60 : 42;
    layTakes();
    layName();
    U.uScale.value = (H * dpr) / (2 * Math.tan(camera.fov * Math.PI / 360));
    measure();
  }
  let rT = 0;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(resize, 120); });
  ScrollTrigger.create({ start: 0, end: 'max', onRefresh: measure });
  resize();
  if (S[0].top > 8 && window.scrollY < S[0].top * .1) root.dataset.gate = 'title';   // the title card's state is set before the first frame, in case frames are slow to come
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); layName(); });
  if (document.readyState === 'complete') measure(); else window.addEventListener('load', measure);

  /* ---------- every frame ---------- */
  function frameTick(time, deltaMs) {
    if (document.hidden || paused) return;
    const dt = Math.min(.05, (deltaMs || 16) / 1000);
    t += dt; frameN++;
    introStep();
    watchFrames();

    // where are we on the journey
    const y = window.scrollY;
    const gTop = S[0].top, g = gTop > 8 ? clamp(y / gTop) : 1;     // 0 on the title card, 1 once the set is whole
    let i = S.length - 1;
    for (let k = 0; k < S.length - 1; k++) { if (y < S[k + 1].top) { i = k; break; } }
    const s = S[i];
    const local = y - s.top;
    let p = 1, q = 0, inHold = true;
    if (local <= s.hold || i === S.length - 1) p = clamp(local / s.hold);
    else { inHold = false; q = clamp((local - s.hold) / Math.max(1, s.end - s.top - s.hold)); }

    let on = (inHold || q < .12) ? i : (q > .88 ? i + 1 : -1);
    if (g < .86) on = -1;
    if (on !== curOn) setOn(on);
    const gs = g < .1 ? 'title' : g < .8 ? 'fly' : '';
    if (gs !== gateNow) {
      gateNow = gs;
      if (gs) root.dataset.gate = gs; else delete root.dataset.gate;
      if (introDone && curNear === 0 && gs !== 'fly') liveEl.textContent = gs ? 'Title. Scroll, or press Enter, to step inside the set.' : `Stop 1 of ${S.length}: ${S[0].name}`;
      syncReel();
    }
    const near = (inHold || q < .5) ? i : i + 1;
    if (near !== curNear) setNear(near);
    if (inHold && s.n) {
      let k = Math.min(s.n - 1, Math.floor(p * s.n));
      if (lock && lock.i === i) k = lock.k;
      setStep(s, k);
    }

    // camera pose along the spline
    let u;
    const m = s.poses.length;
    if (inHold) {
      if (s.mode === 'step') {
        const spn = p * s.n, k = Math.min(s.n - 1, Math.floor(spn)), fr = spn - k;
        u = Math.min(m - 1, k < s.n - 1 ? k + ease(clamp((fr - .6) / .4)) : k);
      } else if (s.mode === 'ease') u = ease(p) * (m - 1);
      else if (s.mode === 'fly') u = clamp(p * s.n - .4, 0, m - 1);     // a step rests at .4 of its scroll, which is exactly its pose
      else u = p * (m - 1);
      u += s.i0;
    } else u = s.i0 + m - 1 + ease(q);
    u = clamp(u, 0, NK - 1);
    const ki = Math.min(NK - 2, Math.floor(u)), kf = u - ki;
    posCurve.getPoint(u / (NK - 1), wantPos);
    wantTgt.lerpVectors(KT[ki], KT[ki + 1], kf);
    if (phone) { const pk = lerp(KK[ki], KK[ki + 1], kf); wantPos.sub(wantTgt).multiplyScalar(pk).add(wantTgt); wantPos.y += lerp(KL[ki], KL[ki + 1], kf); }
    else if (u < 1.7) wantPos.sub(wantTgt).multiplyScalar(1 - .12 * clamp(1.7 - u)).add(wantTgt);   // on a desktop the overview steps in closer: the set has the frame
    if (g < 1) { const e = ease(clamp((g - .05) / .9)); wantPos.lerpVectors(GATE.p, wantPos, e); wantTgt.lerpVectors(GATE.c, wantTgt, e); }
    const formT = ease(clamp((g - .1) / .78));
    formK = first ? formT : damp(formK, formT, 7, dt);
    U.uForm.value = formK;
    if (first) { camPos.copy(wantPos); camTgt.copy(wantTgt); first = false; }
    camPos.x = damp(camPos.x, wantPos.x, 5, dt); camPos.y = damp(camPos.y, wantPos.y, 5, dt); camPos.z = damp(camPos.z, wantPos.z, 5, dt);
    camTgt.x = damp(camTgt.x, wantTgt.x, 5, dt); camTgt.y = damp(camTgt.y, wantTgt.y, 5, dt); camTgt.z = damp(camTgt.z, wantTgt.z, 5, dt);

    pmx = damp(pmx, mx, 3, dt); pmy = damp(pmy, my, 3, dt);
    const reach = camPos.distanceTo(camTgt);
    tmp2.copy(camPos).sub(camTgt).normalize();
    ik = damp(ik, intro.k, 9, dt);
    camera.position.copy(camPos).addScaledVector(tmp2, ik * reach * .32);
    camera.position.y += ik * 1.1 + Math.sin(t * .23) * .012 * reach;
    tmp.set(-tmp2.z, 0, tmp2.x).normalize();                         // camera right, on the floor plane
    camera.position.addScaledVector(tmp, (Math.sin(t * .17) * .014 + pmx * .022) * reach);
    camera.position.y += -pmy * .012 * reach;
    // a drag orbits the eye around what it is looking at, and lets go gently
    const lk = look.on ? 14 : 2.6;
    look.yaw = damp(look.yaw, look.ty, lk, dt); look.pitch = damp(look.pitch, look.tp, lk, dt);
    if (Math.abs(look.yaw) > .0005 || Math.abs(look.pitch) > .0005) {
      sph.setFromVector3(tmp.copy(camera.position).sub(camTgt));
      sph.theta += look.yaw;
      sph.phi = clamp(sph.phi - look.pitch, .06, 1.5);
      camera.position.copy(camTgt).add(tmp.setFromSpherical(sph));
    }
    camera.lookAt(camTgt);

    // keep the subject clear of the callout
    const side = on >= 0 ? S[on].side : S[near].side;
    const gk = 1 - ease(clamp(g / .9));                              // the title card is framed dead centre
    const sxT = (phone ? 0 : (S[near].id === 'top' ? .09 : S[near].id === 'contact' ? -.2 : S[near].id === 'work' ? 0 : side === 'l' ? .17 : -.17)) * (1 - gk);
    // phone, overview: the copy takes the lower part of the screen, so the set is framed in whatever is left above it
    if (phone && on === 0 && (!heroRest || (Math.abs(y - gTop) < 2 && frameN % 40 === 0))) heroRest = S[0].panel.getBoundingClientRect().top;
    const syTop = heroRest > 120 ? clamp(.5 - (104 + heroRest) / (2 * H), .08, .22) : .1;
    const syT = lerp(S[near].id === 'work' ? fly.sy : phone ? (S[near].id === 'contact' ? .23 : S[near].id === 'top' ? syTop : .19) : S[near].id === 'top' ? .03 : 0, GATE.sy, gk);
    shiftX = damp(shiftX, sxT, 2.6, dt); shiftY = damp(shiftY, syT, 2.6, dt);
    camera.setViewOffset(W, H, -shiftX * W, shiftY * H, W, H);
    camera.updateMatrixWorld();

    // uniforms
    U.uTime.value = t;
    // lights up
    const gateK = 1 - formK, lv = U.uLit.value, ls = t - litStart;
    lv.set(strike(ls - LIT_AT[0]), strike(ls - LIT_AT[1]), strike(ls - LIT_AT[2]));
    litAvg = (lv.x + lv.y + lv.z) / 3;
    U.uAspect.value = W / H;
    const litShow = gateK > .01 && introDone;
    litPlane.visible = litShow;
    if (litShow) {
      litMat.uniforms.uK.value = gateK * (1 - Math.max(U.uDepth.value, U.uTherm.value));
      const hw = GATE.w / 2, R = U.uGateR.value;
      for (let i = 0; i < 3; i++) {
        const u = (i - 1) * .66 * hw;
        litPt.set(GATE.c.x + R.x * u - .3, GATE.c.y, GATE.c.z + R.z * u + .2).project(camera);
        litMat.uniforms.uPool.value[i].set(litPt.x, litPt.y);
      }
      litMat.uniforms.uPoolW.value = Math.abs(litMat.uniforms.uPool.value[2].x - litMat.uniforms.uPool.value[0].x) * .3;
      // the torch follows the pointer; left alone, it wanders across the name by itself
      const mid = litMat.uniforms.uPool.value[1], span = Math.abs(litMat.uniforms.uPool.value[2].x - litMat.uniforms.uPool.value[0].x);
      const own = t - torchSeen < 3.5;
      const tx = own ? torchX : mid.x + Math.sin(t * .55) * span * .7, ty = own ? torchY : mid.y + Math.sin(t * .83 + 1) * .08;
      U.uTorch.value.set(damp(U.uTorch.value.x, tx, own ? 14 : 2.5, dt), damp(U.uTorch.value.y, ty, own ? 14 : 2.5, dt));
    }
    U.uTorchA.value = damp(U.uTorchA.value, litShow ? 1 : 0, 3, dt);
    U.uScan.value = introDone ? 999 : intro.scan;
    U.uScan2.value = introDone ? -999 : intro.scan2;
    if (!introDone) {
      scanMat.uniforms.uDir.value = intro.dir;
      scanMat.uniforms.uHead.value = intro.dir > 0 ? intro.scan : intro.scan2;
    }

    let fa = -9, fb = -9, fT = 0;
    if (on >= 0) {
      const so = S[on];
      if (so.id === 'services') { fa = fb = 4 + so.k; fT = 1; }
      else if (so.id === 'work') { fa = fb = 3; fT = 1; }
      else if (so.id === 'numbers') { fa = fb = 7; fT = 1; }
      else if (so.id === 'process') { fa = fb = 8; fT = 1; }
      else if (so.id === 'people') { fa = fb = so.k < 2 ? 9 + so.k : 12; fT = 1; }
    }
    if (fT && (U.uFocus.value.x !== fa || U.uFocus.value.y !== fb)) { U.uFocus.value.set(fa, fb); focusAmt = Math.min(focusAmt, .12); }
    focusAmt = damp(focusAmt, fT, fT ? 3.2 : 5, dt);
    U.uFocusAmt.value = focusAmt;

    const svc = on === 1, sk = S[1].k;
    const G = U.uGlow.value, Rr = U.uRays.value;
    ['x', 'y', 'z'].forEach((ax, l) => {
      G[ax] = damp(G[ax], svc ? (l <= sk ? 1 : .06) : .42, 4, dt);
      Rr[ax] = damp(Rr[ax], svc ? (l === sk ? 1 : l < sk ? .28 : 0) : 0, 4, dt);
    });

    flyTick(dt, on === 2 && introDone);
    U.uSubject.value = 1 - fly.amt * .92;
    mon.u.uOpacity.value = formK * formK * formK;                   // no monitor until there is a cart to stand it on

    // re-scan ring, now and then
    if (introDone && t - pulseAt > 9) pulseAt = t;
    const pa = (t - pulseAt) / 3.4;
    U.uPulse.value = introDone && pa >= 0 && pa < 1 ? pa * 17 : -1;

    // pointer beam
    const beamT = finePointer && introDone && !overUI && t - lastMove < 2.6 ? 1 : 0;
    beam = damp(beam, beamT, beamT ? 8 : 2, dt);
    U.uBeam.value = beam;
    if (beam > .01) {
      ndc.set(mx, -my);
      raycaster.setFromCamera(ndc, camera);
      U.uRayO.value.copy(raycaster.ray.origin);
      U.uRayD.value.copy(raycaster.ray.direction);
    }

    // labels and dimension lines
    const tagsOn = introDone && on === near && (near === 0 || near === 6 || near === 7);
    tagsAmt = damp(tagsAmt, tagsOn ? 1 : 0, 4, dt);
    dimMat.opacity = tagsAmt * (phone && near !== 7 ? 0 : .5);
    dimLines.visible = dimMat.opacity > .01;
    tagsEl.classList.toggle('is-on', tagsOn);
    // the form rides up over the plan: the HUD gets a plate once it arrives, and on a phone labels stop at its edge
    const top7 = near === 7 ? S[7].panel.getBoundingClientRect().top : 1e9;
    const formTop = phone ? top7 : 1e9;
    const under7 = top7 < (phone ? 118 : 66);
    if (under7 !== isUnder) { isUnder = under7; root.classList.toggle('is-under', under7); }
    if (tagsAmt > .02) {
      placed.length = 0;
      const pr = on > 0 || (on === 0 && !phone) ? S[on].panel.getBoundingClientRect() : null;   // nothing is pinned underneath a callout, or under the desktop caption
      const clear = (x, y) => !pr || x < pr.left - 8 || x > pr.right + 8 || y < pr.top - 8 || y > pr.bottom + 8;
      const tools = (x, y) => phone && ((x < 280 && y < 108) || (near === 0 && x < 198 && y < 240));
      const floorY = Math.min(H - (phone ? 68 : 20), formTop - 10, phone && near === 0 && heroRest ? heroRest - 10 : 1e9);
      for (const h of hots) {
        project(h.p, sp);
        const show = sp.z < 1 && sp.x > 20 && sp.x < W - (phone ? 20 : clamp(W * .09, 96, 136) + 14) && sp.y > 72 && sp.y < floorY - 8 && clear(sp.x, sp.y) && !tools(sp.x, sp.y);
        if (show !== h.shown) { h.shown = show; h.el.style.visibility = show ? 'visible' : 'hidden'; }
        if (show) h.el.style.transform = `translate(${sp.x.toFixed(1)}px,${sp.y.toFixed(1)}px)`;
      }
      for (const tg of tags) {
        const hide = (phone && (tg.dim ? near !== 7 : tg.minor)) || (near === 6 && tg.label === 'Subject');   // the notes' own marker sits there
        project(tg.pos, sp);
        const under = tools(sp.x, sp.y) || !clear(sp.x, sp.y);
        let show = !hide && !under && sp.z < 1 && sp.x > 8 && sp.x + (phone ? 60 : tg.label.length * 7 + 92) < W && sp.y > 56 && sp.y < floorY;
        if (show && phone) {                                           // small screen: a label that would sit on another one steps aside
          const x0 = sp.x - 6, x1 = sp.x + tg.label.length * 5.7 + 12, y0 = sp.y - (tg.shown ? 8 : 10), y1 = sp.y + (tg.shown ? 8 : 10);
          for (let i = 0; i < placed.length; i += 4) if (x0 < placed[i + 1] && x1 > placed[i] && y0 < placed[i + 3] && y1 > placed[i + 2]) { show = false; break; }
          if (show) placed.push(x0, x1, y0, y1);
        }
        if (show !== tg.shown) { tg.shown = show; tg.el.style.visibility = show ? 'visible' : 'hidden'; }
        if (show) tg.el.style.transform = `translate(${sp.x.toFixed(1)}px,${sp.y.toFixed(1)}px) translate(-3px,-50%)`;
      }
    }

    // leader line from the callout to the thing it describes
    let anchor = null, rectEl = null;
    if (introDone && on >= 0) {
      const so = S[on];
      anchor = so.anchor(so.k);
      rectEl = so.id === 'top' ? feedEl : so.panel;
    }
    let drawn = false;
    if (anchor && rectEl) {
      project(anchor, sp);
      if (sp.z < 1 && sp.x > 0 && sp.x < W && sp.y > 0 && sp.y < H) {
        const r = rectEl.getBoundingClientRect();
        const inside = sp.x > r.left - 6 && sp.x < r.right + 6 && sp.y > r.top - 6 && sp.y < r.bottom + 6;
        if (!inside && r.width > 0) {
          let px, py, ex, ey;
          if (phone) {
            const up = sp.y < r.top;
            px = clamp(sp.x, r.left + 22, r.right - 22); py = up ? r.top : r.bottom;
            ex = px; ey = py + (up ? -18 : 18);
          } else {
            const left = sp.x < r.left;
            px = left ? r.left : sp.x > r.right ? r.right : (sp.x < (r.left + r.right) / 2 ? r.left : r.right);
            py = clamp(sp.y, r.top + 18, Math.min(r.bottom - 18, r.top + 34));
            ex = px + (left ? -1 : 1) * Math.min(64, Math.abs(sp.x - px) * .4); ey = py;
          }
          const dx = sp.x - ex, dy = sp.y - ey, dl = Math.hypot(dx, dy) || 1, cut = Math.min(8, dl);
          lPath.setAttribute('d', `M${px.toFixed(1)} ${py.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}L${(sp.x - dx / dl * cut).toFixed(1)} ${(sp.y - dy / dl * cut).toFixed(1)}`);
          lMark.setAttribute('transform', `translate(${sp.x.toFixed(1)} ${sp.y.toFixed(1)})`);
          if (frameN % 12 === 0) {
            lText.textContent = '';   // the coordinate label on the anchor was removed at the team's request
            const flip = sp.x > W - 250;
            lText.setAttribute('x', flip ? -16 : 16);
            lText.setAttribute('text-anchor', flip ? 'end' : 'start');
          }
          drawn = true;
        }
      }
    }
    leaderEl.classList.toggle('is-on', drawn);

    // readouts
    if (frameN % 6 === 0) {
      const c = camera.position;
      roXyz.textContent = `X ${c.x.toFixed(2)} Y ${c.y.toFixed(2)} Z ${c.z.toFixed(2)}`;
    }
    if (frameN % 4 === 0) {
      if (finePointer) {
        const free = introDone && !overUI && !look.on && pcx >= 0;
        const zoom = free && hitTake(pcx, pcy) >= 0, pk = free && !zoom && !!nearHot(pcx, pcy);
        if (zoom !== cursorZoom) { cursorZoom = zoom; root.classList.toggle('is-zoom', zoom); }
        if (pk !== cursorPick) { cursorPick = pk; root.classList.toggle('is-pick', pk); }
      }
      const c = camera.position;
      mapEye.setAttribute('transform', `translate(${clamp(c.x, MAPV.x + .6, MAPV.x + MAPV.s - .6).toFixed(2)} ${clamp(c.z, MAPV.z + .6, MAPV.z + MAPV.s - .6).toFixed(2)}) rotate(${(Math.atan2(camTgt.x - c.x, c.z - camTgt.z) * 57.2958).toFixed(1)})`);
      if (tour.on) tourBar.style.transform = `scaleX(${clamp(y / Math.max(1, S[S.length - 1].top)).toFixed(3)})`;
    }

    const mk = Math.max(U.uDepth.value, U.uTherm.value);             // depth and thermal are read with the room lights down
    const dk = (1 - litAvg) * (1 - formK) * 1;   // the room is dark until the lights strike
    if (Math.abs(mk - bgK) > .002 || Math.abs(dk - bgD) > .004) { bgK = mk; bgD = dk; U.uBg.value.lerpVectors(BG, BG_MODE, mk).multiplyScalar(1 - .55 * dk); renderer.setClearColor(clearCol.setRGB(U.uBg.value.x, U.uBg.value.y, U.uBg.value.z, THREE.SRGBColorSpace), 1); }
    renderer.render(scene, camera);
  }
  gsap.ticker.add(frameTick);

  /* ---------- intro: the sweep, timed on the wall clock so a slow tab can never strand it ---------- */
  const skipBtn = $('#skip-intro');
  const INTRO = { p1: 1.1, gap: .12, p2: 1.3, live: 2.45, done: 2.75, settle: 3.6, cap: 4.6, wait: 8 };
  const bootLabel = $('#boot-label');
  let scanHalf = 0, introPass = 0;
  const io2 = x => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  let introSec = 0, introLast = 0, introRate = 1, introOn = false, introSettled = false, liveOn = false, introTimer = 0;
  function introApply() {
    const sec = introSec;
    const k1 = io2(clamp((sec - .1) / INTRO.p1)), t2 = .1 + INTRO.p1 + INTRO.gap, k2 = io2(clamp((sec - t2) / INTRO.p2));
    intro.scan = lerp(-scanHalf, scanHalf, k1);
    intro.scan2 = sec < t2 ? 99 : lerp(scanHalf, -scanHalf, k2);
    intro.dir = sec < t2 ? 1 : -1;
    intro.k = Math.pow(1 - clamp(sec / INTRO.settle), 3);
    scanMat.uniforms.uA.value = 1 - clamp((sec - (t2 + INTRO.p2 - .12)) / .3);
    if (!introDone) {
      const k = k1 * .3 + k2 * .7, pass = sec < t2 ? 1 : 2;
      if (pass !== introPass && bootLabel) { introPass = pass; bootLabel.textContent = pass === 1 ? 'Pass 1 of 2 · rough' : 'Pass 2 of 2 · fine'; }
      const pct = String(Math.round(k * 100)).padStart(3, '0');
      if (pct !== bootPct.textContent) { bootPct.textContent = pct; roPts.textContent = fmt(TOTAL * k); }
      bootBar.style.transform = `scaleX(${k.toFixed(3)})`;
    }
    if (sec >= INTRO.live && !liveOn) { liveOn = true; root.classList.add('is-live'); }
    if (sec >= INTRO.done && !introDone) introEnd();
    if (sec >= INTRO.settle) { introSettled = true; clearInterval(introTimer); }
  }
  function introStep() {
    if (!introOn || introSettled) return;
    const now = performance.now();
    introSec += (now - introLast) / 1000 * introRate;
    introLast = now;
    introApply();
  }
  function introStart() {
    if (introOn) return;
    introOn = true;
    scanHalf = 1.06;                                         // just past each edge of the screen
    scanMat.uniforms.uW.value = phone ? .5 : .26;
    introLast = performance.now();
    skipBtn.hidden = false;
    introTimer = setInterval(introStep, 100);                // frames or no frames, the clock keeps counting
    setTimeout(() => { if (!introSettled) { introSec = INTRO.settle; introApply(); } }, INTRO.cap * 1000);
  }
  function introEnd() {
    introDone = true;
    litStart = t;
    scanPlane.visible = false;
    roPts.textContent = fmt(TOTAL * QL[ql].keep);
    bootPct.textContent = '100';
    bootBar.style.transform = 'scaleX(1)';
    pulseAt = t + 2;
    gsap.to(mon.u.uShow, { value: 1, duration: 1.2, ease: 'power2.out' });
    if (document.activeElement === skipBtn) skipBtn.blur();
    skipBtn.classList.add('is-out');
    setTimeout(() => { skipBtn.hidden = true; }, 450);
    setNear(curNear < 0 ? 0 : curNear);
    root.classList.add('is-in');
    if (inGate()) liveEl.textContent = 'Out of Syllabus Productions. Scroll, or press Enter, to step inside the set.';
    syncReel();
  }
  function skipIntro() {
    if (introDone) return;
    introStart();
    introRate = 8;                                           // the rest of the sweep runs in a blink, so nothing snaps
  }
  skipBtn.addEventListener('click', skipIntro);
  if (!document.hidden) introStart();
  else {                                                     // opened in a background tab: hold the sweep for when it is looked at, but not for ever
    const wake = () => { document.removeEventListener('visibilitychange', wake); introStart(); };
    document.addEventListener('visibilitychange', wake);
    setTimeout(introStart, INTRO.wait * 1000);
  }

  // arriving on a deep link
  if (location.hash && byId[location.hash.slice(1)] && location.hash !== '#top') {
    let landed = false;
    const land = () => {
      if (landed) return;
      landed = true;
      measure();
      window.scrollTo(0, Math.ceil(byId[location.hash.slice(1)].top));
    };
    requestAnimationFrame(land);
    setTimeout(land, 150);                                   // a throttled tab may not give a frame for a long while
  }

  const api = {
    jump, toStep, key, pause, S, U, measure, intro, look, tour, setQuality, skipIntro,
    get on() { return curOn; }, get near() { return curNear; }, get total() { return TOTAL; }, get done() { return introDone; },
    get gate() { return gateNow; }, get form() { return formK; }, GATE,
    get quality() { return { level: ql, levels: QL.length, dpr, keep: QL[ql].keep, drawn: Math.min(TOTAL, geo.drawRange.count) }; },
  };
  window.__scan = api;
  return api;
}

/* =========================================================
   THE SET · sampled as points on simple surfaces
   attributes: position · aData(obj, part, seed, kind) · aExtra(along, heat)
   kind: 0 base · 1 detail (shown when the object is in focus) · 2 light ray
         3 dust · 4 diffuser glow · 5 take digit · 6 floor
   obj:  0 floor/cables · 1 backdrop · 2 subject · 3 camera · 4-6 lights
         7 monitor cart · 8 slate · 9-10 chairs · 11 grip · 12 the clients' chair
   ========================================================= */
function buildWorld(THREE, Q) {
  const P = [], D = [], E = [];
  const R = Math.random, TAU = Math.PI * 2;
  const M = new THREE.Matrix4(), stack = [], tv = new THREE.Vector3();
  const cur = { obj: 0, part: 0, kind: 0, heat: .1, detail: 0 };
  const set = o => Object.assign(cur, o);
  const N = n => Math.max(3, Math.round(n * Q));
  const sq = Math.sqrt(Q);

  function emit(x, y, z, kind, along) {
    tv.set(x, y, z).applyMatrix4(M);
    P.push(tv.x, tv.y, tv.z);
    D.push(cur.obj, cur.part, R(), kind);
    E.push(along || 0, cur.heat);
  }
  function fill(n, fn) {
    const a = N(n);
    for (let i = 0; i < a; i++) fn(cur.kind, i, a);
    if (cur.kind === 0 && cur.detail > 0) { const d = Math.round(a * cur.detail); for (let i = 0; i < d; i++) fn(1, i, d); }
  }
  function at(pos, rot, fn) {
    stack.push(M.clone());
    M.multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1)));
    fn();
    M.copy(stack.pop());
  }
  const wp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M);
  const wd = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(M);

  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const basis = d => { const e1 = unit(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); return [e1, cross(d, e1)]; };
  const mix = (a, b, t) => a + (b - a) * t;

  function line(a, b, n) {
    fill(n, (k, i, c) => { const t = c > 1 ? clamp((i + (R() - .5) * .4) / (c - 1)) : 0; emit(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), k); });
  }
  function tube(a, b, r, n) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [e1, e2] = basis(unit(d));
    fill(n, k => {
      const t = R(), th = R() * TAU, c = Math.cos(th) * r, s = Math.sin(th) * r;
      emit(a[0] + d[0] * t + e1[0] * c + e2[0] * s, a[1] + d[1] * t + e1[1] * c + e2[1] * s, a[2] + d[2] * t + e1[2] * c + e2[2] * s, k);
    });
  }
  function ring(c, nrm, r, n, w = 0) {
    const [e1, e2] = basis(unit(nrm));
    fill(n, k => {
      const th = R() * TAU, rr = r + (R() - .5) * w, x = Math.cos(th) * rr, y = Math.sin(th) * rr;
      emit(c[0] + e1[0] * x + e2[0] * y, c[1] + e1[1] * x + e2[1] * y, c[2] + e1[2] * x + e2[2] * y, k);
    });
  }
  function disc(c, nrm, r, n) {
    const [e1, e2] = basis(unit(nrm));
    fill(n, k => {
      const th = R() * TAU, rr = Math.sqrt(R()) * r, x = Math.cos(th) * rr, y = Math.sin(th) * rr;
      emit(c[0] + e1[0] * x + e2[0] * y, c[1] + e1[1] * x + e2[1] * y, c[2] + e1[2] * x + e2[2] * y, k);
    });
  }
  function quad(o, u, w, n, edge = .3) {
    fill(n, k => {
      let a = R(), b = R();
      if (R() < edge) { const s = (R() * 4) | 0; if (s === 0) a = 0; else if (s === 1) a = 1; else if (s === 2) b = 0; else b = 1; }
      emit(o[0] + u[0] * a + w[0] * b, o[1] + u[1] * a + w[1] * b, o[2] + u[2] * a + w[2] * b, k);
    });
  }
  function box(c, s, n, edge = .42) {
    const hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2, ax = s[1] * s[2], ay = s[0] * s[2], az = s[0] * s[1], tot = ax + ay + az;
    fill(n, k => {
      let x = (R() * 2 - 1) * hx, y = (R() * 2 - 1) * hy, z = (R() * 2 - 1) * hz;
      if (R() < edge) {
        const free = (R() * 3) | 0;
        if (free !== 0) x = R() < .5 ? -hx : hx;
        if (free !== 1) y = R() < .5 ? -hy : hy;
        if (free !== 2) z = R() < .5 ? -hz : hz;
      } else {
        const r = R() * tot;
        if (r < ax) x = R() < .5 ? -hx : hx; else if (r < ax + ay) y = R() < .5 ? -hy : hy; else z = R() < .5 ? -hz : hz;
      }
      emit(c[0] + x, c[1] + y, c[2] + z, k);
    });
  }
  function ellipsoid(c, rad, n) {
    fill(n, k => { const z = R() * 2 - 1, th = R() * TAU, q = Math.sqrt(1 - z * z); emit(c[0] + rad[0] * q * Math.cos(th), c[1] + rad[1] * z, c[2] + rad[2] * q * Math.sin(th), k); });
  }
  function cable(pts, n) {
    const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], .012, p[1])));
    const v = new THREE.Vector3();
    fill(n, (k, i, c) => { cv.getPoint(c > 1 ? i / (c - 1) : 0, v); emit(v.x + (R() - .5) * .014, .006 + R() * .016, v.z + (R() - .5) * .014, k); });
  }
  const tcan = document.createElement('canvas');
  const tctx = tcan.getContext('2d', { willReadFrequently: true });
  function text(str, c, height, n, maxW) {
    const font = '400 96px Michroma, "Arial Black", Arial, sans-serif';
    tctx.font = font;
    const tw = Math.ceil(tctx.measureText(str).width) + 16;
    tcan.width = tw; tcan.height = 150;
    tctx.font = font; tctx.fillStyle = '#fff'; tctx.textBaseline = 'alphabetic';
    tctx.fillText(str, 8, 112);
    const img = tctx.getImageData(0, 0, tw, 150).data, lit = [];
    let y0 = 150, y1 = 0, x0 = tw, x1 = 0;
    for (let y = 0; y < 150; y++) for (let x = 0; x < tw; x++) if (img[(y * tw + x) * 4 + 3] > 120) {
      lit.push(x, y); if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
    }
    if (!lit.length) return;
    const sy = height / Math.max(1, y1 - y0);
    let sx = sy;
    if (maxW && (x1 - x0) * sx > maxW) sx = maxW / (x1 - x0);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = lit.length / 2;
    fill(n, k => { const j = (R() * m) | 0; emit(c[0] + (lit[j * 2] + R() - cx) * sx, c[1] - (lit[j * 2 + 1] + R() - cy) * sy, c[2], k); });
  }

  const anchors = { lights: [], chairs: [] };
  const tags = [], dims = [];

  /* ----- floor: a metre grid and the rings a scanner leaves ----- */
  const STATION = [0, 0, 4.6];
  set({ obj: 0, part: 0, kind: 6, heat: .05, detail: 0 });
  for (let x = -6; x <= 6; x++) line([x, 0, -4.2], [x, 0, 7], x % 2 === 0 ? 130 : 64);
  for (let z = -4; z <= 7; z++) line([-6, 0, z], [6, 0, z], z % 2 === 0 ? 140 : 70);
  for (let r = .45; r < 12.5; r = r * 1.075 + .05) {
    const c = N(r * 90);
    for (let i = 0; i < c; i++) {
      const th = R() * TAU, x = STATION[0] + Math.cos(th) * r, z = STATION[2] + Math.sin(th) * r;
      if (x > -6.6 && x < 6.6 && z > -4.3 && z < 7.4) emit(x, 0, z, 6);
    }
  }
  set({ kind: 0, heat: .1 });
  ring([0, .01, 4.6], [0, 1, 0], .14, 170);
  line([-.26, .01, 4.6], [.26, .01, 4.6], 60); line([0, .01, 4.34], [0, .01, 4.86], 60);
  set({ kind: 3, heat: .02 });
  fill(3000, k => emit((R() - .5) * 13, .2 + R() * 3.9, -4.4 + R() * 11, k));

  /* ----- backdrop: a curved cyclorama, swept in rows ----- */
  set({ obj: 1, kind: 0, heat: .1, detail: 0 });
  const wallZ = x => -4.7 + 1.5 * Math.pow(Math.abs(x) / 4.7, 2.4);
  const L1 = 2.1, RC = .85, HW = 2.85, ARC = Math.PI / 2 * RC, LT = L1 + ARC + HW;
  const cyc = (x, s) => {
    let y, dz;
    if (s < L1) { y = 0; dz = RC + (L1 - s); }
    else if (s < L1 + ARC) { const a = (s - L1) / RC; y = RC * (1 - Math.cos(a)); dz = RC * (1 - Math.sin(a)); }
    else { y = RC + (s - L1 - ARC); dz = 0; }
    emit(x, y, wallZ(x) + dz, 0);
  };
  const rows = Math.max(26, Math.round(84 * sq)), cols = Math.max(70, Math.round(240 * sq));
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) cyc(-4.7 + 9.4 * clamp((j + (R() - .5) * .6) / cols), LT * i / rows + (R() - .5) * .012);
  fill(4600, () => cyc((R() - .5) * 9.4, R() * LT));
  fill(1000, () => cyc((R() - .5) * 9.4, LT));
  fill(560, () => cyc(R() < .5 ? -4.7 : 4.7, R() * LT));
  tags.push({ label: 'Cyc · Backdrop', pos: new THREE.Vector3(-2.6, 3.85, wallZ(2.6)), minor: true });

  /* ----- subject: three plinths and a product ----- */
  set({ obj: 2, heat: .16 });
  tube([0, 0, -2.4], [0, .95, -2.4], .3, 2000); disc([0, .95, -2.4], [0, 1, 0], .3, 650); ring([0, .95, -2.4], [0, 1, 0], .3, 260); ring([0, 0, -2.4], [0, 1, 0], .3, 200);
  tube([0, .95, -2.4], [0, 1.2, -2.4], .085, 620);
  for (let i = 0; i < 5; i++) ring([0, 1.2 + i * .013, -2.4], [0, 1, 0], .085 - i * .011, 70);
  tube([0, 1.26, -2.4], [0, 1.34, -2.4], .03, 150); tube([0, 1.34, -2.4], [0, 1.378, -2.4], .037, 120);
  tube([.66, 0, -2.1], [.66, .55, -2.1], .2, 1000); disc([.66, .55, -2.1], [0, 1, 0], .2, 280); ellipsoid([.66, .68, -2.1], [.13, .13, .13], 560);
  tube([-.6, 0, -2.15], [-.6, .3, -2.15], .24, 760); disc([-.6, .3, -2.15], [0, 1, 0], .24, 280);
  at([-.6, .41, -2.15], [0, .6, 0], () => box([0, 0, 0], [.22, .22, .22], 560));
  anchors.datum = new THREE.Vector3(0, 1.42, -2.4);
  tags.push({ label: 'Subject', pos: new THREE.Vector3(.12, 1.62, -2.4), minor: true });

  /* ----- cine camera on sticks ----- */
  const CAM = [0, 0, 1.5];
  set({ obj: 3, part: 0, heat: .5, detail: .6 });
  at(CAM, [0, 0, 0], () => {
    const apex = [0, 1.1, 0];
    [[0, 0, .64], [-.56, 0, -.32], [.56, 0, -.32]].forEach(f => {
      const side = unit(cross(unit([f[0], -1.1, f[2]]), [0, 1, 0]));
      const o = [side[0] * .03, 0, side[2] * .03];
      tube([apex[0] + o[0], apex[1], apex[2] + o[2]], [f[0] + o[0], .02, f[2] + o[2]], .011, 300);
      tube([apex[0] - o[0], apex[1], apex[2] - o[2]], [f[0] - o[0], .02, f[2] - o[2]], .011, 300);
      line([f[0] * .5 + o[0], .58, f[2] * .5 + o[2]], [f[0] * .5 - o[0], .58, f[2] * .5 - o[2]], 26);
      line([f[0] * .58, .47, f[2] * .58], [0, .45, 0], 90);
      disc([f[0], .012, f[2]], [0, 1, 0], .05, 60);
    });
    tube([0, 1.08, 0], [0, 1.16, 0], .07, 300);
    box([0, 1.215, 0], [.15, .11, .13], 650);
    box([0, 1.287, .02], [.09, .025, .3], 280);
    tube([.085, 1.21, .05], [.34, 1.02, .6], .011, 200); tube([.3, 1.05, .515], [.345, 1.016, .612], .021, 150);
    box([0, 1.41, .06], [.19, .21, .34], 2500);                          // body
    box([.097, 1.42, .07], [.004, .12, .2], 260, .7);                    // side door
    tube([0, 1.42, -.11], [0, 1.42, -.34], .064, 1250);                  // lens
    [-.16, -.22, -.28].forEach(z => ring([0, 1.42, z], [0, 0, 1], .069, 150));
    disc([0, 1.42, -.335], [0, 0, 1], .056, 300); ring([0, 1.42, -.11], [0, 0, 1], .075, 160);
    box([0, 1.42, -.4], [.25, .19, .11], 1050, .62);                     // matte box
    quad([-.125, 1.515, -.455], [.25, 0, 0], [0, .09, -.15], 420, .5);   // french flag
    tube([-.04, 1.3, .16], [-.04, 1.3, -.43], .008, 150); tube([.04, 1.3, .16], [.04, 1.3, -.43], .008, 150);
    ring([.118, 1.36, -.2], [1, 0, 0], .045, 200); disc([.118, 1.36, -.2], [1, 0, 0], .018, 50);
    tube([0, 1.575, -.08], [0, 1.575, .2], .014, 250);                   // top handle
    line([0, 1.515, -.08], [0, 1.575, -.08], 30); line([0, 1.515, .2], [0, 1.575, .2], 30);
    at([-.175, 1.6, .1], [0, .35, 0], () => box([0, 0, 0], [.17, .105, .022], 480));
    line([-.09, 1.515, .1], [-.17, 1.55, .1], 30);
    box([0, 1.41, .267], [.11, .15, .07], 430);                          // battery
    tube([-.115, 1.47, 0], [-.115, 1.47, .23], .028, 250); ring([-.115, 1.47, .235], [0, 0, 1], .034, 70);
    line([.07, 1.515, .2], [.075, 1.69, .22], 46);
    anchors.camera = wp(0, 1.575, .06);
    tags.push({ label: 'Cam A', pos: wp(0, 1.8, 0), go: 'work' });
  });
  const lens = new THREE.Vector3(CAM[0], 1.42, CAM[2] - .34);
  const frame = { lens, c: new THREE.Vector3(CAM[0], 1.42, -1.5), hh: .675 };

  /* ----- three lights on stands ----- */
  const SUBJ = [0, 1.15, -2.4];
  function light(idx, bx, bz, h, target, shape, o, label) {
    set({ obj: 4 + idx, part: idx, kind: 0, heat: .25, detail: .5 });
    at([bx, 0, bz], [0, idx * 1.1, 0], () => {
      for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3, fx = Math.cos(a) * .55, fz = Math.sin(a) * .55;
        tube([0, .44, 0], [fx, .02, fz], .011, 170); line([0, .13, 0], [fx * .55, .25, fz * .55], 60);
      }
      tube([0, .1, 0], [0, h * .55, 0], .02, 340); tube([0, h * .55, 0], [0, h - .2, 0], .015, 280);
      ring([0, h * .55, 0], [0, 1, 0], .028, 70); ring([0, .44, 0], [0, 1, 0], .03, 70);
      ellipsoid([.3, .13, 0], [.18, .07, .11], 300);
    });
    const pv = [bx, h, bz], d = unit([target[0] - pv[0], target[1] - pv[1], target[2] - pv[2]]);
    const yaw = Math.atan2(-d[0], -d[2]), pitch = Math.asin(d[1]);
    const reach = Math.hypot(target[0] - pv[0], target[1] - pv[1], target[2] - pv[2]);
    at(pv, [pitch, yaw, 0], () => {
      set({ heat: .85 });
      tube([0, 0, .3], [0, 0, .03], .078, 500); disc([0, 0, .3], [0, 0, 1], .078, 130);
      [.1, .16, .22].forEach(z => ring([0, 0, z], [0, 0, 1], .089, 90));
      ring([0, 0, .02], [0, 0, 1], .115, 150);
      line([-.12, 0, .16], [-.12, -.2, .16], 46); line([.12, 0, .16], [.12, -.2, .16], 46); line([-.12, -.2, .16], [.12, -.2, .16], 56);
      set({ heat: .55 });
      const dp = o.d, b = .1;
      let inside, sample;
      if (shape === 'octa') {
        const r = o.r, ap = r * Math.cos(Math.PI / 8);
        const corner = i => { const a = (i + .5) * TAU / 8; return [Math.cos(a), Math.sin(a)]; };
        for (let i = 0; i < 8; i++) {
          const c0 = corner(i), c1 = corner(i + 1);
          fill(190, k => { const s = R(), t = Math.pow(R(), .8), x = mix(c0[0], c1[0], s), y = mix(c0[1], c1[1], s); emit(mix(x * b, x * r, t), mix(y * b, y * r, t), -dp * t, k); });
          line([c0[0] * b, c0[1] * b, 0], [c0[0] * r, c0[1] * r, -dp], 70);
          line([c0[0] * r, c0[1] * r, -dp], [c1[0] * r, c1[1] * r, -dp], 90);
          line([c0[0] * r, c0[1] * r, -dp - .05], [c1[0] * r, c1[1] * r, -dp - .05], 70);
        }
        inside = (x, y) => { for (let i = 0; i < 8; i++) { const a = i * TAU / 8; if (x * Math.cos(a) + y * Math.sin(a) > ap) return false; } return true; };
        sample = () => { let x, y; do { x = (R() * 2 - 1) * r; y = (R() * 2 - 1) * r; } while (!inside(x, y)); return [x * .9, y * .9]; };
        const st = .026 / sq;
        set({ kind: 4, heat: 1 });
        for (let x = -r; x < r; x += st) for (let y = -r; y < r; y += st) if (inside(x, y)) emit(x + (R() - .5) * st * .3, y + (R() - .5) * st * .3, -dp, 4);
      } else {
        const hw = o.w / 2, hh = o.h / 2, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], big = Math.max(o.w, o.h);
        for (let i = 0; i < 4; i++) {
          const c0 = C[i], c1 = C[(i + 1) % 4];
          fill(400, k => { const s = R(), t = Math.pow(R(), .8), x = mix(c0[0], c1[0], s), y = mix(c0[1], c1[1], s); emit(mix(x * b, x * hw, t), mix(y * b, y * hh, t), -dp * t, k); });
          line([c0[0] * b, c0[1] * b, 0], [c0[0] * hw, c0[1] * hh, -dp], 90);
          line([c0[0] * hw, c0[1] * hh, -dp], [c1[0] * hw, c1[1] * hh, -dp], Math.round(150 * big));
          line([c0[0] * hw, c0[1] * hh, -dp - .05], [c1[0] * hw, c1[1] * hh, -dp - .05], Math.round(110 * big));
        }
        sample = () => [(R() - .5) * o.w * .9, (R() - .5) * o.h * .9];
        const st = .024 / sq;
        set({ kind: 4, heat: 1 });
        for (let x = -hw + st / 2; x < hw; x += st) for (let y = -hh + st / 2; y < hh; y += st) emit(x + (R() - .5) * st * .3, y + (R() - .5) * st * .3, -dp, 4);
      }
      // rays thrown at the subject
      set({ kind: 2, heat: .7 });
      const rays = N(86), per = Math.max(10, Math.round(46 * sq));
      for (let i = 0; i < rays; i++) {
        const [x0, y0] = sample(), x1 = x0 * .3 + (R() - .5) * .3, y1 = y0 * .3 + (R() - .5) * .3;
        for (let j = 0; j < per; j++) { const t = (j + R()) / per; emit(mix(x0, x1, t), mix(y0, y1, t), -dp - t * reach, 2, t); }
      }
      anchors.lights[idx] = wp(0, 0, -dp);
      tags.push({ label, pos: wp(0, (shape === 'octa' ? o.r : o.h / 2) + .22, -dp * .5), go: 'services' });
    });
  }
  light(0, -2.5, -.7, 2.25, SUBJ, 'rect', { w: 1.25, h: .95, d: .5 }, 'L1 · Key');
  light(1, 2.6, -.3, 1.8, SUBJ, 'octa', { r: .62, d: .45 }, 'L2 · Fill');
  light(2, 1.9, -3.7, 2.75, [0, 1.25, -2.4], 'rect', { w: .42, h: 1.3, d: .4 }, 'L3 · Back');

  /* ----- grip: a C-stand with a flag, apple boxes, a distro box, cables ----- */
  set({ obj: 11, part: 0, kind: 0, heat: .1, detail: 0 });
  at([-1.35, 0, .55], [0, .4, 0], () => {
    [[.5, 0, .03], [-.3, .42, .09], [-.28, -.4, .15]].forEach(l => { line([0, l[2] + .02, 0], [l[0], l[2], l[1]], 70); line([l[0], l[2], l[1]], [l[0] * 1.02, 0, l[1] * 1.02], 12); });
    tube([0, .05, 0], [0, 2, 0], .014, 330); ring([0, 1.1, 0], [0, 1, 0], .022, 50);
    disc([0, 1.96, .03], [0, 0, 1], .04, 60);
    line([-.2, 1.9, .03], [.85, 2.08, .03], 150);
    quad([.3, 1.32, .03], [.6, .1, 0], [0, .75, 0], 620, .45);
  });
  at([2.05, 0, 3.75], [0, .3, 0], () => { box([0, .1, 0], [.5, .2, .3], 420); box([.03, .25, 0], [.5, .1, .3], 300); });
  box([-3.9, .09, 1.9], [.3, .18, .22], 320);
  set({ obj: 0, heat: .3 });
  cable([[-2.5, -.7], [-3.2, .1], [-3.75, 1.1], [-3.9, 1.8]], 520);
  cable([[2.6, -.3], [3.02, .55], [3.05, 1.6], [1.6, 2.35], [-.5, 3.0], [-2.5, 3.05], [-3.75, 2.2], [-3.9, 2.0]], 1150);
  cable([[0, 1.78], [-.5, 2.5], [-1.9, 2.85], [-2.7, 2.6]], 480);
  cable([[1.9, -3.7], [3.2, -2.9], [3.65, -1.3], [3.1, -.1], [2.6, -.3]], 640);

  /* ----- video village: the monitor cart ----- */
  const CART = [-3.1, 0, 2.5], CART_YAW = .17;
  const screen = { w: .68, h: .3825, yaw: CART_YAW };
  set({ obj: 7, part: 0, kind: 0, heat: .3, detail: .55 });
  at(CART, [0, CART_YAW, 0], () => {
    [[-.42, -.22], [.42, -.22], [-.42, .22], [.42, .22]].forEach(([x, z]) => { ring([x, .07, z], [1, 0, 0], .07, 110, .012); disc([x, .07, z], [1, 0, 0], .025, 26); line([x, .14, z], [x, .19, z], 14); });
    box([0, .2, 0], [.95, .03, .55], 850); box([0, .93, 0], [.95, .03, .55], 850);
    [[-.455, -.255], [.455, -.255], [-.455, .255], [.455, .255]].forEach(([x, z]) => tube([x, .14, z], [x, .96, z], .014, 190));
    line([-.455, .56, -.255], [.455, .56, -.255], 90); line([-.455, .56, .255], [.455, .56, .255], 90);
    line([-.475, .96, -.2], [-.6, 1.07, -.2], 40); line([-.475, .96, .2], [-.6, 1.07, .2], 40); tube([-.6, 1.07, -.2], [-.6, 1.07, .2], .012, 110);
    box([.14, .33, 0], [.52, .22, .36], 760); line([-.1, .36, .181], [.38, .36, .181], 70);
    ring([-.3, .235, 0], [0, 1, 0], .13, 300, .03);
    box([0, .955, -.08], [.3, .015, .2], 200); tube([0, .95, -.08], [0, 1.1, -.08], .02, 150);
    set({ heat: .6 });
    box([0, 1.33, -.04], [.76, .46, .07], 2100, .5);                     // monitor
    const sw = screen.w / 2, sh = screen.h / 2;
    line([-sw, 1.33 - sh, 0], [sw, 1.33 - sh, 0], 150); line([-sw, 1.33 + sh, 0], [sw, 1.33 + sh, 0], 150);
    line([-sw, 1.33 - sh, 0], [-sw, 1.33 + sh, 0], 90); line([sw, 1.33 - sh, 0], [sw, 1.33 + sh, 0], 90);
    quad([-.38, 1.56, -.005], [.76, 0, 0], [0, .02, .17], 460, .5);      // hood
    [-.38, .38].forEach(x => fill(260, k => { const a = R(), bb = R() * a; emit(x, 1.1 + .46 * a, -.005 + .17 * bb, k); }));
    set({ heat: .3 });
    line([-.2, 1.56, -.07], [-.25, 1.78, -.1], 46); line([.2, 1.56, -.07], [.25, 1.78, -.1], 46);
    box([0, 1.5, -.1], [.16, .09, .04], 160);
    at([.36, 1.06, .14], [-.2, -.3, 0], () => { box([0, 0, 0], [.2, .13, .03], 380); });
    line([.36, .945, .14], [.36, 1.0, .14], 20);
    box([-.27, .952, .08], [.3, .015, .21], 260); quad([-.42, .96, -.025], [.3, 0, 0], [0, .19, -.06], 400, .5);
    screen.c = wp(0, 1.33, .002);
    anchors.monitor = wp(0, 1.33, .002);
    anchors.monitorCorner = wp(.38, 1.56, 0);
    tags.push({ label: 'Mon · Video village', pos: wp(0, 1.9, 0), go: 'numbers' });
  });

  /* ----- the slate, on a flight case ----- */
  let hinge, hingeAxis;
  set({ obj: 8, part: 0, kind: 0, heat: .14, detail: .7 });
  at([1.5, 0, 1.2], [0, .5, 0], () => {
    box([0, .27, 0], [.78, .54, .5], 1700, .5);
    line([-.39, .4, .25], [.39, .4, .25], 90); line([-.39, .4, -.25], [.39, .4, -.25], 60); line([.39, .4, -.25], [.39, .4, .25], 60); line([-.39, .4, -.25], [-.39, .4, .25], 60);
    box([-.2, .4, .256], [.07, .07, .012], 80); box([.2, .4, .256], [.07, .07, .012], 80);
    box([-.04, .64, -.02], [.5, .2, .3], 760);
    at([0, .742, .04], [-.15, 0, 0], () => {
      const Wd = .38, Hd = .29, z = .008;
      box([0, Hd / 2, 0], [Wd, Hd, .012], 1300, .5);
      [.2, .11].forEach(y => line([-Wd / 2, y, z], [Wd / 2, y, z], 130));
      [-.063, .063].forEach(x => line([x, .11, z], [x, .2, z], 46));
      line([0, 0, z], [0, .11, z], 50);
      text('OUT OF SYLLABUS', [0, .245, z], .03, 1500, Wd - .05);
      text('ROLL', [-.126, .184, z], .011, 130); text('SCENE', [0, .184, z], .011, 150); text('TAKE', [.126, .184, z], .011, 130);
      text('A001', [-.126, .146, z], .034, 520, .1); text('01', [0, .146, z], .04, 420);
      text('DIRECTOR', [-.095, .093, z], .011, 220); text('ABHISHEK', [-.095, .048, z], .03, 760, .16);
      text('LOCATION', [.095, .093, z], .011, 220); text('BENGALURU', [.095, .048, z], .03, 800, .16);
      set({ kind: 5, detail: 0 });
      for (let k = 0; k < 6; k++) { set({ part: 10 + k }); text(String(k + 1), [.126, .146, z], .046, 300); }
      set({ kind: 0, part: 0, detail: .7 });
      const stick = (y0, part) => {
        set({ part });
        const stripe = k => { let x, y; do { x = (R() - .5) * Wd; y = R() * .04; } while ((Math.floor((x + y * .9 + 2) / .048) & 1) && R() > .1); emit(x, y0 + y, z + .006, k); };
        fill(1100, stripe);
        box([0, y0 + .02, 0], [Wd, .04, .022], 420, .7);
      };
      stick(Hd, 0);
      stick(Hd + .04, 1);
      set({ part: 0 });
      disc([-Wd / 2 + .02, Hd + .04, z + .008], [0, 0, 1], .016, 60);
      hinge = wp(-Wd / 2 + .02, Hd + .04, 0);
      hingeAxis = wd(0, 0, 1);
      anchors.slate = wp(-Wd / 2, Hd + .02, 0);
      tags.push({ label: 'Slate', pos: wp(0, Hd + .74, 0), go: 'process' });
    });
  });

  /* ----- two director's chairs, names on the back ----- */
  function chair(obj, pos, yaw, name, label, guest) {
    set({ obj, part: 0, kind: 0, heat: .42, detail: .5 });
    at(pos, [0, yaw, 0], () => {
      const Wc = .62, Dc = .48, hx = Wc / 2, zf = -Dc / 2, zb = Dc / 2, seat = .5, arm = .72, top = 1.0;
      [zf, zb].forEach(z => { tube([-hx, .02, z], [hx, seat, z], .013, 220); tube([hx, .02, z], [-hx, seat, z], .013, 220); });
      [-hx, hx].forEach(x => {
        tube([x, .02, zf - .03], [x, .02, zb + .03], .014, 150);
        tube([x, seat, zf - .02], [x, seat, zb + .02], .015, 170);
        tube([x, seat, zf], [x, arm, zf], .013, 100);
        tube([x, seat, zb], [x, top, zb], .014, 230);
        ring([x, top, zb], [0, 1, 0], .02, 40);
        box([x, arm + .012, 0], [.056, .024, Dc + .1], 380);
      });
      fill(1250, k => { const a = R(), b = R(); emit(-hx + Wc * a, seat - .004 - .035 * Math.sin(Math.PI * a), zf + Dc * b, k); });
      line([-hx, seat, zf], [hx, seat, zf], 90); line([-hx, seat, zb], [hx, seat, zb], 90);
      quad([-hx, .76, zb], [Wc, 0, 0], [0, .22, 0], 760, .55);
      set({ heat: .55, detail: .9 });
      text(name, [0, .87, zb + .006], .07, 1700, Wc - .1);
      if (guest) anchors.guest = wp(hx, top, zb);              // the clients' chair is not one of the two the founders' steps count
      else anchors.chairs.push(wp(hx, top, zb));
      tags.push({ label, pos: wp(0, top + .2, zb), go: 'people' });
    });
  }
  // beside the camera and the slate: far enough in from the edge of the set that the overview shows them clear of the rail
  const CH1 = [2.5, 0, 1.5], CH2 = [3.6, 0, 1.3];
  chair(9, CH1, .18, 'NAVEEN', 'Chair 01');
  chair(10, CH2, -.14, 'ABHISHEK', 'Chair 02');
  chair(12, [4.4, 0, 5.5], -.12, 'CLIENTS', 'Chair 03 · Clients', true);
  anchors.chairs.push(new THREE.Vector3(CH1[0], .52, CH1[2]), new THREE.Vector3(CH2[0], .52, CH2[2]));

  /* ----- dimension lines ----- */
  const dim = (a, b) => {
    const va = new THREE.Vector3(a[0], .02, a[1]), vb = new THREE.Vector3(b[0], .02, b[1]);
    dims.push({ a: va, b: vb });
    tags.push({ label: va.distanceTo(vb).toFixed(2) + ' m', pos: va.clone().lerp(vb, .5), dim: true });
  };
  dim([CAM[0], lens.z], [0, -2.1]);
  dim([-2.5, -.7], [-.25, -2.25]);
  dim([2.6, -.3], [.25, -2.2]);
  dim([-4.7, 6.3], [4.7, 6.3]);
  dim([-5.6, -4.7], [-5.6, 4.6]);

  // shuffled, so drawing fewer points thins every object evenly instead of dropping the last ones built
  const n = P.length / 3, order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0, o = order[i]; order[i] = order[j]; order[j] = o; }
  const P2 = new Float32Array(n * 3), D2 = new Float32Array(n * 4), E2 = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = order[i];
    P2[i * 3] = P[o * 3]; P2[i * 3 + 1] = P[o * 3 + 1]; P2[i * 3 + 2] = P[o * 3 + 2];
    D2[i * 4] = D[o * 4]; D2[i * 4 + 1] = D[o * 4 + 1]; D2[i * 4 + 2] = D[o * 4 + 2]; D2[i * 4 + 3] = D[o * 4 + 3];
    E2[i * 2] = E[o * 2]; E2[i * 2 + 1] = E[o * 2 + 1];
  }
  const wall = [];
  for (let i = 0; i <= 20; i++) { const x = -4.7 + 9.4 * i / 20; wall.push([x, wallZ(x)]); }

  return {
    P: P2, D: D2, E: E2,
    anchors, tags, dims, hinge, hingeAxis, screen, frame, wall,
    station: new THREE.Vector3(STATION[0], STATION[1], STATION[2]),
  };
}
