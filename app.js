const S = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso = d => d.toLocaleDateString('sv');
const parse = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
const fmt = (s, o) => parse(s).toLocaleDateString('fr-FR', o);
const today = () => iso(new Date());

const PRESETS = [
  ['🍽️','Vaisselle'],['🧺','Lessive'],['👕','Linge plié'],
  ['🧹','Balai'],['🌀','Aspirateur'],['🧽','Salle de bain'],
  ['🚽','WC'],['🍳','Repas'],['🛒','Courses'],
  ['🗑️','Poubelles'],['🛏️','Lit / chambre'],['🪟','Rangement']
];

let user = null, me = '', rows = [], tab = 'today', day = today(), week = monday(today());

const authors = () => [...new Set(rows.map(r => r.author).concat(me))].filter(Boolean).sort();
const cls = a => 'u' + (authors().indexOf(a) % 2);
const on = d => rows.filter(r => r.day === d);
const count = (l, a) => l.filter(r => r.author === a).length;

function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1600);
}

async function load() {
  const { data, error } = await S.from('tasks').select('*').gte('day', addDays(today(), -180)).order('created_at');
  if (error) return toast(error.message);
  rows = data; render();
}

async function add(emoji, label, d) {
  label = (label || '').trim(); if (!label) return;
  const { error } = await S.from('tasks').insert({ author: me, day: d, emoji, label });
  if (error) return toast(error.message);
  navigator.vibrate?.(12); toast((emoji || '✔️') + ' ' + label + ' ajouté'); load();
}

function head(title, sub) {
  return `<header><div><h1>${title}</h1><small>${sub}</small></div><button class="ghost" id="out" aria-label="Se déconnecter">⎋</button></header>`;
}
function score(l) {
  const A = authors();
  return `<div class="score">${A.map(a => `<div class="${cls(a)}"><big>${count(l, a)}</big><small>${esc(a)}</small></div>`).join('')}</div>
  <div class="split">${A.map(a => `<span class="${cls(a)}" style="flex:${count(l, a)}"></span>`).join('')}</div>`;
}
function panel(d) {
  return `<h2>Je viens de faire…</h2><div class="chips">${PRESETS.map(([e, l]) => `<button class="chip" data-e="${e}" data-l="${esc(l)}" data-d="${d}"><span>${e}</span>${l}</button>`).join('')}</div>
  <form class="custom" data-d="${d}"><input placeholder="Autre tâche…" maxlength="60" enterkeyhint="done"><button aria-label="Ajouter">＋</button></form>`;
}
function list(l) {
  if (!l.length) return '<p class="empty">Rien pour l’instant 🌱</p>';
  return '<ul class="list">' + l.map(r => `<li class="${cls(r.author)}"><i>${r.emoji || '✔️'}</i><b>${esc(r.label)}</b><small>${esc(r.author)}</small>${r.user_id === user.id ? `<button class="x" data-del="${r.id}" aria-label="Supprimer">✕</button>` : ''}</li>`).join('') + '</ul>';
}

function render() {
  const v = $('#view');
  if (!user) {
    $('#tabs').hidden = true;
    v.innerHTML = `<form class="login" id="login"><h1>🏠 Ménage à deux</h1><input type="email" name="e" placeholder="Email" autocomplete="username" required><input type="password" name="p" placeholder="Mot de passe" autocomplete="current-password" required><button>Se connecter</button></form>`;
    return;
  }
  if (document.activeElement?.tagName === 'INPUT' && document.activeElement.value) return;
  $('#tabs').hidden = false;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'today') {
    const l = on(today());
    v.innerHTML = head('Aujourd’hui', fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })) + score(l) + panel(today()) + '<h2>Fait aujourd’hui</h2>' + list(l);
  } else if (tab === 'day') {
    const l = on(day);
    v.innerHTML = `<div class="nav"><button data-dy="-1">‹</button><b>${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</b><button data-dy="1">›</button></div>` + score(l) + list(l) + panel(day);
  } else {
    const days = [...Array(7)].map((_, i) => addDays(week, i)), wl = rows.filter(r => r.day >= week && r.day <= days[6]);
    const max = Math.max(1, ...days.map(d => on(d).length));
    v.innerHTML = `<div class="nav"><button data-wk="-7">‹</button><b>Semaine du ${fmt(week, { day: 'numeric', month: 'long' })}</b><button data-wk="7">›</button></div>` + score(wl) +
      days.map(d => { const l = on(d); return `<button class="wd ${d === today() ? 'now' : ''}" data-goto="${d}"><em>${fmt(d, { weekday: 'short' })}</em><div class="bar">${authors().map(a => `<span class="${cls(a)}" style="width:${count(l, a) / max * 100}%"></span>`).join('')}</div><strong>${l.length}</strong></button>`; }).join('');
  }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-e],[data-del],[data-dy],[data-wk],[data-goto],#out'); if (!t) return;
  const d = t.dataset;
  if (d.tab) { tab = d.tab; if (tab === 'day') day = today(); if (tab === 'week') week = monday(today()); window.scrollTo(0, 0); }
  else if (d.e) return add(d.e, d.l, d.d);
  else if (d.del) { await S.from('tasks').delete().eq('id', d.del); return load(); }
  else if (d.dy) day = addDays(day, +d.dy);
  else if (d.wk) week = addDays(week, +d.wk);
  else if (d.goto) { day = d.goto; tab = 'day'; }
  else if (t.id === 'out') { await S.auth.signOut(); user = null; }
  render();
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'login') {
    const f = e.target, { error } = await S.auth.signInWithPassword({ email: f.e.value, password: f.p.value });
    return error ? toast('Connexion impossible') : init();
  }
  const i = e.target.querySelector('input'), v = i.value; i.value = ''; i.blur();
  await add('✔️', v, e.target.dataset.d);
});

async function init() {
  const { data: { session } } = await S.auth.getSession();
  if (!session) return render();
  user = session.user;
  const n = user.user_metadata?.name || user.email.split('@')[0];
  me = n.charAt(0).toUpperCase() + n.slice(1);
  await load();
  // Raccourci iPhone : ?add=Vaisselle  (ajoute directement la tâche pour aujourd’hui)
  const q = new URLSearchParams(location.search), a = q.get('add');
  if (a) {
    const p = PRESETS.find(x => x[1].toLowerCase() === a.toLowerCase());
    await add(q.get('e') || (p ? p[0] : '✔️'), a, today());
    history.replaceState(null, '', location.pathname);
  }
  S.channel('tasks').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, load).subscribe();
}
init();
