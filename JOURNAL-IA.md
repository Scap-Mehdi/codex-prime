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
