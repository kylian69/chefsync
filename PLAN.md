# PLAN.md — ChefSync

**État** (2026-12-18) : V1 déployée sur `chefsync.lumero.fr` (PR #1, en relecture). Prochaine étape : installation et essai sur le téléphone de Kylian avant le service du 2026-12-19.

## Phase 0 — Mise en place

- [x] Dépôt, `AGENTS.md`, `CLAUDE.md`, permissions Claude Code
- [ ] Connexion de Claude Code (app) et de Codex (app) au projet — Kylian
- [x] Dossier du projet dans le cerveau (`40-projets/aide-au-service-en-cuisine.md`)

## Phase 1 — Cadrage

- [x] Objectif, utilisateurs et périmètre de la V1 : maquette V4 figée, `reference/v4/SERVICE.md` (#1)
- [x] Choix de la stack (#1)
- [x] Découpage en phases de ce plan (#1)

## Phase 2 — V1 pour le service du 19 décembre 2026

- [x] Portage de la V4 (interface A) en React / TypeScript / Tailwind (#1)
- [x] IndexedDB, envoi atomique, reprise après fermeture (#1)
- [x] PWA installable, hors ligne, sans rechargement en plein service (#1)
- [x] Démo séparée, premier service à vide sur la saisie des stocks, doubles appuis (#1)
- [x] Tests unitaires et fonctionnels des recettes de SERVICE.md (#1)
- [x] Docker, Compose, retour arrière, repli V4 (#1)
- [x] Accès `chefsync.lumero.fr` par tunnel Cloudflare et Access (#1)
- [ ] Installation et essai sur le téléphone (portrait, paysage, hors ligne) — Kylian
- [ ] Premier service réel, retour d'expérience

## Phase 3 — Après le premier service

- [ ] Corrections issues du service
- [x] Historique des services (date, midi / soir, clôture) et statistiques (#2)
- [x] Groupes avec plats spéciaux, réclamés du plus ancien au plus récent (#3)
- [x] Garnitures propres aux plats spéciaux, comptées sans stock (#3)
- [ ] Revue croisée par Codex (données, déploiement)
- [ ] Synchronisation multi-utilisateur, extension à toute la cuisine
