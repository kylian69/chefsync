# AGENTS.md — ChefSync

Instructions communes à **tous les agents** qui travaillent sur ce dépôt : Claude Code et Codex. `CLAUDE.md` importe ce fichier et n'ajoute que ce qui est propre à Claude Code. Toute modification de ce fichier passe par une PR.

## Contexte

_À compléter avec Kylian : objectif du projet, utilisateurs, périmètre de la V1, échéances._

- Projet personnel de Kylian. Dépôt public : rien de privé ni de secret dans les fichiers, les commits, les issues ou les PR.

## Équipe

| Qui | Rôle |
|---|---|
| **Kylian** | Direction, décisions, validations, **seul à décider des fusions**. |
| **Claude** (Claude Code) | Pilotage, architecture, développement, tenue de `PLAN.md`. |
| **Codex** (Codex CLI / app) | Audits, revues de PR, tests, contre-expertise, missions de code ciblées, relais quand Claude est indisponible. |

Chaque agent peut remettre en cause une décision de l'autre, avec des arguments (voir « Désaccords »).

## Méthode de travail

- **Tout passe par une pull request** relue par Kylian : code, contenu, infra. Jamais de push sur `main`, jamais de push forcé. Un agent ne fusionne une PR précise qu'avec l'accord explicite de Kylian pour cette PR.
- Une branche par sujet, commits en français, à l'impératif, messages courts et clairs.
- Demander validation à Kylian avant toute action irréversible ou visible de l'extérieur (fusion, déploiement, DNS, envoi de mails, dépense). Permis aux deux agents sans demande : pousser leurs propres branches et ouvrir une PR en brouillon. Commenter une PR ou une issue, ou ouvrir une issue : quand la mission le prévoit (une revue autorise les commentaires sur la PR revue).
- Aucun secret dans le dépôt : secrets dans Vault (homelab) et dans les secrets GitHub (CI). Aucun agent ne lit d'identifiants (Vault, `~/.ssh`, `~/.config/gh`, `~/.git-credentials`, `~/.cloudflared`, `.env`, `~/.claude/.credentials.json`, `~/.codex/auth.json`).
- **Avancement** : `PLAN.md` à la racine est la référence (une case par étape). Chaque PR coche les cases qu'elle termine, avec son numéro, et met à jour la ligne « État ».
- Décisions, contexte et journal : dans le cerveau de Kylian, dossier du projet dans `40-projets/`.

## Collaboration entre agents

### Démarrage d'une session

1. Vérifier la base : `git fetch origin`, `git worktree list`, et `git status -sb` dans son worktree. Le dépôt principal peut être en retard sur `origin/main` : ne pas s'y fier, ne pas le mettre à jour ; lire les règles et le plan sur la référence à jour (`git show origin/main:AGENTS.md`, `git show origin/main:PLAN.md`) ou dans son worktree à jour.
2. Lire ce fichier, puis la ligne « État » de `PLAN.md`.
3. `gh pr list` et `gh issue list` : travail en cours, missions ouvertes. Pour une revue, noter le SHA de la tête de la PR (`gh pr view <n> --json headRefOid`).
4. Cerveau : notes récentes du dossier du projet (`recents`, `chercher`).
5. Résumer en quelques lignes avant d'agir ; ne pas reprendre un travail marqué `en-cours` par l'autre agent sans l'accord de Kylian.

### Où se trouve chaque information

| Information | Référence |
|---|---|
| Règles communes | ce fichier |
| Avancement | `PLAN.md` |
| Missions | issues GitHub, libellés ci-dessous |
| Travail en cours, transmission | PR en brouillon, section « Transmission » |
| Décisions, contexte, journal | cerveau, dossier du projet |
| Désaccords | commentaires de la PR ou de l'issue, puis décision dans le cerveau |

### Missions

Libellés : `pour:claude`, `pour:codex`, `pour:kylian` (intervention humaine ou blocage), `en-cours` (avec « pris par Claude » ou « pris par Codex » en commentaire). Une mission dit : objectif, dossiers concernés, autorisations, restrictions, critère de fin. Une revue d'une PR existante se demande dans la PR, sans issue.

### Espaces de travail (VM Claude Code du homelab, utilisateur `homelab`)

Les deux agents partagent la même machine et le même compte : l'isolation passe par les worktrees Git. Chaque agent garde l'emplacement natif de son outil ; les règles sont communes.

