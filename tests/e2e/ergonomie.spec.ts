import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, card, fresh, pause, top } from './helpers'

// Retours de Kylian après l'essai du coup de feu (2026-12-18).

async function rush(page: Page) {
  acceptDialogs(page)
  await fresh(page)
  await top(page).getByRole('button', { name: 'Fermer' }).click()
  await page.waitForTimeout(450)
  await page.getByRole('button', { name: 'Coup de feu' }).click()
  await expect(page.locator('#meta')).toHaveText(/^DÉMO · 25 tables · 100 couverts/)
  await page.waitForTimeout(450)
}

/** Bons réclamés entièrement visibles entre l'en-tête et la barre du bas, page en haut. */
const visibleClaimed = (page: Page) =>
  page.evaluate(() => {
    window.scrollTo(0, 0)
    const top = document.querySelector('header')!.getBoundingClientRect().bottom
    const bottom = document.querySelector('nav[aria-label="Actions"]')!.getBoundingClientRect().top
    return [...document.querySelectorAll('[data-lane="reclames"] [data-order]')].filter((e) => {
      const r = e.getBoundingClientRect()
      return r.top >= top - 1 && r.bottom <= bottom + 1
    }).length
  })

test('coup de feu : au moins 3 bons réclamés visibles, déplié portrait et paysage, fermé portrait', async ({ page }) => {
  await rush(page)
  // Tailles utiles du téléphone de Kylian (barre d'état et barre d'accueil déduites), puis fermé.
  for (const [w, h] of [
    [703, 907],
    [940, 682],
    [820, 1000],
    [390, 760],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(100)
    expect(await visibleClaimed(page), `${w}×${h}`).toBeGreaterThanOrEqual(3)
  }
})

test('heures sur les bons : saisie, réclamation (attente), entrées, four, envoi', async ({ page }) => {
  await rush(page)
  await expect(card(page, '1 int')).toContainText(/récl\. \d\d:\d\d · \d+ min/)
  await expect(card(page, '1 int')).toContainText(/4 couv\. · \d\d:\d\d/)
  await expect(card(page, '1 int')).toContainText(/four \d\d:\d\d/)
  await expect(card(page, 'V9')).toContainText(/entrées \d\d:\d\d/)
  await card(page, 'T9').getByRole('button', { name: 'Réclamer' }).click()
  await expect(card(page, 'T9')).toContainText(/récl\. \d\d:\d\d · 0 min/)
  await pause(page)
  await card(page, 'T9').getByRole('button', { name: 'Envoyé' }).click()
  await page.waitForTimeout(450)
  await page.locator('#last').click()
  await expect(top(page)).toContainText(/saisi \d\d:\d\d · réclamé \d\d:\d\d · attente 0 min/)
})

test('nouveau bon : numéro prêt à taper, couverts −1 / +2, fermeture en touchant à côté', async ({ page }) => {
  await rush(page)
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await expect(top(page).locator('#num')).toBeFocused()
  await page.keyboard.type('42')
  await expect(top(page).locator('#num')).toHaveValue('42')
  const plus = top(page).getByRole('button', { name: '2 couverts de plus' })
  const minus = top(page).getByRole('button', { name: '1 couvert de moins' })
  await plus.click()
  await plus.click()
  await minus.click()
  await expect(top(page).locator('#covers')).toHaveValue('3')
  await minus.click()
  await minus.click()
  await minus.click()
  await expect(top(page).locator('#covers')).toHaveValue('1')
  await top(page).locator('#covers').fill('7') // saisie au clavier toujours possible
  await expect(top(page).locator('#covers')).toHaveValue('7')

  // Appui à côté de la fenêtre (fond assombri) : elle se ferme.
  await page.mouse.click(5, page.viewportSize()!.height - 5)
  await expect(page.locator('dialog[open]')).toHaveCount(0)

  // Bon commencé (plats saisis) : on demande avant d'abandonner.
  await page.waitForTimeout(450)
  const seen: string[] = []
  page.on('dialog', (d) => seen.push(d.message()))
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await page.keyboard.type('43')
  await top(page).getByRole('button', { name: 'Intérieur' }).click()
  await top(page).getByRole('button', { name: '2 couverts de plus' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await top(page).locator('[data-dish="0"]').click()
  await page.mouse.click(5, page.viewportSize()!.height - 5)
  expect(seen.at(-1)).toBe('Abandonner ce bon ?')
  await expect(page.locator('dialog[open]')).toHaveCount(0)

  // Supplément : même fermeture.
  await page.waitForTimeout(450)
  await card(page, 'V2').getByRole('button', { name: '＋ Suppl.' }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await page.mouse.click(5, page.viewportSize()!.height - 5)
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})

test('« − Corriger » ne déplace ni la grille des plats ni les boutons', async ({ page }) => {
  await rush(page)
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await page.keyboard.type('44')
  await top(page).getByRole('button', { name: 'Terrasse' }).click()
  await top(page).getByRole('button', { name: '2 couverts de plus' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  const grid = top(page).locator('#grid')
  const before = await grid.boundingBox()
  for (const i of [0, 3, 6, 9]) {
    await top(page).locator(`[data-dish="${i}"]`).click()
    expect((await grid.boundingBox())!.y).toBe(before!.y) // ajouter un plat ne la déplace pas
  }
  const fix = top(page).getByRole('button', { name: '− Corriger' })
  const footer = await top(page).getByRole('button', { name: 'En attente' }).boundingBox()
  await fix.click()
  expect((await grid.boundingBox())!.y).toBe(before!.y)
  expect((await top(page).getByRole('button', { name: 'En attente' }).boundingBox())!.y).toBe(footer!.y)
  await top(page).locator('[data-dish="3"]').click()
  expect((await grid.boundingBox())!.y).toBe(before!.y)
  await expect(top(page).locator('#tot')).toHaveText(/^3 \/ 2/)
})

test('après « En attente », aucun champ ne garde le focus (le clavier ne se rouvre pas)', async ({ page }) => {
  await rush(page)
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await page.keyboard.type('45')
  await top(page).getByRole('button', { name: 'Véranda' }).click()
  await top(page).getByRole('button', { name: '2 couverts de plus' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await top(page).locator('[data-dish="2"]').click()
  await top(page).locator('[data-dish="5"]').click()
  await top(page).getByRole('button', { name: 'En attente', exact: true }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  const focused = await page.evaluate(() => document.activeElement?.tagName)
  expect(['BODY', 'BUTTON']).toContain(focused)
})

test('recherche : un numéro vise la table, un mot cherche plats et notes', async ({ page }) => {
  await rush(page)
  await page.getByRole('button', { name: 'Rechercher un bon' }).click()
  await expect(page.locator('#find')).toBeFocused()
  await page.keyboard.type('9')
  await expect(page.locator('[data-order]')).toHaveCount(4) // 9 bis int, T9, V9, V9 bis
  await expect(page.locator('[data-found]')).toContainText('pour « 9 »')
  await page.locator('#find').fill('anniversaire')
  await expect(page.locator('[data-order]')).toHaveCount(1)
  await expect(card(page, 'V8')).toBeVisible()
  await page.locator('#find').fill('Truffée BC')
  expect(await page.locator('[data-order]').count()).toBeGreaterThan(1)
  await page.getByRole('button', { name: '✕ Effacer' }).click()
  await expect(page.locator('[data-order]')).toHaveCount(25)
  // Recherche active, puis autre service : la recherche est vidée et fermée.
  await page.getByRole('button', { name: 'Rechercher un bon' }).click()
  await page.locator('#find').fill('999')
  await expect(page.locator('[data-order]')).toHaveCount(0)
  await page.locator('#find').blur()
  await page.getByRole('button', { name: 'Coup de feu' }).click()
  await expect(page.locator('#find')).toHaveCount(0)
  await expect(page.locator('[data-order]')).toHaveCount(25)
})

test('doublon de table : refusé, avec « Ouvrir le bon » ou « En faire un bis »', async ({ page }) => {
  await rush(page)
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  await page.keyboard.type('14')
  await top(page).getByRole('button', { name: 'Intérieur' }).click()
  await top(page).getByRole('button', { name: '2 couverts de plus' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await expect(top(page).getByRole('alert').first()).toContainText('Un bon est déjà en cours pour 14 int')
  await expect(top(page).locator('[data-step="1"]')).toBeVisible()
  await top(page).getByRole('button', { name: 'En faire un bis' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await expect(top(page).locator('[data-step="2"]')).toContainText('14 bis int')
  await top(page).getByRole('button', { name: '← Table' }).click()
  await top(page).getByRole('button', { name: 'Bis', exact: true }).click()
  // Doublon détecté puis table changée à la main : l'ancien message et « Ouvrir le bon » disparaissent.
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await expect(top(page).locator('[data-dup]')).toBeVisible()
  await top(page).getByRole('button', { name: 'Bis', exact: true }).click()
  await expect(top(page).locator('[data-dup]')).toHaveCount(0)
  await expect(top(page).getByRole('alert').first()).toHaveText('')
  await top(page).getByRole('button', { name: 'Bis', exact: true }).click()
  await top(page).getByRole('button', { name: 'Terrasse' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await expect(top(page).locator('[data-dup]')).toHaveCount(0) // T14 est libre
  await expect(top(page).locator('[data-step="2"]')).toContainText('T14')
  await top(page).getByRole('button', { name: '← Table' }).click()
  await top(page).getByRole('button', { name: 'Intérieur' }).click()
  await top(page).getByRole('button', { name: 'Choisir les plats →' }).click()
  await top(page).getByRole('button', { name: 'Ouvrir le bon 14 int' }).click()
  await expect(top(page).getByRole('heading', { name: 'Modifier le bon' })).toBeVisible()
  await expect(top(page).locator('#num')).toHaveValue('14')
})
