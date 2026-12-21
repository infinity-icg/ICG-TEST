import { supabase, currentUser } from '../supabase.js';
import { $, h, toast } from '../ui.js';

const STATUS = { open: 'Ouvert', in_progress: 'En cours', resolved: 'Résolu', closed: 'Clos' };
const STAFF = ['super_admin', 'admin', 'finance_manager', 'verification_officer', 'project_manager', 'support'];

export async function supportPage(app, params) {
  const user = await currentUser();
  if (params[0]) return ticketView(app, params[0], user);

  app.innerHTML = `
  <form id="f-ticket" class="card">
    <h2>Contacter le support</h2>
    <label>Sujet</label><input name="subject" required maxlength="200">
    <label>Message</label><textarea name="message" required maxlength="5000"></textarea>
    <button class="btn btn-primary btn-block" type="submit">Envoyer</button>
  </form>
  <h2 class="section-title">Mes demandes</h2>
  <div id="mine"></div>`;

  async function load() {
    const { data } = await supabase.from('support_tickets').select('id,subject,status,created_at')
      .eq('user_id', user.id).order('created_at', { ascending: false });
    $('#mine').innerHTML = (data || []).length ? data.map((t) => `<a class="card project-card" href="#/support/${h(t.id)}">
      <h3>${h(t.subject)}</h3><p class="meta">${h(STATUS[t.status] || t.status)} · ${new Date(t.created_at).toLocaleDateString('fr-FR')}</p></a>`).join('')
      : '<div class="card meta">Aucune demande pour le moment.</div>';
  }
  $('#f-ticket').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const { data, error } = await supabase.from('support_tickets')
      .insert({ user_id: user.id, subject: f.subject.value.trim(), message: f.message.value.trim() })
      .select('id').single();
    if (error) return toast('Envoi impossible : ' + error.message, 'error');
    toast('Votre demande a été envoyée.', 'ok');
    location.hash = '#/support/' + data.id;
  });
  await load();
}

async function ticketView(app, id, user) {
  const [{ data: t }, { data: msgs }, { data: roles }] = await Promise.all([
    supabase.from('support_tickets').select('id,user_id,subject,message,status,created_at,member:profiles!user_id(full_name,icg_id)').eq('id', id).maybeSingle(),
    supabase.from('support_ticket_messages').select('id,author_id,message,created_at').eq('ticket_id', id).order('created_at'),
    supabase.from('user_roles').select('role').eq('user_id', user.id)
  ]);
  if (!t) { app.innerHTML = '<div class="card">Demande introuvable.</div>'; return; }
  const isStaff = (roles || []).some((r) => STAFF.includes(r.role));
  const who = (authorId) => authorId === user.id ? 'Vous' : (authorId === t.user_id ? (t.member?.full_name || 'Membre') : 'Support ICG');

  app.innerHTML = `
  <div class="card">
    <a class="link" href="${isStaff && t.user_id !== user.id ? '#/admin' : '#/support'}">← Retour</a>
    <h2 style="margin-top:8px">${h(t.subject)}</h2>
    <p class="meta">${h(STATUS[t.status] || t.status)} · ${new Date(t.created_at).toLocaleString('fr-FR')}
      ${isStaff && t.member ? ' · ' + h(t.member.full_name) + ' (' + h(t.member.icg_id) + ')' : ''}</p>
    ${isStaff ? `<label>Statut</label><select id="st">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === t.status ? 'selected' : ''}>${h(v)}</option>`).join('')}</select>` : ''}
  </div>
  <div class="card"><p class="meta">${h(who(t.user_id))}</p><p>${h(t.message).replace(/\n/g, '<br>')}</p></div>
  ${(msgs || []).map((m) => `<div class="card"><p class="meta">${h(who(m.author_id))} · ${new Date(m.created_at).toLocaleString('fr-FR')}</p>
    <p>${h(m.message).replace(/\n/g, '<br>')}</p></div>`).join('')}
  ${t.status === 'closed' ? '<div class="notice">Cette demande est close. Ouvrez une nouvelle demande si nécessaire.</div>' : `
  <form id="f-reply" class="card"><label>Votre réponse</label><textarea name="message" required maxlength="5000"></textarea>
    <button class="btn btn-primary btn-block" type="submit">Envoyer</button></form>`}`;

  $('#st')?.addEventListener('change', async (e) => {
    const { error } = await supabase.from('support_tickets').update({ status: e.target.value }).eq('id', id);
    if (error) return toast('Mise à jour impossible.', 'error');
    toast('Statut mis à jour.', 'ok');
    ticketView(app, id, user);
  });

  $('#f-reply')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = e.target.message.value.trim();
    const { error } = await supabase.from('support_ticket_messages').insert({ ticket_id: id, author_id: user.id, message: text });
    if (error) return toast('Envoi impossible : ' + error.message, 'error');
    if (isStaff && t.user_id !== user.id) {
      await supabase.from('notifications').insert({
        user_id: t.user_id, title: 'Réponse du support', body: t.subject, kind: 'support', link: '#/support/' + id });
      if (t.status === 'open') await supabase.from('support_tickets').update({ status: 'in_progress' }).eq('id', id);
    }
    toast('Message envoyé.', 'ok');
    ticketView(app, id, user);
  });
}
