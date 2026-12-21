import { supabase, currentUser } from '../supabase.js';
import { h, projectCard, PROJECT_FIELDS, RISK_NOTICE } from '../ui.js';

export async function accueilPage(app) {
  const user = await currentUser();
  const [sec, proj, news, cnt] = await Promise.all([
    supabase.from('sectors').select('slug,name_fr').order('sort_order'),
    supabase.from('projects').select(PROJECT_FIELDS).eq('status', 'published').order('published_at', { ascending: false }).limit(3),
    supabase.from('announcements').select('id,title,body').eq('is_published', true).order('published_at', { ascending: false }).limit(3),
    supabase.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'published')
  ]);
  const sectors = sec.data || [], projects = proj.data || [], items = news.data || [];

  app.innerHTML = `
  <section class="hero">
    <h1>Bienvenue chez Infinity Capital Group</h1>
    <p>Un écosystème international qui connecte investisseurs, entrepreneurs et entreprises autour d'opportunités économiques vérifiées, dans plusieurs secteurs et pays.</p>
    ${user ? '<a class="btn btn-gold" href="#/investir">Découvrir les opportunités</a>'
           : '<a class="btn btn-gold" href="#/connexion">Créer un compte</a><a class="btn btn-primary" style="background:#fff;color:#0B1F3A" href="#/connexion">Se connecter</a>'}
  </section>

  <div class="stats">
    <div><b>${cnt.count ?? 0}</b><span class="meta">Projets publiés</span></div>
    <div><b>${sectors.length}</b><span class="meta">Secteurs</span></div>
  </div>

  <h2 class="section-title">Secteurs d'activité</h2>
  <div class="sector-grid">${sectors.map((s) => `<div class="sector-chip">${h(s.name_fr)}</div>`).join('')}</div>

  <h2 class="section-title">Opportunités mises en avant</h2>
  ${projects.length ? `<div class="grid">${projects.map(projectCard).join('')}</div>`
    : '<div class="card meta">Aucune opportunité publiée pour le moment.</div>'}

  <h2 class="section-title">Actualités</h2>
  ${items.length ? items.map((n) => `<div class="card"><h3>${h(n.title)}</h3><p>${h(n.body.slice(0, 160))}</p></div>`).join('')
    : '<div class="card meta">Aucune actualité pour le moment.</div>'}
  ${RISK_NOTICE}`;
}
