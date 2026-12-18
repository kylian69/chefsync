import { expect, test } from '@playwright/test'
import { acceptDialogs, card, top } from './helpers'

// Affichage tactile : aucun débordement horizontal, cibles tactiles suffisantes, notes longues.
// SHOTS=<dossier> enregistre des captures pour un contrôle visuel.
const shots = process.env.SHOTS

test('écran de service lisible et tactile @affichage', async ({ page }, info) => {
  acceptDialogs(page)
  await page.goto('/')
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450) // l'écran ignore les appuis 0,4 s après une fermeture
  await page.getByRole('button', { name: 'Exemple' }).click()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO/)
  // Note longue sans espace : elle doit passer à la ligne.
  await card(page, 'T4').getByRole('button', { name: 'Modifier' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await top(page).locator('summary').click()
  await top(page).locator('#note').fill('Allergie'.repeat(30) + ' · ' + 'sans crème, sauce à part, '.repeat(8))
  await top(page).getByRole('button', { name: 'Enregistrer' }).click()
  await page.waitForTimeout(500)

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('main button, header button')]
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width && (r.height < 36 || r.width < 36)).length,
  )
  expect(small).toBe(0)
  // Aucun bouton ne dépasse de son bon (bouton d'envoi coupé en portrait).
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('article button')].filter((b) => {
      const r = b.getBoundingClientRect()
      const a = b.closest('article')!.getBoundingClientRect()
      return r.right > a.right + 1 || r.left < a.left - 1
    }).length,
  )
  expect(clipped).toBe(0)
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-service.png`, fullPage: true })
  // « Nouveau bon » en bas, entièrement visible ; en bas de page, rien n'est caché sous la barre.
  const vp = page.viewportSize()!
  const add = await page.getByRole('button', { name: '＋ Nouveau bon' }).boundingBox()
  expect(add!.y + add!.height).toBeLessThanOrEqual(vp.height)
  expect(add!.y).toBeGreaterThan(vp.height / 2)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const bar = await page.getByRole('navigation', { name: 'Actions' }).boundingBox()
  const last = await page.getByRole('button', { name: /^(Nouveau service|Clore le service)$/ }).boundingBox()
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y)
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-bas.png` })

  await card(page, 'T4').getByRole('button', { name: '＋ Suppl.' }).click()
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-garniture.png` })
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await top(page).locator('#num').fill('12')
  await top(page).getByRole('button', { name: 'Terrasse' }).click()
  await top(page).locator('#covers').fill('4')
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  for (const i of [0, 3, 3, 9]) await top(page).locator(`[data-dish="${i}"]`).click()
  const dialogOverflow = await top(page).evaluate((d) => d.scrollWidth - d.clientWidth)
  expect(dialogOverflow).toBeLessThanOrEqual(0)
  // La grille des plats tient entièrement à l'écran.
  const grid = await top(page).locator('#grid').boundingBox()
  const vh = page.viewportSize()!.height
  if (vh > 500) expect(grid!.y + grid!.height).toBeLessThanOrEqual(vh)
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-saisie.png` })
})
