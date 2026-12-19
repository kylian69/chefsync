import { expect, test } from '@playwright/test'
import { acceptDialogs, card, createOrder, fresh, pause, saveStock, top } from './helpers'

const shots = process.env.SHOTS

test('clore le service : historique, statistiques, export, conservé après rechargement', async ({ page }, info) => {
  acceptDialogs(page)
  await fresh(page)
  await saveStock(page, [30, 30, 30, 30, 30, 30, 30, 30], [10, 0])
  await createOrder(page, { num: '4', zone: 0, covers: '4', dishes: [2, 2, 6, 6], how: 'Direct' })
  await createOrder(page, { num: '7', zone: 2, covers: '2', dishes: [5, 5] })
  await card(page, '4 int').getByRole('button', { name: /Envoyé/ }).click()
  await pause(page)

  // Le service en cours a déjà ses statistiques.
  await page.getByRole('button', { name: 'Services et stats' }).click()
  await expect(top(page).locator('[data-stat="Couverts"] strong')).toHaveText('4')
  await expect(top(page).getByRole('table', { name: 'Plats envoyés' })).toContainText('Duo')
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-stats-service.png` })
  await top(page).getByRole('button', { name: 'Fermer' }).first().click()
  await page.waitForTimeout(450)

  await page.getByRole('button', { name: 'Clore le service' }).click()
  const d = top(page)
  await expect(d).toContainText('1 bon envoyé · 4 couverts')
  await expect(d.getByRole('alert')).toContainText('1 bon pas encore envoyé')
  await d.locator('#next-date').fill('2026-12-20')
  await d.getByRole('button', { name: 'Soir', exact: true }).click()
  await d.getByRole('button', { name: 'Clore et commencer 20/12 Soir' }).click()
  await expect(top(page).getByRole('heading', { name: 'Stock disponible' })).toBeVisible()
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await expect(page.locator('#slot')).toHaveText('20/12 Soir')
  await expect(page.locator('#meta')).toHaveText('0 tables · 0 couverts · 0 plats · 0 réclamés')
  await expect(page.getByRole('button', { name: 'Nouveau service' })).toBeVisible() // service vide : rien à clore
  await expect(page.getByRole('button', { name: '↶ Annuler l’action' })).toBeDisabled()

  // Conservé après rechargement.
  await page.reload()
  await expect(page.locator('#slot')).toHaveText('20/12 Soir')
  await top(page).getByRole('button', { name: 'Fermer' }).click() // stocks du nouveau service, demandés à l'ouverture
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Services et stats' }).click()
  await top(page).getByRole('button', { name: 'Historique · 1' }).click()
  await expect(top(page).locator('[data-stat="Couverts"] strong')).toHaveText('4')
  await expect(top(page).locator('[data-stat="Services"] strong')).toHaveText('1')
  await expect(top(page).getByRole('table', { name: 'Prévision' })).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-stats-historique.png` })
  const download = page.waitForEvent('download')
  // Filtre sur l'autre créneau (le service clos a celui de son ouverture) : l'export prend quand
  // même tout l'historique, relu au moment du clic.
  const other = (await page.evaluate(() => new Date().getHours())) < 16 ? 'Soir' : 'Midi'
  await top(page).getByRole('group', { name: 'Filtres' }).getByRole('button', { name: other, exact: true }).click()
  await expect(top(page).locator('[data-empty]')).toBeVisible()
  await top(page).getByRole('button', { name: 'Exporter tout l’historique (fichier)' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^chefsync-historique-\d{4}-\d{2}-\d{2}\.json$/)
  const json = JSON.parse(await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8'))
  expect(json.services).toHaveLength(1)
  expect(json.services[0].sent[0].id).toBe('4 int')
  await expect(top(page).locator('[data-exported]')).toHaveText('1 service exporté, midi et soir, sans filtre.')
  await top(page).getByRole('button', { name: 'Midi et soir' }).click()

  await top(page).locator('[data-record]').first().click()
  await expect(top(page).getByText(/1 bon non envoyé à la clôture/)).toBeVisible()
  await top(page).getByText('Bons envoyés · 1').click()
  await expect(top(page).locator('article')).toContainText('4 int')
  await top(page).getByRole('button', { name: 'Retirer de l’historique' }).click()
  await expect(top(page).getByRole('button', { name: 'Historique · 0' })).toBeVisible()
})

test('coup de feu : statistiques du service en cours, jamais gardé dans l’historique', async ({ page }, info) => {
  acceptDialogs(page)
  await fresh(page)
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Coup de feu' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Services et stats' }).click()
  await expect(top(page).getByText('DÉMO · non gardé')).toBeVisible()
  await expect(top(page).locator('[data-stat="Couverts"] strong')).toHaveText('45')
  await expect(top(page).getByRole('table', { name: 'Rythme des envois' })).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-stats-rush.png`, fullPage: false })
  await top(page).getByRole('button', { name: 'Fermer' }).first().click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Nouveau service' }).click()
  await top(page).getByRole('button', { name: /^Commencer / }).click()
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Services et stats' }).click()
  await top(page).getByRole('button', { name: 'Historique · 0' }).click()
  await expect(top(page).locator('[data-empty]')).toBeVisible()
})
