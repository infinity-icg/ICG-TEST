import { currentUser } from './supabase.js';

const routes = {};
export function route(name, loader, opts = {}) { routes[name] = { loader, auth: !!opts.auth }; }

const TAB_OF = { projet: 'investir', connexion: 'compte', admin: 'compte', support: 'compte', 'nouveau-mot-de-passe': 'compte' };

function setActiveTab(name) {
  const tab = TAB_OF[name] || name;
  document.querySelectorAll('#tabbar a').forEach((a) =>
    a.classList.toggle('active', a.dataset.route === tab));
}

async function render() {
  let hash = location.hash.replace(/^#\/?/, '');
  if (!hash || hash.includes('access_token=') || hash.startsWith('error')) hash = 'accueil';
  const [name, ...params] = hash.split('/');
  const app = document.getElementById('app');
  const r = routes[name];
  if (!r) { app.innerHTML = '<div class="card">Page introuvable.</div>'; return; }
  if (r.auth && !(await currentUser())) { location.hash = '#/connexion'; return; }
  app.innerHTML = '<div class="card">Chargement…</div>';
  try { await r.loader(app, params); }
  catch (e) { console.error(e); app.innerHTML = '<div class="card">Une erreur est survenue. Réessayez.</div>'; }
  setActiveTab(name);
  window.scrollTo(0, 0);
}

export async function start() {
  window.addEventListener('hashchange', render);
  await render();
}
