import { supabase, currentUser } from './supabase.js';
import { route, start } from './router.js';
import { $ } from './ui.js';
import { SITE_URL } from './config.js';
import { accueilPage } from './pages/accueil.js';
import { investirPage } from './pages/investir.js';
import { opportunitesPage } from './pages/opportunites.js';
import { communautePage } from './pages/communaute.js';
import { comptePage } from './pages/compte.js';
import { projetPage } from './pages/projet.js';
import { authPage, newPasswordPage } from './pages/auth.js';
import { adminPage } from './pages/admin.js';
import { supportPage } from './pages/support.js';

route('accueil', accueilPage);
route('investir', investirPage);
route('opportunites', opportunitesPage);
route('communaute', communautePage);
route('compte', comptePage, { auth: true });
route('projet', projetPage);
route('admin', adminPage, { auth: true });
route('support', supportPage, { auth: true });
route('connexion', authPage);
route('nouveau-mot-de-passe', newPasswordPage);

async function refreshAuthButton() {
  const user = await currentUser();
  const btn = $('#authLink');
  if (user) {
    btn.textContent = 'Déconnexion';
    btn.onclick = async () => { await supabase.auth.signOut(); location.hash = '#/accueil'; };
  } else {
    btn.textContent = 'Connexion';
    btn.onclick = () => { location.hash = '#/connexion'; };
  }
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') location.hash = '#/nouveau-mot-de-passe';
  setTimeout(refreshAuthButton, 0);
});

// Tous les liens internes (#/...) deviennent des liens complets vers l'adresse du site
function absolutizeLinks(root) {
  root.querySelectorAll('a[href^="#/"]').forEach((a) => a.setAttribute('href', SITE_URL + a.getAttribute('href')));
}
new MutationObserver(() => absolutizeLinks(document.getElementById('app')))
  .observe(document.getElementById('app'), { childList: true, subtree: true });

await refreshAuthButton();
await start();
