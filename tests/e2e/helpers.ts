import { expect, type Page } from '@playwright/test'

/** Délai entre deux appuis sur le même bon (protection contre les doubles appuis). */
export const pause = (page: Page) => page.waitForTimeout(750)
export const top = (page: Page) => page.locator('dialog[open]').last()
export const card = (page: Page, id: string) => page.locator(`[data-order="${id}"]`)

/** Accepte toutes les confirmations et garde leurs messages. */
export function acceptDialogs(page: Page): string[] {
  const seen: string[] = []
  page.on('dialog', (d) => {
    seen.push(d.message())
    void d.accept()
  })
  return seen
}

export async function fresh(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Stock disponible' })).toBeVisible()
}

export async function saveStock(page: Page, values: number[], lemons: [number, number]) {
  if (!(await top(page).getByRole('heading', { name: 'Stock disponible' }).isVisible())) {
    await page.getByRole('button', { name: 'Stocks', exact: true }).click()
  }
  const d = top(page)
  const ids = [0, 1, 2, 4, 5, 3, 6, 7]
  await d.locator('summary').click()
  for (const i of ids) await d.locator('#s' + i).fill(String(values[i] ?? 0))
  await d.locator('#whole').fill(String(lemons[0]))
  await d.locator('#extra').selectOption(String(lemons[1]))
  await d.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.waitForTimeout(450)
}

const ZONES = ['Intérieur', 'Véranda', 'Terrasse']

/** Étape 1 du nouveau bon. */
export async function openTable(page: Page, num: string, zone: number, bis: boolean, covers: string) {
  await page.getByRole('button', { name: '＋ Nouveau bon' }).click()
  const d = top(page)
  await d.locator('#num').fill(num)
  if (bis) await d.getByRole('button', { name: 'Bis' }).click()
  await d.getByRole('button', { name: ZONES[zone] }).click()
  await d.locator('#covers').fill(covers)
  await d.getByRole('button', { name: 'Choisir les plats →' }).click()
}

export async function dishes(page: Page, list: number[]) {
  for (const i of list) await top(page).locator(`[data-dish="${i}"]`).click()
}

export async function commit(page: Page, how: 'Direct' | 'En attente' | 'Enregistrer') {
  await top(page).getByRole('button', { name: how, exact: true }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.waitForTimeout(450)
}

export async function createOrder(
  page: Page,
  o: { num: string; zone: number; bis?: boolean; covers: string; dishes: number[]; how?: 'Direct' | 'En attente'; note?: string },
) {
  await openTable(page, o.num, o.zone, !!o.bis, o.covers)
  await dishes(page, o.dishes)
  if (o.note) {
    await top(page).locator('summary').click()
    await top(page).locator('#note').fill(o.note)
  }
  await commit(page, o.how ?? 'En attente')
}

/** Ligne du tableau Garnitures : [Att., Récl., Total, Stock, Écart]. */
export async function sideRow(page: Page, name: string) {
  const row = page.locator('[data-table="Garnitures"] tr', { has: page.locator('td', { hasText: new RegExp('^' + name + '$') }) })
  return (await row.locator('td').allInnerTexts()).slice(1)
}
