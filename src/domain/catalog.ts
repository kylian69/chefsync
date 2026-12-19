// Carte du poste chaud — figée par la V4 (reference/v4/index.html) et SERVICE.md.
// Les indices sont stables : ils servent de clés dans les données enregistrées.

/** Plats, dans l'ordre de la grille de saisie. Les 4 derniers sont le filet de bœuf (Truffée) par cuisson. */
export const DISHES = [
  'Quenelle',
  'TDV',
  'Duo',
  'Grenouilles',
  'Travers',
  'Volaille',
  'Bar',
  'Truffée B',
  'Truffée S',
  'Truffée AP',
  'Truffée BC',
] as const

/**
 * Couleur de repère de chaque plat (bord des lignes de bon et des boutons de saisie).
 * Filet de bœuf : couleurs de cuisson (bleu violacé, rouge, rosé, brun).
 */
export const DISH_COLORS = [
  '#ff8a65', // Quenelle : orangé (Nantua)
  '#d9c7a7', // TDV : beige
  '#5aa9ff', // Duo de poisson : bleu
  '#6fd37a', // Grenouilles : vert
  '#f0a830', // Travers : miel
  '#f5e05c', // Volaille : jaune
  '#3fd6c8', // Bar : turquoise
  '#8b6cf0', // Truffée B : bleu
  '#e5484d', // Truffée S : saignant
  '#f490b8', // Truffée AP : à point
  '#a0704f', // Truffée BC : bien cuit
] as const

/** Libellés courts des garnitures dans la barre des écarts. */
export const TILE_SHORT = ['Gratins', 'Riz blanc', 'Riz quen.', 'Lég. TDV', 'Gribiche', 'Citron'] as const

export const QUENELLE = 0
export const FIRST_TRUFFEE = 7
export const COOKINGS = ['Bleu', 'Saignant', 'À point', 'Bien cuit'] as const

/** Garnitures comptées (stocks et besoins). */
export const SIDES = [
  'Gratins',
  'Riz blanc',
  'Riz quenelle',
  'Légumes',
  'Légumes TDV',
  'Sauce gribiche',
  'Grenailles',
  'Ratatouille',
  'Citron (quarts)',
] as const

/** Libellés courts des garnitures, pour les modifications d'assiette. */
export const SHORT = [
  'Gratin',
  'Riz blanc',
  'Riz quenelle',
  'Légumes',
  'Légumes TDV',
  'Gribiche',
  'Grenailles',
  'Ratatouille',
  '¼ citron',
] as const

export const LEMON = 8

/** Composition : indices des garnitures consommées par une assiette de chaque plat. */
export const RECIPES: readonly (readonly number[])[] = [
  [2], // Quenelle : riz quenelle
  [4, 5], // TDV : légumes TDV, gribiche
  [1, 3, 8], // Duo : riz blanc, légumes, ¼ citron
  [0, 8], // Grenouilles : gratin, ¼ citron
  [6, 7], // Travers : grenailles, ratatouille
  [1, 3], // Volaille : riz blanc, légumes
  [1, 3, 8], // Bar : riz blanc, légumes, ¼ citron
  [0, 3], // Truffée B
  [0, 3], // Truffée S
  [0, 3], // Truffée AP
  [0, 3], // Truffée BC
]

export const ZONES = ['Intérieur', 'Véranda', 'Terrasse'] as const

/** Tuiles d'écart en haut d'écran (stocks anticipés). */
export const TILE_SIDES = [0, 1, 2, 4, 5, 8] as const
/** Stocks saisis en premier dans la fenêtre Stocks (hors citron). */
export const MAIN_STOCK = [0, 1, 2, 4, 5] as const
/** Autres garnitures, repliées dans la fenêtre Stocks. */
export const OTHER_STOCK = [3, 6, 7] as const

/** Durée minimale de cuisson des quenelles avant rappel de vérification. */
export const QUENELLE_MS = 15 * 60 * 1000
