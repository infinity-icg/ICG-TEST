import { supabase } from './supabase.js';

export const h = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

export const money = (v, cur) => v == null ? '—' :
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(v);

export const STATUS = {
  draft: 'Brouillon', submitted: 'Soumis', under_review: "En cours d'examen",
  changes_requested: 'Modifications demandées', approved: 'Approuvé',
  published: 'Publié', rejected: 'Refusé', closed: 'Clôturé'
};

export const PROJECT_FIELDS =
  'id,name,summary,amount_sought,currency,country_code,is_demo,verified_at,sectors(name_fr),countries(name_fr)';

export function projectCard(p) {
  return `<a class="card project-card" href="#/projet/${h(p.id)}">
    <h3>${h(p.name)}</h3>
    <p class="meta">${h(p.sectors?.name_fr || '')} · ${h(p.countries?.name_fr || '')}</p>
    <p>${h((p.summary || '').slice(0, 140))}</p>
    <p><b>${money(p.amount_sought, p.currency)}</b> recherchés
    ${p.verified_at ? '<span class="badge">Vérifié</span>' : ''}
    ${p.is_demo ? '<span class="badge badge-demo">Démo</span>' : ''}</p>
  </a>`;
}

export async function countryOptions(selected = '', onlyActive = true) {
  let q = supabase.from('countries').select('code,name_fr').order('name_fr');
  if (onlyActive) q = q.eq('is_active', true);
  const { data } = await q;
  return '<option value="">Choisir…</option>' + (data || [])
    .map((c) => `<option value="${h(c.code)}" ${c.code === selected ? 'selected' : ''}>${h(c.name_fr)}</option>`).join('');
}

export async function sectorOptions(selected = '', withAll = false) {
  const { data } = await supabase.from('sectors').select('id,name_fr').order('sort_order');
  return (withAll ? '<option value="">Tous les secteurs</option>' : '<option value="">Choisir…</option>') +
    (data || []).map((s) => `<option value="${h(s.id)}" ${s.id === selected ? 'selected' : ''}>${h(s.name_fr)}</option>`).join('');
}

export const RISK_NOTICE = `<div class="notice">Investir comporte un risque de perte en capital.
Aucun rendement n'est garanti et les projections ne sont pas des résultats certains.
Les informations sont fournies par les promoteurs et vérifiées par ICG selon le statut indiqué.</div>`;