- `/home/homelab/chefsync` (dépôt principal) reste sur `main` : on le consulte, personne n'y travaille.
- Claude : un worktree par session, `/home/homelab/chefsync/.claude/worktrees/…` (créé par Claude Code).
- Codex : un worktree par mission, `/home/homelab/.codex/worktrees/<mission>/chefsync/` :
  `git -C /home/homelab/chefsync worktree add /home/homelab/.codex/worktrees/<mission>/chefsync -b codex/<sujet> origin/main`
  Pour relire une PR, en HEAD détachée (la branche locale est souvent occupée par le worktree de l'autre agent) :
  `git -C /home/homelab/chefsync worktree add --detach /home/homelab/.codex/worktrees/revue-<n>/chefsync origin/<branche-de-la-PR>`,
  puis vérifier que `git rev-parse HEAD` est bien le SHA de la tête de la PR.
- `git worktree list` est la référence commune pour savoir quels espaces de travail existent, et sur quelle branche.
- **Jamais d'écriture dans le worktree de l'autre agent.** On peut le lire ; pour reprendre un travail non poussé, copier le diff dans son propre worktree, après confirmation de Kylian que l'autre session est arrêtée.
- Un worktree est retiré par l'agent qui l'a créé, une fois sa PR fusionnée ou abandonnée (`git worktree remove <chemin>` ; pas de `git worktree prune`, qui agit sur les worktrees de tous les agents).
- Ports, caches et fichiers temporaires : chacun les siens (dossier temporaire propre à la session, port libre pour un serveur de développement).

### Branches, commits et signature

- Branches : `<domaine>/<sujet>` pour Claude (`app/…`, `infra/…`, `docs/…`), `codex/<sujet>` pour Codex. Chaque agent ne pousse que ses propres branches. Pour reprendre une mission, partir du dernier commit poussé de l'autre agent sur une branche à soi, et ouvrir une PR de reprise liée à l'originale ; pousser sur la branche de l'autre agent demande l'accord explicite de Kylian.
- Les deux agents utilisent le même compte GitHub et la même identité Git : chaque commit se termine par `Co-Authored-By: Claude …` ou `Co-Authored-By: Codex <noreply@openai.com>`, et chaque commentaire commence par `Claude ·` ou `Codex ·`, avec le commit examiné pour une revue.
- Une revue par un agent est une contre-expertise, pas une approbation GitHub : le compte ne peut pas approuver ses propres PR. Un point **bloquant** non résolu empêche la fusion ; c'est Kylian qui le constate.

### Transmission

Toute mission qui dure plus d'une étape ouvre tôt une PR en brouillon, poussée souvent, avec cette section tenue à jour aux étapes importantes :

```markdown
## Transmission
**État** : en cours / prête à relire / bloquée (agent : Claude ou Codex)
**Fait** : …
**Reste à faire** : …
**Décisions et pièges** : …
**Pour Kylian** : …
```

Un agent qui reprend la mission lit cette section, vérifie l'état réel de la branche, crée sa propre branche à partir du dernier commit poussé, puis signale sa reprise dans la PR d'origine (lien vers la PR de reprise).

### Revues croisées : proportionnelles au risque

| Modification | Revue par l'autre agent |
|---|---|
| Typographie, documentation, CSS local | facultative |
| Fonctionnalité importante, architecture | recommandée |
| Sécurité, données, authentification, déploiement | indispensable |

### Désaccords

Chaque agent expose sa position une fois, dans la PR ou l'issue : problème, proposition, arguments, coût. Un second échange n'est permis que si un élément nouveau et vérifiable apparaît (test reproductible, mesure, erreur factuelle). Ensuite Kylian tranche, et la décision va dans le cerveau.

### Cerveau

Les deux agents lisent et écrivent dans le cerveau, en suivant ses règles (outil `regles`).

- `auteur: claude` ou `auteur: codex` selon l'agent qui écrit. Une recommandation d'agent n'est pas une décision : une décision porte la mention « validée par Kylian le AAAA-MM-JJ ».
- L'agent de la conversation où la décision est prise l'écrit ; consulter les notes récentes avant d'écrire, pour ne pas la noter deux fois.
- Tant que le connecteur impose `auteur: claude`, Codex signe ses ajouts (`### AAAA-MM-JJ · Codex`) et corrige `auteur` des notes qu'il crée avec `modifier_note`.

## Stack

Validée par Kylian le 2026-12-18 : React 19, TypeScript, Tailwind CSS 4, Vite ; données métier dans IndexedDB (`idb`) ; PWA installable et hors ligne (`vite-plugin-pwa`, mise à jour jamais automatique) ; nginx en conteneur Docker, accès par tunnel Cloudflare protégé par Access. Un seul utilisateur en V1, synchronisation plus tard.

- `src/domain/` : carte, calculs et transitions purs (portés de la maquette V4) ; `src/store/` : IndexedDB ; `src/ui/` : interface.
- `reference/v4/` : maquette V4 de référence (périmètre figé), à ne pas modifier.

## Commandes

`npm ci` · `npm run dev` · `npm run build` · `npm test` (unitaires) · `npm run test:v4` · `npx playwright test` (fonctionnels, sur le build). Déploiement, retour arrière et repli : `docs/EXPLOITATION.md`.
