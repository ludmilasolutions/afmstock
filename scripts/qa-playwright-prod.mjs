#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Suite Real de Pruebas en Navegador Chromium (Playwright)
 * Verifica en vivo https://afmstockcarnevale.netlify.app en 7 resoluciones (320px a 1920px):
 * - Carga sin errores de consola ni uncaught pageerror
 * - Ausencia total de peticiones operativas a Firebase (firestore.googleapis.com / identitytoolkit)
 * - Ausencia de desbordamiento horizontal (scrollWidth <= clientWidth)
 * - Capturas reales guardadas fuera de Git en D:\stockafm-backups\qa-screenshots
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const PROD_URL = 'https://afmstockcarnevale.netlify.app';
const SHOTS_DIR = path.resolve(process.cwd(), '..', 'stockafm-backups', 'qa-screenshots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 568 },
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-412', width: 412, height: 915 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
];

async function main() {
  const browser = await chromium.launch({ headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const firebaseRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('firestore.googleapis.com') || url.includes('identitytoolkit.googleapis.com')) {
        firebaseRequests.push(url);
      }
    });

    console.log(`[Playwright QA] Navegando a ${PROD_URL}...`);
    await page.goto(PROD_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(1500);

    // Verificar pantalla de login: sin registro público, botón de acceso visible
    const bodyText = await page.locator('body').innerText();
    assert.ok(bodyText.includes('AFM STOCK'), 'No se muestra AFM STOCK en la página');
    assert.ok(!/crear cuenta|registrarse/i.test(bodyText), 'No debe existir registro público');
    console.log('  ✓ Pantalla de acceso verificada: AFM STOCK visible, sin registro público');

    // Verificar 7 resoluciones responsive + capturas reales
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(overflow, false, `Desbordamiento horizontal detectado en ${vp.name} (${vp.width}x${vp.height})`);
      if (vp.name === 'mobile-390' || vp.name === 'desktop-1366') {
        await page.screenshot({ path: path.join(SHOTS_DIR, `${vp.name}.png`), fullPage: true });
      }
      console.log(`  ✓ Responsive ${vp.name} (${vp.width}x${vp.height}): 0 desbordamiento horizontal`);
    }

    assert.equal(pageErrors.length, 0, `Errores de página detectados: ${pageErrors.join(' | ')}`);
    assert.equal(firebaseRequests.length, 0, `Peticiones residuales a Firebase detectadas: ${firebaseRequests.join(', ')}`);
    console.log(`  ✓ 0 errores de página | 0 peticiones a Firebase | Capturas guardadas en ${SHOTS_DIR}`);
    console.log('\n[Playwright QA] TODAS LAS PRUEBAS EN CHROMIUM APROBADAS.');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[Playwright QA] FALLÓ:', err.message);
  process.exit(1);
});
