const S = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso = d => d.toLocaleDateString('sv');
const parse = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
const fmt = (s, o) => parse(s).toLocaleDateString('fr-FR', o);
const today = () => iso(new Date());

let user = null, me = '', rows = [], tab = 'today', day = today(), week = monday(today()), per = 30, showAll = false;

const authors = () => [...new Set(rows.map(r => r.author).concat(me))].filter(Boolean).sort();
const cls = a => 'u' + (authors().indexOf(a) % 2);
const on = d => rows.filter(r => r.day === d);
const count = (l, a) => l.filter(r => r.author === a).length;

function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1700);
}

async function load() {
  const { data, error } = await S.from('tasks').select('*').gte('day', addDays(today(), -400)).order('created_at');
  if (error) return toast(error.message);
  rows = data; render();
}

async function add(label, d) {
  label = (label || '').trim(); if (!label) return;
  const { error } = await S.from('tasks').insert({ author: me, day: d, label });
  if (error) return toast(error.message);
  navigator.vibrate?.(12); toast('✓ ' + label); load();
}

function head(title, sub) {
  return `<header><div><h1>${title}</h1><small>${sub}</small></div><button class="ghost" id="out" aria-label="Se déconnecter">⎋</button></header>`;
}
function score(l) {
  const A = authors();
  return `<div class="score">${A.map(a => `<div class="${cls(a)}"><big>${count(l, a)}</big><small>${esc(a)}</small></div>`).join('')}</div>
  <div class="split">${A.map(a => `<span class="${cls(a)}" style="flex:${count(l, a)}"></span>`).join('')}</div>`;
}
function tasks(list) {
  const m = new Map();
  for (const r of list) {
    const k = r.label.trim().toLowerCase();
    let t = m.get(k); if (!t) m.set(k, t = { key: k, label: r.label, total: 0, by: {} });
    t.label = r.label; t.total++; t.by[r.author] = (t.by[r.author] || 0) + 1;
  }
  return [...m.values()].sort((x, y) => y.total - x.total || x.label.localeCompare(y.label));
}
function form(d) {
  const n = on(d), T = tasks(rows), LIM = 9;
  const tile = (t, i) => { const c = n.filter(r => r.label.trim().toLowerCase() === t.key).length; return `<button class="tile${i >= LIM ? ' more' : ''}" data-l="${esc(t.label)}" data-d="${d}" data-q="${esc(t.key)}"><span>${esc(t.label)}</span>${c ? `<em>${c}</em>` : ''}</button>`; };
  const tiles = T.length ? `<h2>Touchez pour ajouter</h2><div class="tiles${showAll ? ' all' : ''}" id="tiles">${T.map(tile).join('')}</div>${T.length > LIM ? `<button class="more-btn" data-more>${showAll ? 'Réduire' : 'Tout voir (' + T.length + ')'}</button>` : ''}` : '';
  return tiles + `<h2>Nouvelle tâche</h2><form class="add" data-d="${d}"><input placeholder="Chercher ou ajouter une tâche…" maxlength="60" enterkeyhint="done" autocomplete="off"><button aria-label="Ajouter">+</button></form>`;
}
function list(l) {
  if (!l.length) return '<p class="empty">Rien pour l’instant</p>';
  return '<ul class="list">' + l.map(r => `<li class="${cls(r.author)}"><i></i><b>${esc(r.label)}</b><small>${esc(r.author)}</small>${r.user_id === user.id ? `<button class="x" data-del="${r.id}" aria-label="Supprimer">✕</button>` : ''}</li>`).join('') + '</ul>';
}

