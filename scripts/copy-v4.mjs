// Copie la maquette V4 de référence dans public/v4/ : procédure de repli servie à /v4/,
// mise en cache hors ligne avec ChefSync. Fichier généré, non versionné.
import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
const root = resolve(import.meta.dirname, '..')
mkdirSync(resolve(root, 'public/v4'), { recursive: true })
copyFileSync(resolve(root, 'reference/v4/index.html'), resolve(root, 'public/v4/index.html'))
