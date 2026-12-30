// The page works without this file: every download is a plain link.
// This adds the notch, the tabs of Mergrove and JunkDroid, the film's play button, and
// swaps the download links for the newest releases on GitHub.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const NAMES = { mactoys: 'macToys', mergrove: 'Mergrove', junkdroid: 'JunkDroid', glasslink: 'GlassLink', localtex: 'localTEX' };

/* ---------- The notch ---------- */

const notch = $('.notch');
const face = $('.notch-face');
const panels = { list: $('#notch-list'), steps: $('#notch-steps') };
let view = 'closed';
let byHover = false;
let timer;

function show(next) {
  view = next;
  notch.dataset.view = next;
  face.setAttribute('aria-expanded', String(next === 'list'));
  for (const [name, el] of Object.entries(panels)) el.inert = name !== next;
  face.inert = next !== 'closed';
  measure();
}

function measure() {
  const target = view === 'closed' ? $(notch.dataset.app ? '.face-one' : '.face-all') : panels[view];
  notch.style.setProperty('--w', `${target.offsetWidth}px`);
  notch.style.setProperty('--h', `${view === 'closed' ? 32 : target.offsetHeight}px`);
}

function close({ refocus = false } = {}) {
  if (view === 'closed') return;
  byHover = false;
  show('closed');
  if (refocus) face.focus();
}

face.addEventListener('click', () => {
  byHover = false;
  show('list');
  $('a', panels.list).focus({ preventScroll: true });
});

notch.addEventListener('pointerenter', (e) => {
  if (e.pointerType !== 'mouse') return;
  clearTimeout(timer);
  if (view === 'closed') timer = setTimeout(() => { byHover = true; show('list'); }, 90);
});
notch.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse') return;
  clearTimeout(timer);
  if (view === 'list' && byHover) timer = setTimeout(close, 260);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close({ refocus: notch.contains(document.activeElement) });
});
document.addEventListener('pointerdown', (e) => {
  if (!notch.contains(e.target) && !e.target.closest('[data-get]')) close();
});
notch.addEventListener('focusout', (e) => {
  if (view === 'list' && !byHover && e.relatedTarget && !notch.contains(e.relatedTarget)) close();
});
$('.steps-close').addEventListener('click', () => close({ refocus: true }));
$$('.notch-app').forEach((a) => a.addEventListener('click', () => close()));

// After a download starts, the notch says what to do with the file.
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-get]');
  if (!link) return;
  const app = link.dataset.get;
  $('.steps-title').textContent = `${NAMES[app]} is downloading`;
  $('.steps-file').textContent = decodeURIComponent(link.href.split('/').pop());
  $('.steps-name').textContent = NAMES[app];
  $('.steps-extra').textContent = {
    glasslink: 'Then install the Android app on your phone and pair the two.',
    localtex: 'localTEX also needs LaTeX, from MacTeX or TinyTeX.',
  }[app] || '';
  clearTimeout(timer);
  byHover = false;
  show('steps');
});

// While closed, the notch shows the app you're looking at.
const seen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) target.inView = isIntersecting;
  const app = $$('.app').find((s) => s.inView)?.dataset.app;
  if (app === notch.dataset.app) return;
  if (app) {
    notch.dataset.app = app;
    $('.face-one img').src = `img/${app}-icon.webp`;
    $('.face-name').textContent = NAMES[app];
  } else {
    delete notch.dataset.app;
  }
  $$('li', panels.list).forEach((li) => li.classList.toggle('here', li.dataset.app === app));
  measure();
}, { rootMargin: '-45% 0px -54% 0px' });
$$('.app').forEach((s) => seen.observe(s));

show('closed');
addEventListener('resize', measure);
document.fonts.ready.then(measure);

/* ---------- Mergrove's and JunkDroid's screens ---------- */

$$('[role=tablist]').forEach((list) => {
  const tabs = $$('[role=tab]', list);
  const keys = list.getAttribute('aria-orientation') === 'vertical'
    ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: 1, ArrowLeft: -1 };
  function pick(tab) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => pick(tab));
    tab.addEventListener('keydown', (e) => {
      const step = keys[e.key];
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length];
      pick(next);
      next.focus();
    });
  });
  pick(tabs[0]);
});

/* ---------- The film ---------- */

const film = $('.film video');
const toggle = $('.film-toggle');
let wanted = !calm.matches;
film.addEventListener('play', () => { toggle.textContent = 'Pause'; });
film.addEventListener('pause', () => { if (!wanted) toggle.textContent = 'Play'; });
toggle.addEventListener('click', () => {
  wanted = film.paused;
  if (wanted) film.play(); else film.pause();
});
new IntersectionObserver(([e]) => {
  if (e.isIntersecting && wanted) film.play().catch(() => { wanted = false; });
  else film.pause();
}, { threshold: 0.35 }).observe(film);

/* ---------- Newest releases ---------- */

// These three have a small file that says which version is the newest. The apps read it for their
// own updates. Unlike GitHub's list of releases, it isn't limited to 60 lookups an hour per network.
const TOYS = 'atikulmunna/things-nobody-asked-for';
const versions = new Intl.Collator('en', { numeric: true });

for (const app of ['mactoys', 'mergrove', 'junkdroid']) {
  fetch(`https://raw.githubusercontent.com/${TOYS}/main/updates/${app}.json`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then(({ version, tag, dmg }) => {
      if (tag !== `${app}-v${version}` || !/^\d[\w.-]*$/.test(version) || !/^[\w.-]+\.dmg$/.test(dmg)) return;
      const links = $$(`[data-get="${app}"]`);
      const saved = links[0].href.match(/-v(\d[^/]*)\/[^/]+$/)[1];
      if (versions.compare(version, saved) <= 0) return; // The page is up to date, size included.
      links.forEach((a) => { a.href = `https://github.com/${TOYS}/releases/download/${tag}/${dmg}`; });
      $(`[data-version="${app}"]`).textContent = `Version ${version}`;
    })
    .catch(() => { /* The links in the page still work. */ });
}

const FILES = [
  { key: 'glasslink', repo: 'atikulmunna/GlassLink', tag: 'v', ext: '.dmg' },
  { key: 'glasslink-apk', repo: 'atikulmunna/GlassLink', tag: 'v', ext: '.apk' },
  { key: 'localtex', repo: 'atikulmunna/localTEX', tag: 'v', ext: '.dmg' },
  { key: 'localtex-exe', repo: 'atikulmunna/localTEX', tag: 'v', ext: '.exe' },
];

async function releases(repo) {
  const key = `releases:${repo}`;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && Date.now() - saved.at < 10 * 60e3) return saved.list;
  } catch { /* nothing saved, or storage is off */ }
  const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=50`);
  if (!res.ok) throw new Error(res.status);
  const list = (await res.json())
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => ({ tag: r.tag_name, files: r.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })) }));
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), list })); } catch { /* fine */ }
  return list;
}

for (const repo of new Set(FILES.map((f) => f.repo))) {
  releases(repo).then((list) => {
    for (const f of FILES.filter((x) => x.repo === repo)) {
      for (const r of list) {
        const file = r.tag.startsWith(f.tag) && r.files.find((x) => x.name.endsWith(f.ext));
        if (!file) continue;
        $$(`[data-get="${f.key}"], [data-file="${f.key}"]`).forEach((a) => { a.href = file.url; });
        const label = $(`[data-version="${f.key}"]`);
        if (label) label.textContent = `Version ${r.tag.slice(f.tag.length)}, ${(file.size / 1e6).toFixed(1)} MB`;
        break;
      }
    }
  }).catch(() => { /* The links in the page still work. */ });
}
