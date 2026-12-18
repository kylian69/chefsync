import { expect, test } from '@playwright/test'
import { acceptDialogs, card, commit, createOrder, dishes, fresh, openTable, pause, saveStock, sideRow, top } from './helpers'

// Recette SERVICE.md, parcourue dans l'application installée (build de production).
// Plats : 0 Quenelle, 1 TDV, 2 Duo, 3 Grenouilles, 4 Travers, 5 Volaille, 6 Bar, 7-10 Truffée B/S/AP/BC.

test('premier service réel : démarre à vide sur la saisie des stocks, sans démo', async ({ page }) => {
  await fresh(page)
  await expect(page.locator('#meta')).toHaveText('0 tables · 0 couverts · 0 plats · 0 réclamés')
  await expect(page.getByText('Mode démo')).toHaveCount(0)
  // L'écran est maintenu allumé pendant le service.
  await expect(page.locator('[data-wake]')).toHaveAttribute('data-wake', 'on')
  await expect(page.getByText('Écran maintenu allumé tant que ChefSync est affichée.')).toBeVisible()
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await expect(page.getByText('Stocks non saisis pour ce service.')).toBeVisible()
  await saveStock(page, [10, 4, 0, 4, 2, 2, 0, 0], [3, 1])
  await expect(page.getByText('Stocks non saisis pour ce service.')).toHaveCount(0)
  expect(await sideRow(page, 'Citron \\(quarts\\)')).toEqual(['0', '0', '0', '13', '+13'])
  // Rechargement : le service est conservé.
  await page.reload()
  await expect(page.locator('[data-tile="0"] strong')).toHaveText('+10')
})

test('recette 1 : bons simultanés, plats ≠ couverts, modifier, réclamer, envoyer, rechercher, annuler', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [10, 10, 10, 10, 10, 10, 10, 10], [10, 0])
  await createOrder(page, { num: '1', zone: 0, covers: '2', dishes: [5] })
  await createOrder(page, { num: '1', zone: 0, bis: true, covers: '3', dishes: [5], note: 'Longue note : ' + 'sauce à part, '.repeat(20) })
  await openTable(page, '1', 1, false, '6')
  await dishes(page, [3, 2, 6, 1])
  await expect(top(page).locator('#tot')).toHaveText('4 / 6 plats saisis')
  await commit(page, 'En attente')
  await expect(page.locator('#meta')).toHaveText('3 tables · 11 couverts · 6 plats · 0 réclamés')
  // Doublon refusé.
  await openTable(page, '01', 0, true, '2')
  await expect(top(page).getByRole('alert')).toHaveText('Un bon existe déjà pour 1 bis int.')
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  // Modifier : ajouter une volaille à V1.
  await page.waitForTimeout(450)
  await card(page, 'V1').getByRole('button', { name: 'Modifier' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await dishes(page, [5])
  await commit(page, 'Enregistrer')
  await expect(card(page, 'V1')).toContainText('1 × Volaille')
  // Réclamer puis envoyer.
  await card(page, 'V1').getByRole('button', { name: 'Réclamer' }).click()
  await expect(page.locator('[data-lane="reclames"] [data-order="V1"]')).toBeVisible()
  await pause(page)
  await card(page, 'V1').getByRole('button', { name: 'Envoyé' }).click()
  await expect(card(page, 'V1')).toHaveCount(0)
  await expect(page.locator('#last')).toContainText('V1')
  // TDV : légumes TDV et gribiche ; duo, grenouilles, bar : 3 quarts.
  expect(await sideRow(page, 'Légumes TDV')).toEqual(['0', '0', '0', '9', '+9'])
  expect(await sideRow(page, 'Citron \\(quarts\\)')).toEqual(['0', '0', '0', '37', '+37'])
  // Rechercher.
  await page.getByRole('button', { name: /Historique · 1/ }).click()
  await top(page).locator('#search').fill('grenouilles')
  await expect(top(page).locator('#results article')).toHaveCount(1)
  await top(page).locator('#search').fill('quenelle')
  await expect(top(page).locator('#results')).toContainText('Aucun envoi trouvé')
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  // Annuler l'envoi : bon, stock et historique reviennent ensemble.
  await page.getByRole('button', { name: '↶ Annuler l’action' }).click()
  await expect(page.locator('[data-lane="reclames"] [data-order="V1"]')).toBeVisible()
  expect(await sideRow(page, 'Citron \\(quarts\\)')).toEqual(['0', '3', '3', '40', '+37'])
  await expect(page.locator('#last')).toContainText('Aucun bon envoyé')
})

