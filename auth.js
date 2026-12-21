import { supabase } from '../supabase.js';
import { $, toast, countryOptions } from '../ui.js';

export async function authPage(app) {
  const ref = (new URLSearchParams(location.search).get('ref') || '').toUpperCase();
  const countries = await countryOptions('', true);
  app.innerHTML = `
  <div class="tabs">
    <button data-t="login" class="on">Connexion</button>
    <button data-t="register">Inscription</button>
  </div>

  <form id="f-login" class="card">
    <label>Adresse e-mail</label><input name="email" type="email" required autocomplete="email">
    <label>Mot de passe</label><input name="password" type="password" required autocomplete="current-password">
    <button class="btn btn-primary btn-block" type="submit">Se connecter</button>
    <p style="margin-top:12px"><a href="#" id="to-forgot" class="link">Mot de passe oublié ?</a></p>
  </form>

  <form id="f-register" class="card" hidden>
    <label>Nom complet</label><input name="full_name" required autocomplete="name">
    <label>Adresse e-mail</label><input name="email" type="email" required autocomplete="email">
    <label>Numéro de téléphone</label><input name="phone" type="tel" required autocomplete="tel" placeholder="+243…">
    <label>Pays</label><select name="country" required>${countries}</select>
    <label>Mot de passe (8 caractères minimum)</label><input name="password" type="password" minlength="8" required autocomplete="new-password">
    <label>Confirmer le mot de passe</label><input name="confirm" type="password" minlength="8" required autocomplete="new-password">
    <label>Code de parrainage (facultatif)</label><input name="referral_code" value="${ref}" maxlength="16">
    <button class="btn btn-primary btn-block" type="submit">Créer mon compte</button>
  </form>

  <form id="f-forgot" class="card" hidden>
    <p>Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.</p>
    <label>Adresse e-mail</label><input name="email" type="email" required>
    <button class="btn btn-primary btn-block" type="submit">Envoyer le lien</button>
    <p style="margin-top:12px"><a href="#" id="to-login" class="link">Retour à la connexion</a></p>
  </form>`;

  const forms = { login: $('#f-login'), register: $('#f-register'), forgot: $('#f-forgot') };
  const show = (name) => {
    Object.entries(forms).forEach(([k, f]) => { f.hidden = k !== name; });
    app.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === name));
    app.querySelector('.tabs').hidden = name === 'forgot';
  };
  app.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.t)));
  $('#to-forgot').addEventListener('click', (e) => { e.preventDefault(); show('forgot'); });
  $('#to-login').addEventListener('click', (e) => { e.preventDefault(); show('login'); });
  if (ref) show('register');

  forms.login.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    const { error } = await supabase.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    btn.disabled = false;
    if (error) return toast('E-mail ou mot de passe incorrect.', 'error');
    location.hash = '#/compte';
  });

  forms.register.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button[type=submit]');
    if (f.password.value.length < 8) return toast('Mot de passe trop court (8 caractères minimum).', 'error');
    if (f.password.value !== f.confirm.value) return toast('Les mots de passe ne correspondent pas.', 'error');
    btn.disabled = true;
    const { data, error } = await supabase.auth.signUp({
      email: f.email.value.trim(),
      password: f.password.value,
      options: {
        emailRedirectTo: location.origin + location.pathname,
        data: {
          full_name: f.full_name.value.trim(),
          phone: f.phone.value.trim(),
          country: f.country.value,
          language: 'fr',
          referral_code: f.referral_code.value.trim()
        }
      }
    });
    btn.disabled = false;
    if (error) return toast("Inscription impossible : " + error.message, 'error');
    if (data.session) { location.hash = '#/compte'; return; }
    toast('Compte créé. Vérifiez votre e-mail pour confirmer votre adresse.', 'ok');
    show('login');
  });

  forms.forgot.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.resetPasswordForEmail(e.target.email.value.trim(), {
      redirectTo: location.origin + location.pathname
    });
    if (error) return toast("Envoi impossible. Réessayez plus tard.", 'error');
    toast('Si cette adresse existe, un lien vient de lui être envoyé.', 'ok');
    show('login');
  });
}

export async function newPasswordPage(app) {
  app.innerHTML = `<form id="f-new" class="card">
    <h2>Nouveau mot de passe</h2>
    <label>Nouveau mot de passe (8 caractères minimum)</label>
    <input name="password" type="password" minlength="8" required autocomplete="new-password">
    <button class="btn btn-primary btn-block" type="submit">Enregistrer</button></form>`;
  $('#f-new').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: e.target.password.value });
    if (error) return toast('Mise à jour impossible : ' + error.message, 'error');
    toast('Mot de passe mis à jour.', 'ok');
    location.hash = '#/compte';
  });
}
