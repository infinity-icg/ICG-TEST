import { supabase, currentUser } from '../supabase.js';
import { $, h, toast, money, STATUS, sectorOptions, countryOptions } from '../ui.js';

const DOC_TYPES = {
  business_plan: 'Business plan', financials: 'États financiers', legal: 'Document juridique',
  id: "Pièce d'identité", permit: 'Autorisation / permis', other: 'Autre'
};
const DOC_STATUS = { pending: 'En attente de vérification', verified: 'Vérifié', rejected: 'Refusé' };
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const MAX_SIZE = 10 * 1024 * 1024;
const EDITABLE = ['draft', 'changes_requested'];

export async function opportunitesPage(app) {
  const user = await currentUser();
  if (!user) {
    app.innerHTML = `<div class="card"><h2>Présentez votre projet</h2>
      <p>Entrepreneurs et entreprises : soumettez votre projet à ICG. Il sera vérifié avant toute publication.</p>
      <a class="btn btn-primary" href="#/connexion" style="margin-top:12px">Se connecter pour commencer</a></div>`;
    return;
  }
  const [sectors, countries] = await Promise.all([sectorOptions(), countryOptions('', false)]);
  app.innerHTML = `
  <form id="f-proj" class="card">
    <h2>Nouveau projet</h2>
    <p class="meta">Votre projet est enregistré en brouillon. Ajoutez ensuite vos documents justificatifs, puis soumettez-le à la vérification.</p>
    <label>Nom du projet</label><input name="name" required maxlength="150">
    <div class="row">
      <div><label>Secteur</label><select name="sector_id" required>${sectors}</select></div>
      <div><label>Pays</label><select name="country_code" required>${countries}</select></div>
    </div>
    <label>Résumé</label><textarea name="summary" required maxlength="500"></textarea>
    <label>Description</label><textarea name="description"></textarea>
    <label>Objectif économique</label><textarea name="economic_objective"></textarea>
    <div class="row">
      <div><label>Montant recherché</label><input name="amount_sought" type="number" min="1" step="any" required></div>
      <div><label>Devise</label><select name="currency"><option>USD</option><option>EUR</option><option>CDF</option></select></div>
    </div>
    <label>Utilisation prévue des fonds</label><textarea name="use_of_funds" required></textarea>
    <label>Durée prévisionnelle (mois)</label><input name="duration_months" type="number" min="1">
    <label>Risques</label><textarea name="risks" required></textarea>
    <label>Conditions de participation</label><textarea name="participation_conditions"></textarea>
    <label>Modalités de sortie ou de remboursement</label><textarea name="exit_terms"></textarea>
    <button class="btn btn-primary btn-block" type="submit">Enregistrer le brouillon</button>
  </form>
  <h2 class="section-title">Mes projets</h2>
  <div id="mine"></div>`;

  async function loadMine() {
    const { data: projects } = await supabase.from('projects').select('id,name,status,amount_sought,currency')
      .eq('promoter_id', user.id).order('created_at', { ascending: false });
    const list = projects || [];
    const ids = list.map((p) => p.id);
    let docs = [], reviews = [];
    if (ids.length) {
      const [d, r] = await Promise.all([
        supabase.from('project_documents').select('id,project_id,doc_type,file_name,file_path,status').in('project_id', ids).order('created_at'),
        supabase.from('project_reviews').select('project_id,decision,comments,created_at').in('project_id', ids).order('created_at', { ascending: false })
      ]);
      docs = d.data || []; reviews = r.data || [];
    }

    $('#mine').innerHTML = list.length ? list.map((p) => {
      const editable = EDITABLE.includes(p.status);
      const pdocs = docs.filter((d) => d.project_id === p.id);
      const last = reviews.find((r) => r.project_id === p.id && r.comments && r.decision !== 'comment');
      return `<div class="card">
        <h3>${h(p.name)}</h3>
        <p class="meta">${money(p.amount_sought, p.currency)} · ${h(STATUS[p.status] || p.status)}</p>
        ${last && ['changes_requested', 'rejected'].includes(p.status)
          ? `<div class="notice">Retour de l'équipe de vérification : ${h(last.comments)}</div>` : ''}
        <h4 style="margin-top:12px">Documents</h4>
        ${pdocs.length ? pdocs.map((d) => `<p class="meta">${h(DOC_TYPES[d.doc_type] || d.doc_type)} · ${h(d.file_name)} · ${h(DOC_STATUS[d.status] || d.status)}
          <button class="link" style="border:0;background:none;cursor:pointer" data-view="${h(d.file_path)}">Voir</button>
          ${editable ? `<button class="link" style="border:0;background:none;cursor:pointer;color:#C0392B" data-del="${h(d.id)}" data-path="${h(d.file_path)}">Supprimer</button>` : ''}</p>`).join('')
          : '<p class="meta">Aucun document déposé.</p>'}
        ${editable ? `<form data-upload="${h(p.id)}">
          <div class="row">
            <div><select name="doc_type">${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></div>
            <div><input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx" required></div>
          </div>
          <p class="meta">PDF, image, Word ou Excel · 10 Mo maximum</p>
          <button class="btn btn-primary" type="submit">Téléverser</button>
        </form>
        <button class="btn btn-gold" data-submit="${h(p.id)}">Soumettre à la vérification</button>` : ''}
      </div>`;
    }).join('') : '<div class="card meta">Aucun projet pour le moment.</div>';

    const root = $('#mine');
    root.querySelectorAll('[data-submit]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const { error } = await supabase.from('projects').update({ status: 'submitted' }).eq('id', b.dataset.submit);
      if (error) { b.disabled = false; return toast('Soumission impossible : ' + error.message, 'error'); }
      toast("Projet soumis. L'équipe de vérification va l'examiner.", 'ok');
      loadMine();
    }));

    root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', async () => {
      const { data, error } = await supabase.storage.from('project-documents').createSignedUrl(b.dataset.view, 120);
      if (error) return toast('Ouverture impossible.', 'error');
      window.open(data.signedUrl, '_blank', 'noopener');
    }));

    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Supprimer ce document ?')) return;
      const { error } = await supabase.from('project_documents').delete().eq('id', b.dataset.del);
      if (error) return toast('Suppression impossible.', 'error');
      await supabase.storage.from('project-documents').remove([b.dataset.path]);
      toast('Document supprimé.', 'ok');
      loadMine();
    }));

    root.querySelectorAll('[data-upload]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = f.file.files[0];
      if (!file) return;
      if (!ALLOWED.includes(file.type)) return toast('Format non accepté (PDF, image, Word ou Excel).', 'error');
      if (file.size > MAX_SIZE) return toast('Fichier trop volumineux (10 Mo maximum).', 'error');
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${f.dataset.upload}/${crypto.randomUUID()}-${safe}`;
      const up = await supabase.storage.from('project-documents').upload(path, file, { contentType: file.type });
      if (up.error) { btn.disabled = false; return toast('Téléversement impossible : ' + up.error.message, 'error'); }
      const { error } = await supabase.from('project_documents').insert({
        project_id: f.dataset.upload, uploaded_by: user.id, doc_type: f.doc_type.value,
        file_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size
      });
      if (error) {
        await supabase.storage.from('project-documents').remove([path]);
        btn.disabled = false;
        return toast("Enregistrement impossible : " + error.message, 'error');
      }
      toast('Document téléversé.', 'ok');
      loadMine();
    }));
  }

  $('#f-proj').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, v = (n) => f[n].value.trim() || null;
    const { error } = await supabase.from('projects').insert({
      promoter_id: user.id, origin: 'partner', status: 'draft',
      name: f.name.value.trim(), sector_id: f.sector_id.value, country_code: f.country_code.value,
      summary: v('summary'), description: v('description'), economic_objective: v('economic_objective'),
      amount_sought: Number(f.amount_sought.value), currency: f.currency.value,
      use_of_funds: v('use_of_funds'), duration_months: f.duration_months.value ? Number(f.duration_months.value) : null,
      risks: v('risks'), participation_conditions: v('participation_conditions'), exit_terms: v('exit_terms')
    });
    if (error) return toast('Enregistrement impossible : ' + error.message, 'error');
    toast('Brouillon enregistré.', 'ok');
    f.reset();
    loadMine();
  });
  await loadMine();
}
