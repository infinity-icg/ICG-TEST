import { supabase, currentUser } from '../supabase.js';
import { $, h, toast, money } from '../ui.js';
import { SITE_URL } from '../config.js';

const C_TYPE = { founder: 'Commission fondateur', direct_sponsor: 'Commission parrain direct' };
const C_STATUS = { pending: 'En attente', approved: 'Approuvée', paid: 'Versée', cancelled: 'Annulée' };

export async function communautePage(app) {
  const user = await currentUser();
  const { data: news } = await supabase.from('announcements')
    .select('id,title,body,kind,published_at').eq('is_published', true)
    .order('published_at', { ascending: false }).limit(10);

  app.innerHTML = `
  <h2 class="section-title">Actualités et annonces</h2>
  ${(news || []).length ? news.map((n) => `<div class="card"><h3>${h(n.title)}</h3><p>${h(n.body).replace(/\n/g, '<br>')}</p></div>`).join('')
    : '<div class="card meta">Aucune annonce pour le moment.</div>'}
  <div id="network"></div>`;

  const box = $('#network');
  if (!user) {
    box.innerHTML = '<div class="card"><h3>Programme de parrainage</h3><p>Connectez-vous pour obtenir votre code et inviter des partenaires.</p><a class="btn btn-primary" href="#/connexion" style="margin-top:8px">Se connecter</a></div>';
    return;
  }
  const [{ data: me }, { data: team }, { data: comms }, { data: setting }, dash] = await Promise.all([
    supabase.from('profiles').select('referral_code').eq('id', user.id).single(),
    supabase.rpc('my_team'),
    supabase.from('commissions').select('id,commission_type,amount,currency,status,created_at').eq('beneficiary_id', user.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('platform_settings').select('value').eq('key', 'commissions_enabled').maybeSingle(),
    supabase.rpc('founder_dashboard')
  ]);
  const enabled = setting?.value === true;
  const link = `${SITE_URL}?ref=${me.referral_code}#/connexion`;
  const d = dash.error ? null : dash.data;

  box.innerHTML = `
  ${d ? `<h2 class="section-title">Tableau de bord du fondateur</h2>
  <div class="stats">
    <div><b>${d.total_members}</b><span class="meta">Membres du réseau</span></div>
    <div><b>${d.direct_members}</b><span class="meta">Invités directs</span></div>
    <div><b>${d.max_depth}</b><span class="meta">Profondeur</span></div>
  </div>
  <div class="card"><b>Commissions</b>${(d.commissions || []).length
    ? `<table>${d.commissions.map((c) => `<tr><td>${h(C_STATUS[c.status] || c.status)}</td><td>${money(c.total, c.currency)}</td></tr>`).join('')}</table>`
    : '<p class="meta">Aucune commission enregistrée.</p>'}</div>` : ''}

  <h2 class="section-title">Mes invitations</h2>
  <div class="card">
    <p>Votre code de parrainage : <b>${h(me.referral_code)}</b></p>
    <p class="meta" style="word-break:break-all">${h(link)}</p>
    <button class="btn btn-gold" id="copy">Copier mon lien d'invitation</button>
  </div>

  <h2 class="section-title">Mon équipe (${(team || []).length})</h2>
  <div class="card">${(team || []).length ? `<table><tr><th>Membre</th><th>Niveau</th><th>Depuis</th></tr>
    ${team.map((m) => `<tr><td>${h(m.display_name)}<br><span class="meta">${h(m.icg_id)}</span></td><td>${m.depth}</td>
    <td>${new Date(m.joined_at).toLocaleDateString('fr-FR')}</td></tr>`).join('')}</table>`
    : '<p class="meta">Personne n\'a encore rejoint votre réseau avec votre code.</p>'}</div>

  <h2 class="section-title">Historique des commissions</h2>
  <div class="card">
    ${enabled ? '' : '<p class="meta">Le programme de commissions n\'est pas encore actif.</p>'}
    ${(comms || []).length ? `<table><tr><th>Date</th><th>Type</th><th>Montant</th><th>Statut</th></tr>
      ${comms.map((c) => `<tr><td>${new Date(c.created_at).toLocaleDateString('fr-FR')}</td><td>${h(C_TYPE[c.commission_type] || c.commission_type)}</td>
      <td>${money(c.amount, c.currency)}</td><td>${h(C_STATUS[c.status] || c.status)}</td></tr>`).join('')}</table>`
      : (enabled ? '<p class="meta">Aucune commission pour le moment.</p>' : '')}
  </div>
  <div class="notice">Le parrainage ne rémunère jamais le simple recrutement. Toute commission repose sur des revenus réels d'ICG et reste soumise à la politique officielle et à la réglementation applicable.</div>`;

  $('#copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); toast('Lien copié.', 'ok'); }
    catch { toast('Copie impossible : sélectionnez le lien manuellement.', 'error'); }
  });
}
