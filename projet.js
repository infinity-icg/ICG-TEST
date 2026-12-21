import { supabase, currentUser } from '../supabase.js';
import { $, h, toast, money, RISK_NOTICE } from '../ui.js';

const row = (label, value) => value ? `<dt>${h(label)}</dt><dd>${h(value).replace(/\n/g, '<br>')}</dd>` : '';

export async function projetPage(app, params) {
  const id = params[0];
  const user = await currentUser();
  const { data: p } = await supabase.from('projects')
    .select('*,sectors(name_fr),countries(name_fr),companies(name,verification_status)')
    .eq('id', id).maybeSingle();
  if (!p) { app.innerHTML = '<div class="card">Projet introuvable ou non publié.</div>'; return; }

  app.innerHTML = `
  <div class="card">
    <a href="#/investir" class="link">← Retour aux opportunités</a>
    <h2 style="margin-top:8px">${h(p.name)}</h2>
    <p class="meta">${h(p.sectors?.name_fr || '')} · ${h(p.countries?.name_fr || '')}
      · ${p.origin === 'icg' ? 'Opportunité ICG' : 'Opportunité partenaire'}</p>
    <p>
      ${p.verified_at ? '<span class="badge">Vérifié par ICG</span>' : '<span class="badge badge-risk">Non vérifié</span>'}
      ${p.is_demo ? '<span class="badge badge-demo">Projet de démonstration</span>' : ''}
    </p>
    <dl class="detail">
      ${row('Promoteur', p.companies?.name)}
      ${row('Résumé', p.summary)}
      ${row('Description', p.description)}
      ${row('Objectif économique', p.economic_objective)}
      ${row('Montant recherché', p.amount_sought ? money(p.amount_sought, p.currency) : '')}
      ${row('Utilisation prévue des fonds', p.use_of_funds)}
      ${row('Durée prévisionnelle', p.duration_months ? p.duration_months + ' mois' : '')}
      ${row('Risques', p.risks)}
      ${row('Conditions de participation', p.participation_conditions)}
      ${row('Modalités de sortie ou de remboursement', p.exit_terms)}
    </dl>
  </div>
  ${RISK_NOTICE}
  <div id="interest"></div>`;

  const box = $('#interest');
  if (!user) {
    box.innerHTML = '<div class="card"><p>Connectez-vous pour manifester votre intérêt.</p><a class="btn btn-primary" href="#/connexion">Se connecter</a></div>';
    return;
  }
  const { data: existing } = await supabase.from('investment_interests')
    .select('id,status').eq('project_id', id).eq('investor_id', user.id).maybeSingle();
  if (existing) {
    box.innerHTML = `<div class="card"><p>Vous avez déjà manifesté votre intérêt pour ce projet (statut : ${h(existing.status)}).</p></div>`;
    return;
  }
  box.innerHTML = `<form id="f-int" class="card">
    <h3>Manifester mon intérêt</h3>
    <p class="meta">Sans engagement financier. ICG vous recontactera pour les étapes suivantes.</p>
    <div class="row">
      <div><label>Montant indicatif</label><input name="amount" type="number" min="1" step="any"></div>
      <div><label>Devise</label><select name="currency"><option>USD</option><option>EUR</option><option>CDF</option></select></div>
    </div>
    <label>Message (facultatif)</label><textarea name="message" maxlength="1000"></textarea>
    <button class="btn btn-primary btn-block" type="submit">Envoyer ma manifestation d'intérêt</button></form>`;
  $('#f-int').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const { error } = await supabase.from('investment_interests').insert({
      project_id: id, investor_id: user.id,
      indicative_amount: f.amount.value ? Number(f.amount.value) : null,
      currency: f.currency.value, message: f.message.value.trim() || null
    });
    if (error) return toast("Envoi impossible : " + error.message, 'error');
    toast("Votre manifestation d'intérêt a été envoyée.", 'ok');
    projetPage(app, params);
  });
}