test('recette 2 et 3 : remplacement sur une assiette, supplément table, écarts', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [10, 4, 0, 4, 2, 2, 0, 0], [3, 1])
  await openTable(page, '3', 1, false, '4')
  await dishes(page, [3, 3, 3, 3])
  // Une assiette : gratin remplacé par riz blanc.
  await top(page).getByRole('button', { name: /4 × Grenouilles/ }).click()
  const c = top(page)
  await expect(c.getByText('1 sur 4')).toBeVisible()
  await c.getByRole('button', { name: 'Remplacer' }).first().click()
  await c.getByRole('button', { name: 'Riz blanc', exact: true }).click()
  await expect(c.locator('[data-preview]')).toHaveText('Gratin → Riz blanc')
  await c.getByRole('button', { name: 'Appliquer' }).click()
  // Supplément table : 2 gribiches.
  await top(page).getByRole('button', { name: '＋ Supplément table' }).click()
  await top(page).getByRole('button', { name: '＋ Gribiche' }).click()
  await top(page).getByRole('button', { name: /Gribiche ×1/ }).click()
  await top(page).getByRole('button', { name: 'Appliquer' }).click()
  await expect(top(page).locator('#tot')).toHaveText('4 / 4 plats saisis ✓')
  await commit(page, 'En attente')
  await expect(card(page, 'V3')).toContainText('Gratin → Riz blanc')
  await expect(card(page, 'V3')).toContainText('Table · + 2 × Gribiche')
  expect(await sideRow(page, 'Gratins')).toEqual(['3', '0', '3', '10', '+7'])
  expect(await sideRow(page, 'Riz blanc')).toEqual(['1', '0', '1', '4', '+3'])
  expect(await sideRow(page, 'Citron \\(quarts\\)')).toEqual(['4', '0', '4', '13', '+9'])
  expect(await sideRow(page, 'Sauce gribiche')).toEqual(['2', '0', '2', '2', '0'])
  await expect(page.locator('#meta')).toHaveText('1 tables · 4 couverts · 4 plats · 0 réclamés')
  // Écarts : 9 gratins dus pour 10 en stock (+1), puis 7 (−2).
  await openTable(page, '5', 2, false, '6')
  await dishes(page, [7, 8, 9, 10, 7, 8])
  await commit(page, 'Direct')
  await expect(page.locator('[data-tile="0"] strong')).toHaveText('+1')
  await saveStock(page, [7, 4, 0, 4, 2, 2, 0, 0], [3, 1])
  await expect(page.locator('[data-tile="0"] strong')).toHaveText('−2')
  // Envoi : composition effective déduite, plancher zéro.
  await card(page, 'T5').getByRole('button', { name: 'Envoyé' }).click()
  expect(await sideRow(page, 'Gratins')).toEqual(['3', '0', '3', '1', '−2'])
  expect(await sideRow(page, 'Légumes')).toEqual(['0', '0', '0', '0', '0'])
})

