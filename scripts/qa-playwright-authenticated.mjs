#!/usr/bin/env node
/**
 * AFM STOCK — Inspección autenticada de SOLO LECTURA con navegador VISIBLE.
 * El propietario inicia sesión manualmente; el script NO conoce ni guarda ninguna contraseña.
 * Contexto no persistente: la sesión vive solo en memoria y se descarta al cerrar.
 *
 * Uso: node scripts/qa-playwright-authenticated.mjs [--monitor-minutes=15]
 * Solo navega y lee. No pulsa botones de confirmación ni crea/edita datos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const APP_URL = 'https://afmstockcarnevale.netlify.app';
const MON_MIN = Number(process.argv.find((a) => a.startsWith('--monitor-minutes='))?.split('=')[1] || 15);
const OUT = path.resolve(process.cwd(), '..', 'stockafm-backups', 'qa-authenticated');
fs.mkdirSync(OUT, { recursive: true });

const requests = {
  supabaseRest: 0, supabaseRpc: 0, supabaseAuth: 0, firebase: 0,
  http: { total: 0, failed: 0, statusCodes: {} },
  ws: 0, wsClosed: 0, wsErrors: 0, byPath: {},
};
const requestErrors = [];
const httpStatusErrors = [];
const consoleErrors = [];
const pageErrors = [];

function track(url) {
  let parsed;
  try { parsed = new globalThis.URL(url); } catch { return; }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') requests.http.total++;
  if (/(^|\.)(firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseio\.com|firebasedatabase\.app|firebasestorage\.googleapis\.com|firebasestorage\.app|firebaseapp\.com)$/.test(host)) requests.firebase++;
  if (url.includes('supabase.co/rest/v1/rpc/')) requests.supabaseRpc++;
  else if (url.includes('supabase.co/rest/v1/')) {
    requests.supabaseRest++;
    const p = new URL(url).pathname.replace('/rest/v1/', '');
    requests.byPath[p] = (requests.byPath[p] || 0) + 1;
  } else if (url.includes('supabase.co/auth/v1/')) requests.supabaseAuth++;
}

const SCREENS = [
  { key: 'inicio', click: /^Inicio$/ },
  { key: 'inventario', click: /Inventario/ },
  { key: 'movimientos', click: /Movimientos/ },
  { key: 'mas', click: /Más/ },
  // Sidebar badges may add counts to the accessible name (e.g. "Recibir 0").
  { key: 'recibir', click: /Recibir/ },
];

async function main() {
  const browser = await chromium.launch({ headless: false });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  const page = await ctx.newPage();
  page.on('request', (r) => track(r.url()));
  page.on('requestfailed', (r) => {
    requests.http.failed++;
    requestErrors.push({ url: `${new globalThis.URL(r.url()).origin}${new globalThis.URL(r.url()).pathname}`, error: r.failure()?.errorText || 'request failed' });
  });
  page.on('response', (r) => {
    const status = String(r.status());
    requests.http.statusCodes[status] = (requests.http.statusCodes[status] || 0) + 1;
    if (r.status() >= 400) httpStatusErrors.push({ status: r.status(), url: `${new globalThis.URL(r.url()).origin}${new globalThis.URL(r.url()).pathname}` });
  });
  page.on('websocket', (ws) => {
    requests.ws++;
    ws.on('close', () => requests.wsClosed++);
    ws.on('socketerror', () => requests.wsErrors++);
  });
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  console.log('>>> INICIÁ SESIÓN MANUALMENTE en la ventana de Chromium (tenés 5 minutos). No escribas nada acá.');
  await page.getByText(/AFM STOCK v4/).first().waitFor({ timeout: 5 * 60 * 1000 });
  console.log('Sesión detectada. Comienza inspección de solo lectura...');
  await page.waitForTimeout(3000);

  const report = { screens: {}, started: new Date().toISOString() };
  for (const s of SCREENS) {
    try {
      await page.getByRole('button', { name: s.click }).first().click({ timeout: 5000 });
      await page.waitForTimeout(1800);
      const text = await page.locator('body').innerText();
      report.screens[s.key] = {
        spinnerStuck: /Cargando inventario|Cargando módulo/.test(text),
        hasNaN: /\bNaN\b/.test(text),
        hasUndefined: /\bundefined\b/.test(text),
        mentionsFirebaseOrSpark: /Firebase|SPARK/i.test(text),
        overflowX: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
      };
      await page.screenshot({ path: path.join(OUT, `${s.key}.png`), fullPage: true });
      console.log(`  ${s.key}:`, JSON.stringify(report.screens[s.key]));
      if (s.key === 'mas') {
        try {
          await page.getByRole('button', { name: /Traslados e historial logístico/ }).first().click({ timeout: 5000 });
          await page.waitForTimeout(1800);
          const logisticsText = await page.locator('body').innerText();
          report.screens.logistica = {
            containsC000001: logisticsText.includes('C-000001'),
            containsPreparedStatus: /Preparada|Preparado|En preparación/i.test(logisticsText),
            spinnerStuck: /Cargando inventario|Cargando módulo/.test(logisticsText),
            hasNaN: /\bNaN\b/.test(logisticsText),
            hasUndefined: /\bundefined\b/.test(logisticsText),
          };
          await page.screenshot({ path: path.join(OUT, 'logistica.png'), fullPage: true });
          console.log('  logistica:', JSON.stringify(report.screens.logistica));
        } catch (e) {
          report.screens.logistica = { error: e.message.split('\n')[0] };
          console.log(`  logistica: ERROR ${report.screens.logistica.error}`);
        }
      }
    } catch (e) {
      report.screens[s.key] = { error: e.message.split('\n')[0] };
      console.log(`  ${s.key}: ERROR ${report.screens[s.key].error}`);
    }
  }

  // Monitorización pasiva (sin interactuar) para medir recargas / polling / reconexiones
  const before = JSON.parse(JSON.stringify(requests));
  console.log(`Monitorizando ${MON_MIN} min sin interacción...`);
  await page.getByRole('button', { name: /^Inicio$/ }).first().click().catch(() => {});
  const t0 = Date.now();
  while (Date.now() - t0 < MON_MIN * 60 * 1000) await page.waitForTimeout(15000);

  const delta = {
    supabaseRest: requests.supabaseRest - before.supabaseRest,
    supabaseRpc: requests.supabaseRpc - before.supabaseRpc,
    supabaseAuth: requests.supabaseAuth - before.supabaseAuth,
    productosRefetch: (requests.byPath['productos?select=*&order=nombre.asc'] || 0) - (before.byPath['productos?select=*&order=nombre.asc'] || 0),
  };
  const subtractCounts = (current, previous) => Object.fromEntries(Object.keys(current).map((key) => [key, current[key] - (previous[key] || 0)]));
  report.monitor = {
    minutes: MON_MIN,
    delta,
    http: {
      requests: requests.http.total - before.http.total,
      failures: requests.http.failed - before.http.failed,
      statusCodes: subtractCounts(requests.http.statusCodes, before.http.statusCodes),
      statusErrors: httpStatusErrors,
      requestErrors,
    },
    firebaseRequestsTotal: requests.firebase,
    realtime: { opened: requests.ws - before.ws, closed: requests.wsClosed - before.wsClosed, socketErrors: requests.wsErrors - before.wsErrors },
  };
  report.consoleErrors = consoleErrors.slice(0, 20);
  report.pageErrors = pageErrors.slice(0, 20);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('\nREPORTE:', JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error('FALLÓ:', e.message);
  process.exit(1);
});
