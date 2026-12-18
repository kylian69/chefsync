import { expect, test } from '@playwright/test'
import { acceptDialogs, card, createOrder, fresh, pause, saveStock } from './helpers'

// Coup de feu : 25 bons, 100 couverts, saisis par l'écran avec un processeur ralenti ×4
// (ordre de grandeur d'un téléphone). Mesure la réactivité et la longueur de l'écran.
// SHOTS=<dossier> enregistre des captures (déplié, portrait, paysage).
const shots = process.env.SHOTS
const COVERS = [2, 4, 6, 3, 5] // 20 couverts tous les 5 bons → 100 pour 25 bons
const ZONES = 3

test('coup de feu : 25 bons, 100 couverts, réactivité et lisibilité @charge', async ({ page }, info) => {
  test.skip(info.project.name !== 'deplie')
  test.setTimeout(300_000)
  acceptDialogs(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await fresh(page)
  await saveStock(page, [200, 200, 200, 200, 200, 200, 200, 200], [60, 0])

  const create: number[] = []
  for (let k = 0; k < 25; k++) {
    const covers = COVERS[k % 5]
    const dishes = Array.from({ length: covers }, (_, j) => (k * 7 + j * 3) % 11)
    const t0 = Date.now()
    await createOrder(page, {
      num: String(k + 1),
      zone: k % ZONES,
      covers: String(covers),
      dishes,
      how: k % 4 === 0 ? 'Direct' : 'En attente',
      note: k % 6 === 0 ? 'sans sauce, allergie fruits à coque' : undefined,
    })
    create.push(Date.now() - t0 - 450) // sans la pause de protection du test
  }
  await expect(page.locator('#meta')).toHaveText(/^25 tables · 100 couverts · 100 plats/)

  // Réactivité : appui → écran à jour (inclut le pilotage du test, donc majorée).
  const ids = await page.locator('[data-lane="attente"] [data-order]').evaluateAll((els) => els.map((e) => e.getAttribute('data-order')!))
  const claim: number[] = []
  for (const id of ids.slice(0, 8)) {
    const t0 = Date.now()
    await card(page, id).getByRole('button', { name: 'Réclamer' }).click()
    await expect(page.locator(`[data-lane="reclames"] [data-order="${id}"]`)).toBeVisible()
    claim.push(Date.now() - t0)
    await pause(page)
  }
  const send: number[] = []
  for (const id of ids.slice(0, 5)) {
    const before = await page.locator('[data-order]').count()
    const t0 = Date.now()
    await card(page, id).getByRole('button', { name: 'Envoyé' }).click()
    await expect(page.locator('[data-order]')).toHaveCount(before - 1)
    send.push(Date.now() - t0)
    await pause(page)
  }
  const t0 = Date.now()
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await expect(page.locator('dialog[open] #num')).toBeVisible()
  const openDialog = Date.now() - t0
  await page.locator('dialog[open]').getByRole('button', { name: 'Fermer' }).click()

  // Reprise après fermeture : temps jusqu'à l'affichage des 20 bons restants.
  const r0 = Date.now()
  await page.reload()
  await expect(page.locator('#meta')).toHaveText(/^20 tables/)
  const reopen = Date.now() - r0

  const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight)
  const firstWaiting = await page.locator('[data-lane="attente"]').evaluate((e) => e.getBoundingClientRect().top / window.innerHeight)
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
  const report = {
    'saisie d’un bon (ms, médiane / max)': [med(create), Math.max(...create)],
    'réclamer (ms, médiane / max)': [med(claim), Math.max(...claim)],
    'envoyer (ms, médiane / max)': [med(send), Math.max(...send)],
    'ouverture « Nouveau bon » (ms)': openDialog,
    'réouverture complète (ms)': reopen,
    'hauteur de page (écrans)': +screens.toFixed(1),
    'début de la file « en attente » (écrans)': +firstWaiting.toFixed(1),
  }
  console.log('CHARGE', JSON.stringify(report))
  await info.attach('mesures', { body: JSON.stringify(report, null, 2), contentType: 'application/json' })

  // Seuils larges (machine de test ralentie) : on veut surtout éviter une régression nette.
  expect(med(claim)).toBeLessThan(1500)
  expect(med(send)).toBeLessThan(1500)
  expect(reopen).toBeLessThan(8000)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  if (shots) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    for (const [name, w, h] of [
      ['deplie', 820, 1000],
      ['portrait', 390, 664],
      ['paysage', 844, 390],
    ] as const) {
      await page.setViewportSize({ width: w, height: h })
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(200)
      await page.screenshot({ path: `${shots}/charge-${name}-haut.png` })
      await page.screenshot({ path: `${shots}/charge-${name}-page.png`, fullPage: true })
    }
  }
})