test('recette 4 : quenelles en direct et en attente, 15 min, reprise après fermeture', async ({ page, context }) => {
  const asked = acceptDialogs(page)
  await page.clock.install({ time: new Date('2026-12-19T19:00:00') })
  await fresh(page)
  await saveStock(page, [10, 10, 10, 10, 10, 10, 10, 10], [10, 0])
  await createOrder(page, { num: '2', zone: 1, covers: '1', dishes: [0], how: 'Direct' })
  await expect(card(page, 'V2')).toContainText('Enfourner maintenant · 1 quenelle(s)')
  await createOrder(page, { num: '7', zone: 0, covers: '2', dishes: [0, 0] })
  const c = card(page, '7 int')
  await expect(c).toContainText('Quenelles · Surveiller les entrées')
  await c.getByRole('button', { name: 'Entrées envoyées' }).click()
  await expect(c).toContainText('Enfourner maintenant · 2 quenelle(s)')
  await pause(page)
  await c.getByRole('button', { name: 'Mis au four' }).click()
  await expect(c.getByRole('timer')).toContainText('Au four · 0 min')
  await pause(page)
  // Envoi possible avant 15 min sans minuteur.
  await card(page, 'V2').getByRole('button', { name: 'Envoyé' }).click()
  await expect(card(page, 'V2')).toHaveCount(0)
  // Modifier un autre plat garde le chrono.
  await page.clock.fastForward('06:00')
  await c.getByRole('button', { name: 'Modifier' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await dishes(page, [5])
  await commit(page, 'Enregistrer')
  await expect(c.getByRole('timer')).toContainText('Au four · 6 min')
  // Fermeture complète puis réouverture : le chrono continue.
  await page.close()
  const again = await context.newPage()
  const asked2 = acceptDialogs(again)
  await again.goto('/')
  await again.clock.fastForward('10:00')
  await expect(card(again, '7 int').getByRole('timer')).toHaveText('15 min minimum atteintes · Vérifier la cuisson')
  // Retirer une quenelle au four : confirmation explicite.
  await card(again, '7 int').getByRole('button', { name: 'Modifier' }).click()
  await top(again).getByRole('button', { name: 'Choisir les plats →' }).click()
  await top(again).getByRole('button', { name: '− Corriger' }).click()
  await top(again).locator('[data-dish="0"]').click()
  await commit(again, 'Enregistrer')
  expect(asked).toEqual([])
  expect(asked2.at(-1)).toContain('Le bon n’en comptera plus que 1')
  await expect(card(again, '7 int')).toContainText('1 × Quenelle')
})

test('quenelles au four : la modification prévient avant de changer la quantité', async ({ page }) => {
  const asked = acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [1, 1, 1, 1, 1, 1, 1, 1], [1, 0])
  await createOrder(page, { num: '4', zone: 2, covers: '2', dishes: [0, 0], how: 'Direct' })
  await card(page, 'T4').getByRole('button', { name: 'Mis au four' }).click()
  await pause(page)
  await card(page, 'T4').getByRole('button', { name: 'Modifier' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await dishes(page, [0])
  await commit(page, 'Enregistrer')
  expect(asked.at(-1)).toMatch(/2 quenelles au four depuis 0 min\. Avec 3 quenelles/)
  await expect(card(page, 'T4')).toContainText('Enfourner maintenant · 3 quenelle(s)')
  // Suppression d'un bon : confirmation sans déduction de stock.
  await card(page, 'T4').getByRole('button', { name: 'Modifier' }).click()
  await top(page).getByRole('button', { name: 'Supprimer le bon' }).click()
  expect(asked.at(-1)).toContain('Supprimer le bon T4 sans déduire de stock')
  await expect(card(page, 'T4')).toHaveCount(0)
})

test('doubles appuis : ni envoi involontaire, ni bon en double', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [5, 5, 5, 5, 5, 5, 5, 5], [5, 0])
  await openTable(page, '9', 0, false, '2')
  await dishes(page, [5, 5])
  await top(page).getByRole('button', { name: 'En attente' }).dblclick()
  await expect(page.locator('[data-order="9 int"]')).toHaveCount(1)
  await page.waitForTimeout(450)
  await card(page, '9 int').getByRole('button', { name: 'Réclamer' }).dblclick()
  await expect(page.locator('[data-lane="reclames"] [data-order="9 int"]')).toBeVisible()
  await expect(page.locator('#last')).toContainText('Aucun bon envoyé')
  await pause(page)
  await card(page, '9 int').getByRole('button', { name: 'Envoyé' }).dblclick()
  await expect(page.getByRole('button', { name: /Historique · 1/ })).toBeVisible()
  // Le second appui n'a rien annulé ni renvoyé.
  expect(await sideRow(page, 'Riz blanc')).toEqual(['0', '0', '0', '3', '+3'])
})

test('nouveau service et démo séparés : la démo est signalée, la remise à zéro vide tout', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [5, 5, 5, 5, 5, 5, 5, 5], [5, 0])
  await page.getByRole('button', { name: 'Exemple' }).click()
  await expect(page.getByText('Mode démo')).toBeVisible()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO · 3 tables/)
  await page.getByRole('button', { name: 'Nouveau service' }).click()
  await expect(top(page).getByRole('heading', { name: 'Stock disponible' })).toBeVisible()
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await expect(page.getByText('Mode démo')).toHaveCount(0)
  await expect(page.locator('#meta')).toHaveText('0 tables · 0 couverts · 0 plats · 0 réclamés')
  await expect(page.getByText('Stocks non saisis pour ce service.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Historique · 0/ })).toBeVisible()
})

