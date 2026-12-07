# Journal IA : atelier 2

- Branche créée depuis main : feat/acces-edition.
- L'IA a sélectionné une base D1 isolée et limité l'édition à deux champs pour réduire le risque.
- Les 68 fiches existantes ont été extraites du HTML et intégrées dans une migration SQL non destructive.
- Authentification JWT RS256, vérification issuer/AUD/expiration et identité, refus par défaut.
- Contrôles de mutation : origine, JSON, limite de taille, validation, SQL paramétré, audit groupé.
- Tests unitaires ajoutés. Leur résultat doit être vérifié avant toute fusion.
- En attente de validation humaine : compte Cloudflare, ID D1, Team Domain, AUD, liste d'adresses autorisées et déploiement de test.
- Aucun déploiement distant ni fusion main réalisé par l'IA.

## 7 décembre 2026 : configuration distante

- Base D1 dédiée créée en Europe occidentale, identifiant renseigné dans Wrangler.
- Migration SQL importée : 68 fiches, 68 URL distinctes, 11 catégories, aucune valeur obligatoire vide. Comparaison des 544 champs importés avec la migration : aucun écart. Audit vide.
- PRAGMA integrity_check refusé par D1 (SQLITE_AUTH) ; contrôles de contenu réalisés séparément.
- Fournisseur One-time PIN et application Access dédiée créés pour /edition et /edition/*. Session 8 h, aucune politique Allow à ce stade.
- TEAM_DOMAIN et POLICY_AUD renseignés dans Wrangler. Ces identifiants ne sont pas des secrets.
- Aucun déploiement Worker ni fusion main. Liste des adresses autorisées et tests de sécurité en attente.

## 7 décembre 2026 : déploiement et tests distants

- Politique Allow créée et relue : exactement deux adresses explicitement validées par l'utilisateur, aucun Bypass, session de 8 h, One-time PIN.
- Worker codex-prime-edition déployé depuis le code de feat/acces-edition (commit 0548ec166bf237b3adffc53f8008ce51393a5fc3). Déploiement Cloudflare abb18ad168694062ad83c1052a327951. Binding D1 et variables Access vérifiés ; previews désactivées.
- API Builds inaccessible (404), compilation réalisée via Wrangler dry-run dans GitHub Actions et déploiement du bundle via API Cloudflare. Aucun remplacement de la bibliothèque jose. Pas de connexion automatique GitHub -> Cloudflare configurée.
- Workflow atelier2.yml enrichi de tests HTTP anonymes. Premier passage : 403 sur toutes les routes ; nouveau passage avec User-Agent de navigateur standard : 11/11 contrôles réussis, 6/6 tests unitaires réussis. Rapport https://github.com/Scap-Mehdi/codex-prime/actions/runs/47908530270 .
- API publique : 200 et 68 fiches ; CORS limité ; routes privées, PATCH anonyme et JWT falsifié : redirections 302 vers Access ; écriture via API publique : 404.
- D1 après tests : 68 fiches et audit vide. Aucun changement de données effectué. Tests avec de vraies sessions OTP, refus d'une adresse tierce, modification et restauration d'une fiche, contrôle audit et validation humaine restent à réaliser.
- WORKER_URL du site statique laissé vide jusqu'à validation authentifiée ; aucune fusion main ni modification du site de production.

## 7 décembre 2026 : catalogue dynamique et historique

- Vérification initiale D1 : 68 fiches et une modification de la fiche Aider enregistrée dans audit.
- Ajout des routes publiques /outils et /outils.js : rendu serveur depuis D1, CSS original, filtres, échappement HTML et validation des liens HTTP(S).
- Ajout de /edition/historique : contrôle JWT avant lecture SQL, protection Access existante /edition/* inchangée, pagination par 100 entrées, no-store, auteur identifié par sub et valeurs enregistrées après modification (pas de reconstruction des anciennes valeurs).
- Ajout de liens de navigation et de deux tests unitaires (8/8 réussis). Déploiement Cloudflare 4f6b7c74628941f583fbba53f0d3febf depuis 17dc1327ee0fb8a862219013d02cca8db1f28d22. Base inchangée : 68 fiches, 1 audit.
- Les premiers tests HTTP des nouvelles routes ont précédé le déploiement (15/17, deux 404 sur le catalogue) ; relance après déploiement. Aucun changement de main ni de politique Access. Test de lecture historique avec session réelle à effectuer par l'utilisateur.

## 7 décembre 2026 : accueil catalogue et navigation de session

- La racine du Worker, /index.html et /outils servent directement le catalogue D1. Navigation à droite : Connexion par défaut, Édition et Déconnexion après validation de /edition/session. Déconnexion native Cloudflare Access. Aucun jeton stocké dans le JavaScript.
- Connexion protégée /edition/connexion redirige vers la racine après authentification. Session vérifiée au chargement, retour sur page et changement de visibilité. Routes privées et politique Access conservées.
- Déploiement d10d8666c3b84b9fafee7c997716c778 depuis 6633f770126f5fe0c89401e018861534f6dc9a1e ; 9/9 tests unitaires. Tests HTTP relancés après déploiement. Validation réelle de connexion et déconnexion par l'utilisateur nécessaire.
