# Atelier 2 : Codex Prime, accès édition

Le site GitHub Pages reste public. Le Worker codex-prime-edition lit les 68 fiches importées dans D1 et permet de modifier leur description et leurs conditions d'accès après authentification Cloudflare Access. Le journal d'audit utilise le sujet (sub) vérifié du JWT, non l'adresse e-mail. Aucune suppression ni création dans cet atelier.

## Configuration sans terminal

1. Dans Cloudflare > Storage & databases > D1, créer la base codex-prime-atelier. Copier son ID.
2. Sur GitHub, dans cette branche, modifier worker/wrangler.jsonc : remplacer l'UUID de zéros par l'ID réel. Adapter PUBLIC_ORIGIN si le site public est servi sur un autre domaine (origine seule, sans chemin).
3. Dans Workers & Pages, créer un Worker avec le nom codex-prime-edition via l'intégration GitHub. Sélectionner Scap-Mehdi/codex-prime, branche de production feat/acces-edition (uniquement pour ce Worker de test), root directory worker, commande de déploiement npx wrangler deploy, désactiver les builds de prévisualisation. Ne pas connecter le Worker au domaine de production existant. Vérifier la liaison DB et la disponibilité de l'URL.
4. Appliquer worker/migrations/0001_init.sql dans D1 : utiliser la console SQL de la base (si besoin en plusieurs lots de requêtes) ou la commande de migration ci-dessous dans un environnement autorisé. Vérifier SELECT COUNT(*) FROM outils; doit renvoyer 68.
5. Dans Zero Trust > Access > Applications, ajouter une application Self-hosted. Protéger l'URL du Worker avec les chemins /edition et /edition/* dans une même application. Politique Allow, Include Emails, adresses autorisées explicitement. Activer One-time PIN si nécessaire. Ne pas utiliser Bypass. Noter le Team Domain et l'AUD de cette application.
6. Dans Settings > Variables and Secrets du Worker, ajouter TEAM_DOMAIN (https://VOTRE-EQUIPE.cloudflareaccess.com, sans slash final) et POLICY_AUD (tag AUD). Les valeurs sont des identifiants, pas des secrets. keep_vars préserve ces variables au redéploiement. Vérifier les routes privées après chaque déploiement.
7. Vérifier /api/outils (68 fiches) puis /edition en navigation privée. Tester avec une adresse autorisée et une adresse non autorisée. Sans les valeurs Access ou sans JWT valide, l'édition est refusée.
8. Configurer l'adresse réelle du Worker dans outils.html (const WORKER_URL). Le site statique garde ses fiches d'origine en cas d'échec de l'API. Pour voir la version de travail sans fusion, utiliser un environnement de prévisualisation statique séparé. Ne fusionner main qu'après les tests.

## Avec un terminal (optionnel)

Depuis worker/ :
- npm install
- npm test
- npx wrangler d1 migrations apply codex-prime-atelier --local
- npx wrangler dev
- npx wrangler deploy --dry-run (après configuration)
- npx wrangler d1 migrations apply codex-prime-atelier --remote (après validation)
- npx wrangler deploy (après validation)

L'authentification locale ne possède aucun mode de contournement. Les tests injectent des clés de test dans authenticate et un double de la base pour les contrôles unitaires. Les tests d'intégration réels Cloudflare et D1 restent à effectuer.

## Vérification et retour arrière

Tester le refus des requêtes sans JWT et le succès de PATCH après connexion. Vérifier la ligne dans audit avec SELECT * FROM audit ORDER BY id DESC LIMIT 5; depuis D1 uniquement. Vérifier la visibilité publique, les filtres et le mode de secours. En cas de problème, désactiver le Worker de test, remettre WORKER_URL à vide et conserver la base pour inspection. Ne pas publier de JWT ou de jeton Cloudflare sur GitHub.

Documentation officielle :
- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- https://developers.cloudflare.com/d1/
