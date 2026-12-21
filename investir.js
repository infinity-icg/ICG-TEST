import { supabase, currentUser } from '../supabase.js';
import { $, h, money, projectCard, PROJECT_FIELDS, sectorOptions, countryOptions, RISK_NOTICE } from '../ui.js';

const INTEREST_STATUS = { submitted: 'Envoyée', contacted: 'ICG vous a contacté', accepted: 'Acceptée', declined: 'Déclinée', withdrawn: 'Retirée' };

export async function investirPage(app) {
  const user = await currentUser();
  const [sectors, countries] = await Promise.all([sectorOptions('', true), countryOptions('', false)]);
  app.innerHTML = `
  ${RISK_NOTICE}
  <div class="card">
    <div class="row">
      <div><label>Secteur</label><select id="f-sector">${sectors}</select></div>
      <div><label>Pays</label><select id="f-country">${countries.replace('Choisir…', 'Tous les pays')}</select></div>
    </div>
  </div>
  <div id="list" class="grid"></div>
  <div id="mine"></div>`;

  async function load() {
    let q = supabase.from('projects').select(PROJECT_FIELDS).eq('status', 'published').order('published_at', { ascending: false });
    if ($('#f-sector').value) q = q.eq('sector_id', $('#f-sector').value);
    if ($('#f-country').value) q = q.eq('country_code', $('#f-country').value);
    const { data, error } = await q;
    $('#list').innerHTML = error ? '<div class="card">Chargement impossible.</div>'
      : (data.length ? data.map(projectCard).join('') : '<div class="card meta">Aucune opportunité ne correspond à ces critères.</div>');
  }
  $('#f-sector').addEventListener('change', load);
  $('#f-country').addEventListener('change', load);
  await load();

  if (user) {
    const { data } = await supabase.from('investment_interests')
      .select('id,indicative_amount,currency,status,created_at,projects(id,name)')
      .eq('investor_id', user.id).order('created_at', { ascending: false });
    $('#mine').innerHTML = `<h2 class="section-title">Mes manifestations d'intérêt</h2>` +
      ((data || []).length ? data.map((i) => `<div class="card">
        <a class="link" href="#/projet/${h(i.projects?.id)}">${h(i.projects?.name || 'Projet')}</a>
        <p class="meta">${money(i.indicative_amount, i.currency)} (indicatif) · ${h(INTEREST_STATUS[i.status] || i.status)}</p></div>`).join('')
        : '<div class="card meta">Vous n\'avez pas encore manifesté d\'intérêt.</div>');
  }
}