function render(force) {
  const v = $('#view');
  if (!user) {
    $('#tabs').hidden = true;
    v.innerHTML = `<form class="login" id="login"><h1>Ménage à deux</h1><input type="email" name="e" placeholder="Email" autocomplete="username" required><input type="password" name="p" placeholder="Mot de passe" autocomplete="current-password" required><button>Se connecter</button></form>`;
    return;
  }
  if (!force && document.activeElement?.tagName === 'INPUT') return;
  $('#tabs').hidden = false;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'today') {
    const l = on(today());
    v.innerHTML = head('Aujourd’hui', fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })) + score(l) + form(today()) + '<h2>Fait aujourd’hui</h2>' + list(l);
  } else if (tab === 'day') {
    const l = on(day);
    v.innerHTML = `<div class="nav"><button data-dy="-1" aria-label="Jour précédent">‹</button><b>${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</b><button data-dy="1" aria-label="Jour suivant">›</button></div>` + score(l) + form(day) + '<h2>Tâches du jour</h2>' + list(l);
  } else if (tab === 'week') {
    const days = [...Array(7)].map((_, i) => addDays(week, i)), wl = rows.filter(r => r.day >= week && r.day <= days[6]);
    const max = Math.max(1, ...days.map(d => on(d).length));
    v.innerHTML = `<div class="nav"><button data-wk="-7" aria-label="Semaine précédente">‹</button><b>Semaine du ${fmt(week, { day: 'numeric', month: 'long' })}</b><button data-wk="7" aria-label="Semaine suivante">›</button></div>` + score(wl) +
      days.map(d => { const l = on(d); return `<button class="wd ${d === today() ? 'now' : ''}" data-goto="${d}"><em>${fmt(d, { weekday: 'short' })}</em><div class="bar">${authors().map(a => `<span class="${cls(a)}" style="width:${count(l, a) / max * 100}%"></span>`).join('')}</div><strong>${l.length}</strong></button>`; }).join('');
  } else {
    const since = per ? addDays(today(), -per + 1) : '0000-00-00', l = rows.filter(r => r.day >= since), A = authors();
    v.innerHTML = head('Par tâche', 'Qui fait quoi, et combien de fois') +
      `<div class="seg">${[[7, '7 jours'], [30, '30 jours'], [0, 'Tout']].map(([n, t]) => `<button data-per="${n}" class="${per === n ? 'on' : ''}">${t}</button>`).join('')}</div>` +
      (l.length ? tasks(l).map(t => `<div class="st"><h3>${esc(t.label)}<span>${t.total}×</span></h3><div class="split">${A.map(a => `<span class="${cls(a)}" style="flex:${t.by[a] || 0}"></span>`).join('')}</div><p>${A.map(a => `<span class="${cls(a)}"><b>${t.by[a] || 0}</b> ${esc(a)}</span>`).join('')}</p></div>`).join('') : '<p class="empty">Rien sur cette période</p>');
  }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-l],[data-more],[data-per],[data-del],[data-dy],[data-wk],[data-goto],#out'); if (!t) return;
  const d = t.dataset;
  if (d.l !== undefined) { document.activeElement?.blur(); return add(d.l, d.d); }
  if (d.per !== undefined) per = +d.per;
  else if (d.more !== undefined) showAll = !showAll;
  else if (d.tab) { tab = d.tab; if (tab === 'day') day = today(); if (tab === 'week') week = monday(today()); window.scrollTo(0, 0); }
  else if (d.del) { await S.from('tasks').delete().eq('id', d.del); return load(); }
  else if (d.dy) day = addDays(day, +d.dy);
  else if (d.wk) week = addDays(week, +d.wk);
  else if (d.goto) { day = d.goto; tab = 'day'; }
  else if (t.id === 'out') { await S.auth.signOut(); user = null; }
  render(true);
});

document.addEventListener('input', e => {
  if (!e.target.closest('form.add')) return;
  const q = e.target.value.trim().toLowerCase(), box = $('#tiles'); if (!box) return;
  box.classList.toggle('all', !!q || showAll);
  box.querySelectorAll('.tile').forEach(b => b.hidden = !!q && !b.dataset.q.includes(q));
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'login') {
    const f = e.target, { error } = await S.auth.signInWithPassword({ email: f.e.value, password: f.p.value });
    return error ? toast(error.status === 400 ? 'Email ou mot de passe incorrect' : error.message) : init();
  }
  const i = e.target.querySelector('input'), v = i.value; i.value = ''; i.blur();
  await add(v, e.target.dataset.d);
});

async function init() {
  const { data: { session } } = await S.auth.getSession();
  if (!session) return render();
  user = session.user;
  const n = user.user_metadata?.name || user.email.split('@')[0];
  me = n.charAt(0).toUpperCase() + n.slice(1);
  await load();
  // Raccourci iPhone : ?add=Vaisselle ajoute directement la tâche pour aujourd’hui
  const a = new URLSearchParams(location.search).get('add');
  if (a) { await add(a, today()); history.replaceState(null, '', location.pathname); }
  S.channel('tasks').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, load).subscribe();
}
init();
