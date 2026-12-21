import { supabase, currentUser } from '../supabase.js';
import { $, h, toast, money, STATUS } from '../ui.js';

const STAFF = ['super_admin', 'admin', 'finance_manager', 'verification_officer', 'project_manager', 'support'];
const REVIEWER = ['super_admin', 'admin', 'verification_officer', 'project_manager'];
const FINANCE = ['super_admin', 'admin', 'finance_manager'];
const C_TYPE = { founder: 'Fondateur', direct_sponsor: 'Parrain direct' };
const C_STATUS = { pending: 'En attente', approved: 'Approuvée', paid: 'Versée', cancelled: 'Annulée' };
const ROLE_LABEL = {
  super_admin: 'Super administrateur', admin: 'Administrateur', finance_manager: 'Responsable financier',
  verification_officer: 'Responsable de vérification', project_manager: 'Gestionnaire de projets',
  support: 'Support client', partner: 'Partenaire', investor: 'Investisseur', entrepreneur: 'Entrepreneur'
};
const DOC_STATUS = { pending: 'En attente', verified: 'Vérifié', rejected: 'Refusé' };

export async function adminPage(app) {
  const user = await currentUser();
  const { data: rr } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
  const mine = (rr || []).map((r) => r.role);
  if (!mine.some((r) => STAFF.includes(r))) {
    app.innerHTML = '<div class="card">Accès réservé à l\'équipe ICG.</div>';
    return;
  }
  const canReview = mine.some((r) => REVIEWER.includes(r));
  const isAdmin = mine.some((r) => ['super_admin', 'admin'].includes(r));
  const isFinance = mine.some((r) => FINANCE.includes(r));
  const isSuper = mine.includes('super_admin');

  app.innerHTML = `
  <div class="tabs">
    <button data-t="projects" class="on">Projets</button>
    <button data-t="users">Membres</button>
    <button data-t="support">Support</button>
    <button data-t="stats">Statistiques</button>
    ${canReview ? '<button data-t="announcements">Annonces</button>' : ''}
    <button data-t="notifs">Notifications</button>
    ${isAdmin ? '<button data-t="vip">VIP</button><button data-t="sectors">Secteurs</button>' : ''}
    ${isFinance ? '<button data-t="commissions">Commissions</button>' : ''}
    ${isAdmin ? '<button data-t="settings">Paramètres</button><button data-t="audit">Journal</button>' : ''}
  </div>
  <div id="panel"></div>`;
  const tabs = app.querySelectorAll('.tabs button');
  const views = { projects: projectsView, users: usersView, support: supportView, stats: statsView, announcements: announcementsView, notifs: notifsView, vip: vipView, sectors: sectorsView, commissions: commissionsView, settings: settingsView, audit: auditView };
  async function show(t) {
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    $('#panel').innerHTML = '<div class="card">Chargement…</div>';
    await views[t]();
  }
  tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.t)));

  // ---------- Projets ----------
  async function projectsView() {
    const { data } = await supabase.from('projects')
      .select('id,name,status,is_demo,origin,amount_sought,currency,summary,use_of_funds,risks,promoter:profiles!promoter_id(full_name,icg_id),project_documents(id,file_name,file_path,doc_type,status)')
      .in('status', ['submitted', 'under_review', 'approved', 'changes_requested', 'published'])
      .order('created_at', { ascending: false });
    const list = data || [];
    $('#panel').innerHTML = `
      ${isAdmin ? '<div class="card"><button class="btn btn-gold" id="demo">Créer un projet de démonstration</button><p class="meta">Crée un projet fictif, clairement marqué « Démo », pour tester le circuit de publication.</p></div>' : ''}
      ${list.length ? list.map((p) => `<div class="card">
        <h3>${h(p.name)} ${p.is_demo ? '<span class="badge badge-demo">Démo</span>' : ''}</h3>
        <p class="meta">${h(STATUS[p.status] || p.status)} · ${money(p.amount_sought, p.currency)} · Promoteur : ${h(p.promoter?.full_name || '—')} (${h(p.promoter?.icg_id || '')})</p>
        <p>${h(p.summary || '')}</p>
        <p class="meta"><b>Utilisation des fonds :</b> ${h(p.use_of_funds || '—')}</p>
        <p class="meta"><b>Risques :</b> ${h(p.risks || '—')}</p>
        <h4 style="margin-top:10px">Documents</h4>
        ${p.project_documents.length ? p.project_documents.map((d) => `<p class="meta">${h(d.doc_type)} · ${h(d.file_name)} · ${h(DOC_STATUS[d.status] || d.status)}
          <button class="link" style="border:0;background:none;cursor:pointer" data-view="${h(d.file_path)}">Voir</button>
          ${canReview ? `<button class="link" style="border:0;background:none;cursor:pointer" data-doc="${h(d.id)}" data-st="verified">Valider</button>
          <button class="link" style="border:0;background:none;cursor:pointer;color:#C0392B" data-doc="${h(d.id)}" data-st="rejected">Refuser</button>` : ''}</p>`).join('')
          : '<p class="meta">Aucun document.</p>'}
        ${canReview ? actions(p) : ''}
      </div>`).join('') : '<div class="card meta">Aucun projet à traiter.</div>'}`;

    const root = $('#panel');
    $('#demo')?.addEventListener('click', createDemo);
    root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', async () => {
      const { data: d, error } = await supabase.storage.from('project-documents').createSignedUrl(b.dataset.view, 120);
      if (error) return toast('Ouverture impossible.', 'error');
      window.open(d.signedUrl, '_blank', 'noopener');
    }));
    root.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await supabase.from('project_documents').update({ status: b.dataset.st }).eq('id', b.dataset.doc);
      if (error) return toast('Action impossible.', 'error');
      toast('Document mis à jour.', 'ok'); projectsView();
    }));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.id, act = b.dataset.act;
      let res;
      if (act === 'publish') res = await supabase.rpc('publish_project', { p_project: id });
      else if (act === 'close') {
        if (!confirm('Clôturer ce projet publié ?')) return;
        res = await supabase.rpc('close_project', { p_project: id });
      } else {
        let comments = null;
        if (['rejected', 'changes_requested'].includes(act)) {
          comments = prompt('Commentaire pour le promoteur (obligatoire) :');
          if (!comments || !comments.trim()) return;
        }
        res = await supabase.rpc('review_project', { p_project: id, p_decision: act, p_comments: comments });
      }
      if (res.error) return toast(res.error.message, 'error');
      toast('Action effectuée.', 'ok'); projectsView();
    }));
  }

  function actions(p) {
    const b = (act, label, cls = 'btn-primary') => `<button class="btn ${cls}" style="margin:6px 6px 0 0" data-act="${act}" data-id="${h(p.id)}">${label}</button>`;
    if (p.status === 'submitted') return b('under_review', "Commencer l'examen") + b('approved', 'Approuver', 'btn-gold') + b('changes_requested', 'Demander des modifications') + b('rejected', 'Refuser');
    if (p.status === 'under_review') return b('approved', 'Approuver', 'btn-gold') + b('changes_requested', 'Demander des modifications') + b('rejected', 'Refuser');
    if (p.status === 'approved') return b('publish', 'Publier', 'btn-gold');
    if (p.status === 'published') return b('close', 'Clôturer');
    return '';
  }

  async function createDemo() {
    const [{ data: sec }] = await Promise.all([supabase.from('sectors').select('id').eq('slug', 'agriculture').single()]);
    const { error } = await supabase.from('projects').insert({
      promoter_id: user.id, origin: 'icg', is_demo: true, status: 'approved',
      name: 'Projet de démonstration — Exploitation maraîchère',
      sector_id: sec?.id, country_code: 'CD',
      summary: 'Projet fictif servant uniquement à tester la plateforme. Aucune donnée réelle.',
      description: 'Exemple de fiche projet : toutes les informations sont fictives.',
      economic_objective: 'Illustrer le parcours de publication d\'une opportunité.',
      amount_sought: 50000, currency: 'USD', duration_months: 24,
      use_of_funds: 'Répartition fictive : équipement, intrants, main-d\'œuvre.',
      risks: 'Risques fictifs : climat, marché, exécution. Aucun rendement n\'est promis.',
      participation_conditions: 'Conditions fictives, à définir pour un vrai projet.',
      exit_terms: 'Modalités fictives, à définir pour un vrai projet.'
    });
    if (error) return toast('Création impossible : ' + error.message, 'error');
    toast('Projet de démonstration créé (statut Approuvé).', 'ok'); projectsView();
  }

  // ---------- Membres ----------
  async function usersView() {
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabase.from('profiles').select('id,icg_id,full_name,country_code,kyc_status,account_status,created_at').order('created_at', { ascending: false }).limit(100),
      supabase.from('user_roles').select('user_id,role')
    ]);
    const rolesOf = (id) => (roles || []).filter((r) => r.user_id === id);
    $('#panel').innerHTML = `
      ${isSuper ? `<form id="f-role" class="card"><h3>Attribuer un rôle</h3>
        <div class="row"><div><label>Identifiant ICG</label><input name="icg" placeholder="ICG-00001006" required></div>
        <div><label>Rôle</label><select name="role">${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></div></div>
        <button class="btn btn-primary btn-block" type="submit">Attribuer</button></form>` : ''}
      <div class="card"><h3>Membres (${(profiles || []).length})</h3><table>
        <tr><th>Membre</th><th>Rôles</th></tr>
        ${(profiles || []).map((p) => `<tr><td>${h(p.full_name || '—')}${p.account_status === 'suspended' ? ' <span class="badge badge-risk">Suspendu</span>' : ''}<br><span class="meta">${h(p.icg_id)} · ${h(p.country_code || '')}</span>
          ${isAdmin && p.id !== user.id ? `<br><button class="link" style="border:0;background:none;cursor:pointer" data-acc="${h(p.id)}" data-to="${p.account_status === 'suspended' ? 'active' : 'suspended'}">${p.account_status === 'suspended' ? 'Réactiver le compte' : 'Suspendre le compte'}</button>` : ''}</td>
          <td>${rolesOf(p.id).map((r) => `<span class="badge">${h(ROLE_LABEL[r.role] || r.role)}</span>${isSuper
            ? ` <button class="link" style="border:0;background:none;cursor:pointer;color:#C0392B" data-revoke="${h(p.id)}" data-role="${h(r.role)}">retirer</button>` : ''}`).join('<br>') || '<span class="meta">—</span>'}</td></tr>`).join('')}
      </table></div>`;
    $('#f-role')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const { data: p } = await supabase.from('profiles').select('id').eq('icg_id', f.icg.value.trim().toUpperCase()).maybeSingle();
      if (!p) return toast('Identifiant ICG introuvable.', 'error');
      const { error } = await supabase.from('user_roles').insert({ user_id: p.id, role: f.role.value, granted_by: user.id });
      if (error) return toast(error.code === '23505' ? 'Ce rôle est déjà attribué.' : 'Attribution impossible : ' + error.message, 'error');
      toast('Rôle attribué.', 'ok'); usersView();
    });
    $('#panel').querySelectorAll('[data-acc]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(b.dataset.to === 'suspended' ? 'Suspendre ce compte ? Le membre perdra tout accès à ses données.' : 'Réactiver ce compte ?')) return;
      const { error } = await supabase.rpc('set_account_status', { p_user: b.dataset.acc, p_status: b.dataset.to });
      if (error) return toast(error.message, 'error');
      toast('Statut du compte mis à jour.', 'ok'); usersView();
    }));
    $('#panel').querySelectorAll('[data-revoke]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Retirer ce rôle ?')) return;
      const { error } = await supabase.from('user_roles').delete().eq('user_id', b.dataset.revoke).eq('role', b.dataset.role);
      if (error) return toast(error.message, 'error');
      toast('Rôle retiré.', 'ok'); usersView();
    }));
  }

  // ---------- Support ----------
  async function supportView() {
    const { data } = await supabase.from('support_tickets')
      .select('id,subject,status,created_at,member:profiles!user_id(full_name,icg_id)')
      .in('status', ['open', 'in_progress']).order('created_at', { ascending: false }).limit(100);
    $('#panel').innerHTML = (data || []).length ? data.map((t) => `<a class="card project-card" href="#/support/${h(t.id)}">
      <h3>${h(t.subject)}</h3><p class="meta">${h(t.status === 'open' ? 'Ouvert' : 'En cours')} · ${h(t.member?.full_name || '—')} (${h(t.member?.icg_id || '')}) · ${new Date(t.created_at).toLocaleDateString('fr-FR')}</p></a>`).join('')
      : '<div class="card meta">Aucune demande en attente.</div>';
  }

  // ---------- Statistiques ----------
  async function statsView() {
    const [m, pr, it, pf] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('projects').select('status').limit(5000),
      supabase.from('investment_interests').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('country_code').limit(5000)
    ]);
    const byStatus = {}; (pr.data || []).forEach((p) => { byStatus[p.status] = (byStatus[p.status] || 0) + 1; });
    const byCountry = {}; (pf.data || []).forEach((p) => { const c = p.country_code || '—'; byCountry[c] = (byCountry[c] || 0) + 1; });
    $('#panel').innerHTML = `
      <div class="stats"><div><b>${m.count ?? 0}</b><span class="meta">Membres</span></div>
      <div><b>${(pr.data || []).length}</b><span class="meta">Projets</span></div>
      <div><b>${it.count ?? 0}</b><span class="meta">Intérêts</span></div></div>
      <div class="card"><h3>Projets par statut</h3><table>${Object.entries(byStatus).map(([k, v]) => `<tr><td>${h(STATUS[k] || k)}</td><td>${v}</td></tr>`).join('') || '<tr><td class="meta">Aucun projet.</td></tr>'}</table></div>
      <div class="card"><h3>Membres par pays</h3><table>${Object.entries(byCountry).map(([k, v]) => `<tr><td>${h(k)}</td><td>${v}</td></tr>`).join('') || '<tr><td class="meta">Aucun membre.</td></tr>'}</table></div>`;
  }

  // ---------- Annonces ----------
  async function announcementsView() {
    const { data } = await supabase.from('announcements')
      .select('id,title,body,kind,language,is_published,created_at').order('created_at', { ascending: false }).limit(50);
    $('#panel').innerHTML = `
      <form id="f-ann" class="card"><h3>Nouvelle annonce</h3>
        <label>Titre</label><input name="title" required maxlength="150">
        <label>Contenu</label><textarea name="body" required maxlength="5000"></textarea>
        <div class="row">
          <div><label>Type</label><select name="kind"><option value="news">Actualité</option><option value="announcement">Annonce</option><option value="communication">Communication</option></select></div>
          <div><label>Langue</label><select name="language"><option value="fr">Français</option><option value="en">English</option><option value="pt">Português</option><option value="es">Español</option></select></div>
        </div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="pub" style="width:auto"> Publier immédiatement</label>
        <button class="btn btn-primary btn-block" type="submit">Enregistrer</button></form>
      ${(data || []).map((a) => `<div class="card"><h3>${h(a.title)} ${a.is_published ? '<span class="badge">Publiée</span>' : '<span class="badge badge-demo">Brouillon</span>'}</h3>
        <p class="meta">${h(a.kind)} · ${h(a.language)}</p><p>${h(a.body.slice(0, 200))}</p>
        <button class="btn btn-gold" style="margin:6px 6px 0 0" data-pub="${h(a.id)}" data-to="${a.is_published ? '0' : '1'}">${a.is_published ? 'Dépublier' : 'Publier'}</button>
        <button class="btn btn-primary" style="margin-top:6px" data-del="${h(a.id)}">Supprimer</button></div>`).join('') || '<div class="card meta">Aucune annonce.</div>'}`;
    $('#f-ann').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, pub = f.pub.checked;
      const { error } = await supabase.from('announcements').insert({
        title: f.title.value.trim(), body: f.body.value.trim(), kind: f.kind.value, language: f.language.value,
        is_published: pub, published_at: pub ? new Date().toISOString() : null, created_by: user.id });
      if (error) return toast(error.message, 'error');
      toast('Annonce enregistrée.', 'ok'); announcementsView();
    });
    $('#panel').querySelectorAll('[data-pub]').forEach((b) => b.addEventListener('click', async () => {
      const on = b.dataset.to === '1';
      const { error } = await supabase.from('announcements').update({ is_published: on, published_at: on ? new Date().toISOString() : null }).eq('id', b.dataset.pub);
      if (error) return toast(error.message, 'error');
      announcementsView();
    }));
    $('#panel').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Supprimer cette annonce ?')) return;
      const { error } = await supabase.from('announcements').delete().eq('id', b.dataset.del);
      if (error) return toast(error.message, 'error');
      announcementsView();
    }));
  }

  // ---------- Notifications ----------
  async function notifsView() {
    $('#panel').innerHTML = `
      <form id="f-one" class="card"><h3>Envoyer à un membre</h3>
        <label>Identifiant ICG</label><input name="icg" required placeholder="ICG-00001006">
        <label>Titre</label><input name="title" required maxlength="150">
        <label>Message</label><textarea name="body" maxlength="1000"></textarea>
        <button class="btn btn-primary btn-block" type="submit">Envoyer</button></form>
      ${isAdmin ? `<form id="f-all" class="card"><h3>Envoyer à tous les membres actifs</h3>
        <label>Titre</label><input name="title" required maxlength="150">
        <label>Message</label><textarea name="body" maxlength="1000"></textarea>
        <button class="btn btn-gold btn-block" type="submit">Diffuser</button></form>` : ''}`;
    $('#f-one').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const { data: p } = await supabase.from('profiles').select('id').eq('icg_id', f.icg.value.trim().toUpperCase()).maybeSingle();
      if (!p) return toast('Identifiant ICG introuvable.', 'error');
      const { error } = await supabase.from('notifications').insert({ user_id: p.id, title: f.title.value.trim(), body: f.body.value.trim() || null, kind: 'info' });
      if (error) return toast(error.message, 'error');
      toast('Notification envoyée.', 'ok'); f.reset();
    });
    $('#f-all')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      if (!confirm('Envoyer cette notification à TOUS les membres actifs ?')) return;
      const { data, error } = await supabase.rpc('broadcast_notification', { p_title: f.title.value, p_body: f.body.value });
      if (error) return toast(error.message, 'error');
      toast('Notification envoyée à ' + data + ' membres.', 'ok'); f.reset();
    });
  }

  // ---------- Niveaux VIP ----------
  async function vipView() {
    const [{ data: levels }, { data: list }] = await Promise.all([
      supabase.from('partner_levels').select('id,name,rank').order('rank'),
      supabase.from('user_partner_levels')
        .select('user_id,notes,assigned_at,level:partner_levels(name),member:profiles!user_id(full_name,icg_id)')
        .order('assigned_at', { ascending: false })
    ]);
    $('#panel').innerHTML = `
      <form id="f-vip" class="card"><h3>Attribuer un niveau partenaire</h3>
        <div class="notice">Un niveau est attribué selon la politique officielle (activité réelle, qualité du partenariat, respect des règles). Il ne donne droit à aucun salaire ni revenu garanti.</div>
        <div class="row"><div><label>Identifiant ICG</label><input name="icg" required></div>
        <div><label>Niveau</label><select name="level">${(levels || []).map((l) => `<option value="${h(l.id)}">${h(l.name)}</option>`).join('')}</select></div></div>
        <label>Justification</label><textarea name="notes" maxlength="500"></textarea>
        <button class="btn btn-primary btn-block" type="submit">Attribuer</button></form>
      <div class="card"><h3>Niveaux attribués (${(list || []).length})</h3>${(list || []).length ? `<table>
        ${list.map((x) => `<tr><td>${h(x.member?.full_name || '—')}<br><span class="meta">${h(x.member?.icg_id || '')} · ${h(x.notes || '')}</span></td>
          <td><span class="badge">${h(x.level?.name || '')}</span><br><button class="link" style="border:0;background:none;cursor:pointer;color:#C0392B" data-rm="${h(x.user_id)}">retirer</button></td></tr>`).join('')}</table>`
        : '<p class="meta">Aucun niveau attribué.</p>'}</div>`;
    $('#f-vip').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const { data: p } = await supabase.from('profiles').select('id').eq('icg_id', f.icg.value.trim().toUpperCase()).maybeSingle();
      if (!p) return toast('Identifiant ICG introuvable.', 'error');
      const { error } = await supabase.from('user_partner_levels').upsert(
        { user_id: p.id, level_id: f.level.value, assigned_by: user.id, notes: f.notes.value.trim() || null, assigned_at: new Date().toISOString() },
        { onConflict: 'user_id' });
      if (error) return toast(error.message, 'error');
      toast('Niveau attribué.', 'ok'); vipView();
    });
    $('#panel').querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Retirer ce niveau ?')) return;
      const { error } = await supabase.from('user_partner_levels').delete().eq('user_id', b.dataset.rm);
      if (error) return toast(error.message, 'error');
      vipView();
    }));
  }

  // ---------- Secteurs ----------
  async function sectorsView() {
    const { data } = await supabase.from('sectors').select('id,slug,name_fr,subsidiary_name,sort_order,is_active').order('sort_order');
    $('#panel').innerHTML = `
      <form id="f-sec" class="card"><h3>Nouveau secteur</h3>
        <div class="row"><div><label>Identifiant (a-z, 0-9, -)</label><input name="slug" required pattern="[a-z0-9-]+" maxlength="40"></div>
        <div><label>Filiale (facultatif)</label><input name="sub" maxlength="80"></div></div>
        <div class="row"><div><label>Nom en français</label><input name="fr" required maxlength="80"></div>
        <div><label>Nom en anglais</label><input name="en" required maxlength="80"></div></div>
        <button class="btn btn-primary btn-block" type="submit">Ajouter</button></form>
      <div class="card"><h3>Secteurs (${(data || []).length})</h3><table>
        ${(data || []).map((s) => `<tr><td>${h(s.name_fr)}<br><span class="meta">${h(s.slug)} · ${h(s.subsidiary_name || '')}</span></td>
          <td><button class="btn ${s.is_active ? 'btn-primary' : 'btn-gold'}" style="padding:6px 10px;font-size:13px" data-sec="${h(s.id)}" data-to="${s.is_active ? '0' : '1'}">${s.is_active ? 'Désactiver' : 'Activer'}</button></td></tr>`).join('')}</table></div>`;
    $('#f-sec').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const next = (data || []).reduce((m, s) => Math.max(m, s.sort_order), 0) + 1;
      const { error } = await supabase.from('sectors').insert({
        slug: f.slug.value.trim(), name_fr: f.fr.value.trim(), name_en: f.en.value.trim(),
        subsidiary_name: f.sub.value.trim() || null, sort_order: next });
      if (error) return toast(error.code === '23505' ? 'Cet identifiant existe déjà.' : error.message, 'error');
      toast('Secteur ajouté.', 'ok'); sectorsView();
    });
    $('#panel').querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', async () => {
      const { error } = await supabase.from('sectors').update({ is_active: b.dataset.to === '1' }).eq('id', b.dataset.sec);
      if (error) return toast(error.message, 'error');
      sectorsView();
    }));
  }

  // ---------- Commissions ----------
  async function commissionsView() {
    const [{ data }, { data: st }] = await Promise.all([
      supabase.from('commissions')
        .select('id,commission_type,amount,currency,rate,status,created_at,beneficiary:profiles!beneficiary_id(full_name,icg_id),source:profiles!source_user_id(icg_id)')
        .in('status', ['pending', 'approved']).order('created_at', { ascending: false }).limit(100),
      supabase.from('platform_settings').select('value').eq('key', 'commissions_enabled').maybeSingle()
    ]);
    const list = data || [];
    $('#panel').innerHTML = `
      ${st?.value === true ? '' : '<div class="notice">Les commissions sont désactivées : aucune nouvelle commission n\'est calculée.</div>'}
      <div class="card"><h3>Commissions à traiter (${list.length})</h3>
      ${list.length ? `<table><tr><th>Bénéficiaire</th><th>Montant</th><th></th></tr>
        ${list.map((c) => `<tr><td>${h(c.beneficiary?.full_name || '—')}<br><span class="meta">${h(c.beneficiary?.icg_id || '')} · ${h(C_TYPE[c.commission_type] || c.commission_type)} · ${(c.rate * 100).toFixed(1)} % · source ${h(c.source?.icg_id || '')} · ${h(C_STATUS[c.status])}</span></td>
          <td>${money(c.amount, c.currency)}</td>
          <td>${c.status === 'pending' ? `<button class="btn btn-gold" style="padding:6px 10px;font-size:13px" data-c="${h(c.id)}" data-to="approved">Approuver</button>` : ''}
              <button class="btn btn-primary" style="padding:6px 10px;font-size:13px;margin-top:4px" data-c="${h(c.id)}" data-to="cancelled">Annuler</button></td></tr>`).join('')}</table>`
        : '<p class="meta">Aucune commission en attente.</p>'}
      <p class="meta" style="margin-top:8px">Le versement effectif sera disponible avec le module financier sécurisé (Phase 10).</p></div>`;
    $('#panel').querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.to === 'cancelled' && !confirm('Annuler cette commission ?')) return;
      const { error } = await supabase.from('commissions').update({ status: b.dataset.to }).eq('id', b.dataset.c);
      if (error) return toast(error.message, 'error');
      toast('Commission mise à jour.', 'ok'); commissionsView();
    }));
  }

  // ---------- Paramètres ----------
  async function settingsView() {
    const { data } = await supabase.from('platform_settings').select('key,value').in('key',
      ['commissions_enabled', 'founder_commission_rate', 'direct_sponsor_commission_rate', 'founder_user_id', 'commission_eligible_types']);
    const get = (k) => (data || []).find((x) => x.key === k)?.value;
    const on = get('commissions_enabled') === true;
    $('#panel').innerHTML = `
      <div class="card"><h3>Programme de commissions</h3>
        <p>État actuel : <span class="badge ${on ? '' : 'badge-risk'}">${on ? 'Activé' : 'Désactivé'}</span></p>
        <div class="notice">Ne l'activez qu'après validation juridique dans les pays concernés et approbation de la politique de commissions. Les commissions ne portent que sur des revenus réels d'ICG (types : ${h((get('commission_eligible_types') || []).join(', '))}), jamais sur des dépôts ni sur le simple recrutement.</div>
        <button class="btn ${on ? 'btn-primary' : 'btn-gold'}" id="toggle">${on ? 'Désactiver les commissions' : 'Activer les commissions'}</button>
      </div>
      <form id="f-rates" class="card"><h3>Taux proposés</h3>
        <div class="row">
          <div><label>Fondateur (ex. 0.10 = 10 %)</label><input name="f" type="number" step="0.0001" min="0" max="1" value="${h(get('founder_commission_rate'))}" required></div>
          <div><label>Parrain direct (ex. 0.03)</label><input name="d" type="number" step="0.0001" min="0" max="1" value="${h(get('direct_sponsor_commission_rate'))}" required></div>
        </div>
        <p class="meta">Compte fondateur : ${h(get('founder_user_id') || 'non défini')}</p>
        <button class="btn btn-primary btn-block" type="submit">Enregistrer les taux</button></form>`;
    $('#toggle').addEventListener('click', async () => {
      const msg = on ? 'Désactiver les commissions ?' : "Confirmez-vous que la politique de commissions a été validée juridiquement ?";
      if (!confirm(msg)) return;
      const { error } = await supabase.from('platform_settings').update({ value: !on }).eq('key', 'commissions_enabled');
      if (error) return toast(error.message, 'error');
      toast('Paramètre mis à jour.', 'ok'); settingsView();
    });
    $('#f-rates').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const a = await supabase.from('platform_settings').update({ value: Number(f.f.value) }).eq('key', 'founder_commission_rate');
      const b = await supabase.from('platform_settings').update({ value: Number(f.d.value) }).eq('key', 'direct_sponsor_commission_rate');
      if (a.error || b.error) return toast('Enregistrement impossible.', 'error');
      toast('Taux enregistrés.', 'ok'); settingsView();
    });
  }

  // ---------- Journal ----------
  async function auditView() {
    const { data } = await supabase.from('audit_logs')
      .select('id,action,entity_type,entity_id,details,created_at,actor:profiles!actor_id(icg_id)')
      .order('created_at', { ascending: false }).limit(50);
    $('#panel').innerHTML = `<div class="card"><h3>Journal d'activité (50 derniers)</h3><table>
      <tr><th>Date</th><th>Action</th></tr>
      ${(data || []).map((l) => `<tr><td>${new Date(l.created_at).toLocaleString('fr-FR')}</td>
        <td>${h(l.action)} · ${h(l.entity_type)}<br><span class="meta">${h(l.actor?.icg_id || 'système')} ${h(JSON.stringify(l.details || {}))}</span></td></tr>`).join('')}
      </table></div>`;
  }

  await show('projects');
}
