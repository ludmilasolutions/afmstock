# AFM STOCK v4.3.1 — Guía Breve de Comprobación Física (`HARDWARE_CHECKLIST.md`)

**Estado actual:** `NOT TESTED` (requiere hardware físico en Ferretería Carnevale). Tiempo estimado de verificación: **10 minutos**.

## 1. Preparación (1 min)
1. Abrir `https://afmstockcarnevale.netlify.app` en la PC del mostrador (conectada a la Xprinter) y en 1 celular Android/iOS del depósito.
2. Recargar una vez para activar la PWA `v4.3.1` (`afmstock-shell-v33`) e iniciar sesión con `ferreteriacarnevale@gmail.com`.

## 2. Prueba de Impresora Térmica Xprinter (58 mm / 80 mm) — 4 min
1. Ir a **Preparar caja** y armar una caja de prueba real (o próxima caja operativa del día) con 2–3 artículos de marcas distintas.
2. En la pantalla post-confirmación, tocar **Imprimir comprobante** (verifica también la carga diferida de `ThermalReceiptModal`).
3. En el diálogo de impresión del sistema:
   - Elegir la impresora **Xprinter**, papel `58 mm` o `80 mm`, **Márgenes: Ninguno**, **Escala: 100%**, sin encabezados/pies de página del navegador.
4. **Criterio PASS:**
   - [ ] Se leen completos y sin recortes: código `C-XXXXXX`, nombre, marca y cantidad de cada artículo.
   - [ ] El código QR sale nítido, cuadrado y sin manchas.
   - [ ] La caja registra la versión impresa en Logística.

## 3. Prueba de Cámara y Escaneo QR en Celular — 3 min
1. En el celular del depósito, ir a **Recibir** y tocar **Escanear QR**.
2. Aceptar el permiso de cámara si el navegador lo solicita.
3. Apuntar al ticket impreso recién salido de la Xprinter con la iluminación habitual del depósito.
4. **Criterio PASS:**
   - [ ] La cámara enfoca y lee el código `C-XXXXXX` en menos de 3 segundos.
   - [ ] Se abre directamente el modal de recepción rápida de esa caja con sus ítems y marcas.
   - [ ] Probar también escribir `C-XXXXXX` manualmente en el buscador como respaldo.

## 4. Prueba Rápida de Ingreso Directo Múltiple + Realtime — 2 min
1. Si hay mercadería real ingresando al depósito, usar **Sumar stock ahora** desde el celular con 2 artículos y confirmar.
2. **Criterio PASS:**
   - [ ] Aparece el código `I-XXXXXX` con el stock anterior → posterior real.
   - [ ] La PC del mostrador refleja el nuevo stock en segundos sin recargar la página.