test('recette 5 : 180 couverts puis réouverture hors ligne après fermeture complète', async ({ page, context }) => {
  acceptDialogs(page)
  await fresh(page)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await saveStock(page, [60, 60, 20, 60, 20, 20, 20, 20], [30, 0])
  // 30 tables de 6 couverts sur les trois zones, 6 plats chacune.
  for (let n = 1; n <= 30; n++) {
    await openTable(page, String(n), n % 3, false, '6')
    await dishes(page, [n % 11, (n + 1) % 11, (n + 2) % 11, (n + 3) % 11, (n + 4) % 11, (n + 5) % 11])
    await commit(page, n % 4 ? 'En attente' : 'Direct')
  }
  await expect(page.locator('#meta')).toHaveText('30 tables · 180 couverts · 180 plats · 42 réclamés')
  // Fermeture complète, coupure réseau, réouverture.
  await page.close()
  await context.setOffline(true)
  const again = await context.newPage()
  await again.goto('/')
  await expect(again.locator('#meta')).toHaveText('30 tables · 180 couverts · 180 plats · 42 réclamés')
  // Toujours utilisable hors ligne.
  acceptDialogs(again)
  await card(again, 'V1').getByRole('button', { name: 'Réclamer' }).click()
  await expect(again.locator('#meta')).toHaveText(/48 réclamés/)
  // Repli : la maquette V4 reste disponible hors ligne, à part.
  await again.goto('/v4/')
  await expect(again.locator('strong').first()).toHaveText('Poste chaud')
  await context.setOffline(false)
})

test.describe('écran allumé refusé par l’appareil', () => {
  test.use({ permissions: [] })
  test('affiche la consigne de verrouillage automatique', async ({ page }) => {
    await fresh(page)
    await expect(page.locator('[data-wake]')).toHaveAttribute('data-wake', 'off')
    await expect(page.getByText('régler le verrouillage automatique sur « Jamais »')).toBeVisible()
  })
})

test('deux fenêtres : une copie périmée ne peut pas écraser un envoi fait ailleurs', async ({ page, context }) => {
  acceptDialogs(page)
  await fresh(page)
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.getByRole('button', { name: 'Exemple' }).click()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO · 3 tables/)
  await page.waitForTimeout(450)

  const other = await context.newPage()
  acceptDialogs(other)
  await other.goto('/')
  await expect(other.locator('#meta')).toHaveText(/^DÉMO · 3 tables/)

  // A envoie « 3 int » : B est prévenu et bloqué avant de pouvoir agir.
  await card(page, '3 int').getByRole('button', { name: 'Envoyé' }).click()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO · 2 tables/)
  await expect(other.locator('[data-stale]')).toBeVisible()
  await card(other, 'T4').getByRole('button', { name: 'Réclamer' }).click()
  await expect(other.locator('#meta')).toHaveText(/^DÉMO · 3 tables/)

  // Après rechargement, B voit l'envoi et peut reprendre ; A garde son envoi.
  await other.locator('[data-stale]').getByRole('button', { name: 'Recharger le service' }).click()
  await expect(other.locator('[data-stale]')).toHaveCount(0)
  await expect(other.locator('#meta')).toHaveText(/^DÉMO · 2 tables/)
  await other.close()
  await page.reload()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO · 2 tables/)
  await expect(page.getByRole('button', { name: /Historique · 1/ })).toBeVisible()
})
