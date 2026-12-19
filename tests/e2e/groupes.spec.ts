import { expect, test } from '@playwright/test'
import { acceptDialogs, card, createOrder, fresh, pause, saveStock, sideRow, top } from './helpers'

const shots = process.env.SHOTS
const claimedIds = (page: import('@playwright/test').Page) => page.locator('[data-lane="reclames"] [data-order]').evaluateAll((els) => els.map((e) => e.getAttribute('data-order')))

test('réclamés : du plus ancien au plus récent, dans l’ordre de réclamation', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [30, 30, 30, 30, 30, 30, 30, 30], [10, 0])
  await createOrder(page, { num: '1', zone: 0, covers: '2', dishes: [5, 5] })
  await createOrder(page, { num: '2', zone: 0, covers: '2', dishes: [6, 6] })
  await createOrder(page, { num: '3', zone: 0, covers: '2', dishes: [1, 1] })
  // Réclamés dans le désordre de la saisie : 3, puis 1, puis 2.
  for (const id of ['3 int', '1 int', '2 int']) {
    await card(page, id).getByRole('button', { name: 'Réclamer' }).click()
    await pause(page)
  }
  expect(await claimedIds(page)).toEqual(['3 int', '1 int', '2 int'])
})

test('groupe : saisi avant le service, compté dans les écarts, réclamé puis envoyé en une fois', async ({ page }, info) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [30, 30, 30, 30, 30, 30, 30, 30], [10, 0])
  await page.getByRole('contentinfo').getByRole('button', { name: '＋ Groupe' }).click()
  const d = top(page)
  await expect(d.locator('#gname')).toBeFocused()
  await d.locator('#gname').fill('Anniversaire Durand')
  await d.locator('#gat').fill('20:30')
  await d.getByRole('button', { name: '+10' }).click()
  await d.getByRole('button', { name: '+10' }).click()
  await d.locator('#gq0').fill('8') // 8 quenelles
  await d.getByRole('button', { name: '＋ Plat spécial' }).click()
  await d.getByRole('button', { name: 'Nouveau plat spécial…' }).click()
  await d.locator('#sname').fill('Suprême de pintade')
  await d.getByRole('button', { name: 'Gratins : 1 de plus' }).click()
  await d.getByRole('button', { name: 'Légumes : 1 de plus', exact: true }).click()
  await d.getByRole('button', { name: 'Enregistrer et ajouter' }).click()
  await expect(d.locator('[data-special-row="Suprême de pintade"] input')).toHaveValue('12') // couverts restants
  await expect(d.locator('#gtot')).toContainText('20 assiettes / 20 couverts')
  await expect(d.locator('#gtot')).toContainText('12 Gratin · 8 Riz quenelle · 12 Légumes')
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-groupe-saisie.png` })
  await d.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.waitForTimeout(450)

  // Section à part, pas dans « En attente » ; garnitures déjà comptées.
  const g = page.locator('[data-lane="groupes"] [data-order="Anniversaire Durand"]')
  await expect(g).toContainText('Groupe · prévu 20:30')
  await expect(g.locator('[data-special="Suprême de pintade"]')).toContainText('12 × Suprême de pintade')
  await expect(page.locator('[data-lane="attente"] [data-order]')).toHaveCount(0)
  expect(await sideRow(page, 'Gratins')).toEqual(['12', '0', '12', '30', '+18'])
  await expect(page.locator('[data-table="Plats à envoyer"]')).toContainText('Suprême de pintade')
  await expect(page.locator('#meta')).toHaveText('1 tables · 20 couverts · 20 plats · 0 réclamés')
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-groupe-tableau.png` })

  await g.getByRole('button', { name: 'Réclamer' }).click()
  await pause(page)
  await expect(page.locator('[data-lane="groupes"]')).toHaveCount(0)
  const claimed = card(page, 'Anniversaire Durand')
  await expect(claimed.locator('..')).toHaveAttribute('data-lane', 'reclames')
  // Réclamé : quenelles à enfourner tout de suite, comme pour une table.
  await expect(claimed).toContainText('Enfourner maintenant · 8 quenelle(s)')
  await claimed.getByRole('button', { name: 'Mis au four' }).click()
  await pause(page)
  await claimed.getByRole('button', { name: 'Envoyé' }).click()
  await pause(page)
  await expect(page.locator('[data-order]')).toHaveCount(0)
  expect(await sideRow(page, 'Gratins')).toEqual(['0', '0', '0', '18', '+18'])
  await page.getByRole('button', { name: /Historique · 1/ }).click()
  await expect(top(page).locator('article')).toContainText('Groupe')
  await expect(top(page).locator('article')).toContainText('12 × Suprême de pintade')
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)

  // Plat spécial enregistré : proposé au groupe suivant, même après rechargement.
  await page.reload()
  await page.getByRole('contentinfo').getByRole('button', { name: '＋ Groupe' }).click()
  await top(page).getByRole('button', { name: '＋ Plat spécial' }).click()
  await top(page).getByRole('button', { name: 'Suprême de pintade', exact: true }).click()
  await expect(top(page).locator('[data-special-row="Suprême de pintade"]')).toBeVisible()
})

test('groupe : nom obligatoire et unique, modification depuis le bon', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('contentinfo').getByRole('button', { name: '＋ Groupe' }).click()
  await top(page).getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(top(page).getByRole('alert')).toHaveText('Donne un nom au groupe.')
  await top(page).locator('#gname').fill('Séminaire')
  await top(page).getByRole('button', { name: '+10' }).click()
  await top(page).locator('#gq5').fill('10')
  await top(page).getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.waitForTimeout(450)
  await page.getByRole('contentinfo').getByRole('button', { name: '＋ Groupe' }).click()
  await top(page).locator('#gname').fill('séminaire')
  await top(page).getByRole('button', { name: '+10' }).click()
  await top(page).locator('#gq5').fill('10')
  await top(page).getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(top(page).getByRole('alert')).toHaveText('Un bon est déjà en cours sous le nom « séminaire ».')
  await top(page).getByRole('button', { name: 'Annuler' }).click()
  await page.waitForTimeout(450)
  await card(page, 'Séminaire').getByRole('button', { name: 'Modifier' }).click()
  await expect(top(page).getByRole('heading', { name: 'Modifier le groupe' })).toBeVisible()
  await top(page).locator('#gq5').fill('12')
  await top(page).getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.waitForTimeout(450)
  await expect(card(page, 'Séminaire')).toContainText('12 × Volaille')
})

test('session Access expirée : « Se reconnecter » apparaît et passe par le réseau, pas par le cache', async ({ page }) => {
  acceptDialogs(page)
  await fresh(page)
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect(page.locator('[data-reconnect]')).toHaveCount(0)
  // Access sans session : le service worker est remplacé par une redirection vers sa page de connexion.
  await page.route('**/sw.js', (r) => r.fulfill({ status: 302, headers: { location: 'https://exemple.cloudflareaccess.com/cdn-cgi/access/login' } }))
  await page.route('**/connexion', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Connexion Access</h1>' }))
  await page.reload()
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await expect(page.locator('[data-reconnect]')).toBeVisible()
  await page.locator('[data-reconnect]').click()
  await expect(page.getByRole('heading', { name: 'Connexion Access' })).toBeVisible() // réseau, pas l'application en cache
})
