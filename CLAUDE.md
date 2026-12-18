# CLAUDE.md — ChefSync

Les instructions communes à Claude et à Codex (contexte, méthode, collaboration, stack, commandes) sont dans `AGENTS.md`, importé ici :

@AGENTS.md

## Propre à Claude Code

- Permissions (`.claude/settings.json`) : larges par défaut pour travailler sans interruption. Ce fichier est un garde-fou technique : il bloque `sudo`, le push sur `main` et la lecture des fichiers d'identifiants (dont `~/.codex/auth.json`), et demande une confirmation pour la fusion de PR, le push forcé et les secrets GitHub. Ces confirmations ne changent pas les règles du projet (`AGENTS.md`). Toute modification de `.claude/settings.json` passe par une PR.
- Worktrees : le service `claude-rc@chefsync` tourne en `--spawn worktree` ; chaque session travaille dans son worktree `.claude/worktrees/…`. Pousser souvent et ouvrir la PR en brouillon dès le premier commit utile : si la limite d'usage coupe la session, Codex reprend à partir de la PR.
- Commits : terminer par la ligne `Co-Authored-By: Claude …` ; commentaires de PR signés `Claude ·`.
