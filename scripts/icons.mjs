// Génère les icônes PNG de la PWA à partir de public/icons/icon.svg (Chromium de Playwright).
// Usage : node scripts/icons.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const dir = resolve(import.meta.dirname, '../public/icons')
const svg = readFileSync(resolve(dir, 'icon.svg'), 'utf8')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const page = await browser.newPage()
const shots = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0],
  // Masquable : marge de sécurité de 10 % autour du motif.
  ['icon-maskable-512.png', 512, 0.1],
]
for (const [name, size, pad] of shots) {
  await page.setViewportSize({ width: size, height: size })
  const inner = Math.round(size * (1 - 2 * pad))
  await page.setContent(
    `<body style="margin:0;background:#0d1416;display:grid;place-items:center;height:${size}px">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg', '<svg width="100%" height="100%"')}</div></body>`,
  )
  await page.screenshot({ path: resolve(dir, name), omitBackground: false })
}
await browser.close()
console.log('Icônes générées dans', dir)
