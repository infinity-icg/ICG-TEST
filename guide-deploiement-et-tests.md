# ICG — Guide de mise en ligne et de tests (Phase 12)

## 1. Mettre le site en ligne (gratuit)
Choisis UN hébergeur statique :
- **Cloudflare Pages** : créer un projet, « Upload assets », envoyer le dossier `icg` (ou le zip décompressé).
- **Netlify** : netlify.com/drop, glisser-déposer le dossier `icg`.
- **GitHub Pages** : envoyer le dossier dans un dépôt, activer Pages.
Tu obtiens une adresse du type `https://xxxx.pages.dev`.

## 2. Régler Supabase (tableau de bord, projet icg-dev)
1. Authentication → URL Configuration : « Site URL » = l'adresse de ton site ; ajouter la même adresse dans « Redirect URLs ».
2. Authentication → Providers → Email : garder « Confirm email » activé.
3. Authentication → Password security : activer la protection contre les mots de passe compromis (si disponible sur ton plan).
4. Authentication → Rate limits : conserver les limites par défaut.
5. Pour un test avec plusieurs comptes e-mail, utiliser des adresses distinctes (alias +1, +2 de ta boîte).

## 3. Comptes de test à créer (données fictives uniquement)
- Compte A : ton compte fondateur / super administrateur (existe déjà).
- Compte B : entrepreneur (s'inscrire avec le code de parrainage de A).
- Compte C : investisseur (s'inscrire avec le code de B).
Ne saisis aucune vraie donnée sensible, aucun vrai document d'identité.

## 4. Scénarios à tester (mobile ET ordinateur)
Coche chaque ligne sur : Android (Chrome), iPhone (Safari), tablette, ordinateur.

### Inscription / connexion
- [ ] Inscription avec code de parrainage via le lien d'invitation (?ref=…)
- [ ] E-mail de confirmation reçu, lien ramène au site
- [ ] Connexion, déconnexion, mot de passe oublié (lien → nouveau mot de passe)
- [ ] Mauvais mot de passe : message clair, pas d'accès

### Entrepreneur (B)
- [ ] Créer un projet en brouillon (tous les champs)
- [ ] Téléverser un PDF, une image ; refuser un fichier .exe ou > 10 Mo
- [ ] Voir et supprimer un document
- [ ] Soumettre le projet ; vérifier qu'on ne peut plus ajouter de document
- [ ] Recevoir les notifications (examen, décision)

### Administrateur (A)
- [ ] Onglet Projets : voir le projet soumis, ouvrir le document
- [ ] Valider le document, approuver, publier
- [ ] Tester « Demander des modifications » (commentaire visible côté B)
- [ ] Créer un projet de démonstration puis le publier
- [ ] Onglet Membres : attribuer / retirer un rôle ; suspendre / réactiver B
- [ ] Onglet Journal : actions enregistrées

### Investisseur (C)
- [ ] Filtrer les opportunités par secteur et pays
- [ ] Ouvrir la fiche, lire risques et avertissement
- [ ] Manifester son intérêt ; vérifier qu'on ne peut pas le faire deux fois
- [ ] Voir « Mes manifestations d'intérêt »

### Communauté
- [ ] Copier le lien d'invitation
- [ ] « Mon équipe » affiche les filleuls (noms masqués après le niveau 1)
- [ ] Tableau de bord du fondateur (compte A)

### Affichage
- [ ] Barre des 5 onglets visible, pas masquée par la barre du téléphone
- [ ] Aucun défilement horizontal
- [ ] Formulaires utilisables avec le clavier du téléphone
- [ ] Textes lisibles (pas de débordement)

## 5. Ce qui est volontairement désactivé
Dépôts, retraits, investissements réels et commissions : interrupteurs à « faux » dans la base.
Ne les activer qu'après validation juridique, choix d'un prestataire de paiement autorisé en RDC et tests complets.

## 6. Passage à la production
1. Créer un NOUVEAU projet Supabase « icg-prod » (jamais de données de test dedans).
2. Rejouer les migrations 001 à 008 dans l'ordre.
3. Créer le compte fondateur, lui attribuer le rôle super_admin, renseigner founder_user_id.
4. Mettre à jour js/config.js avec l'URL et la clé publique de icg-prod.
5. Activer les sauvegardes (plan Supabase adapté), surveiller les journaux.
