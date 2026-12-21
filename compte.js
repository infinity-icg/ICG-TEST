import { supabase, currentUser } from '../supabase.js';
import { $, h, toast, countryOptions } from '../ui.js';

export async function comptePage(app) {
  const user = await currentUser();
  const [{ data: p }, notifs, { data: myRoles }, { data: vip }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('notifications').select('id,title,body,is_read,created_at').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(20),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
    supabase.from('user_partner_levels').select('level:partner_levels(name)').eq('user_id', user.id).maybeSingle()
  ]);
  const isStaff = (myRoles || []).some((r) => ['super_admin', 'admin', 'finance_manager', 'verification_officer', 'project_manager', 'support'].includes(r.role));
  const countries = await countryOptions(p.country_code || '', false);
  const KYC = { none: 'Non vérifié', pending: 'En cours', verified: 'Vérifié', rejected: 'Refusé' };

  app.innerHTML = `
  ${isStaff ? '<div class="card"><a class="btn btn-gold btn-block" href="#/admin" style="text-align:center">Ouvrir l\'espace administrateur</a></div>' : ''}
  <div class="card">
    <h2>Mon profil</h2>
    <p class="meta">Identifiant ICG : <b>${h(p.icg_id)}</b> · Vérification d'identité : ${h(KYC[p.kyc_status] || p.kyc_status)}</p>
    <p class="meta">E-mail : ${h(user.email)}</p>
    ${vip ? `<p class="meta">Niveau partenaire : <b>${h(vip.level?.name)}</b> (aucun revenu n'est garanti par un niveau)</p>` : ''}
    <form id="f-prof">
      <label>Nom complet</label><input name="full_name" value="${h(p.full_name)}" required>
      <label>Téléphone</label><input name="phone" value="${h(p.phone || '')}" type="tel">
      <div class="row">
        <div><label>Pays</label><select name="country_code">${countries}</select></div>
        <div><label>Langue</label><select name="language">
          ${[['fr', 'Français'], ['en', 'English'], ['pt', 'Português'], ['es', 'Español']]
            .map(([c, n]) => `<option value="${c}" ${p.language === c ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">Enregistrer</button>
    </form>
  </div>

  <div class="card"><a class="btn btn-primary btn-block" href="#/support" style="text-align:center">Contacter le support</a></div>

  <h2 class="section-title">Notifications</h2>
  <div id="notifs"></div>

  <form id="f-pwd" class="card">
    <h3>Sécurité</h3>
    <label>Nouveau mot de passe (8 caractères minimum)</label>
    <input name="password" type="password" minlength="8" required autocomplete="new-password">
    <button class="btn btn-primary btn-block" type="submit">Changer le mot de passe</button>
  </form>`;

  function drawNotifs(list) {
    $('#notifs').innerHTML = list.length ? list.map((n) => `<div class="card">
      <b>${h(n.title)}</b>${n.is_read ? '' : ' <span class="badge">Nouveau</span>'}
      <p>${h(n.body || '')}</p>
      ${n.is_read ? '' : `<button class="btn btn-gold" data-read="${h(n.id)}">Marquer comme lu</button>`}</div>`).join('')
      : '<div class="card meta">Aucune notification.</div>';
    $('#notifs').querySelectorAll('[data-read]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', b.dataset.read);
      if (error) return toast('Action impossible.', 'error');
      const n = list.find((x) => x.id === b.dataset.read); if (n) n.is_read = true;
      drawNotifs(list);
    }));
  }
  drawNotifs(notifs.data || []);

  $('#f-prof').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const { error } = await supabase.from('profiles').update({
      full_name: f.full_name.value.trim(), phone: f.phone.value.trim() || null,
      country_code: f.country_code.value || null, language: f.language.value
    }).eq('id', user.id);
    toast(error ? 'Mise à jour impossible : ' + error.message : 'Profil enregistré.', error ? 'error' : 'ok');
  });

  $('#f-pwd').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: e.target.password.value });
    toast(error ? 'Changement impossible : ' + error.message : 'Mot de passe mis à jour.', error ? 'error' : 'ok');
    if (!error) e.target.reset();
  });
}
