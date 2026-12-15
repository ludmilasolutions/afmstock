# AFM STOCK v4.3.0 — Checklist de Validación en Hardware Físico (`HARDWARE_CHECKLIST.md`)

Las pruebas de esta lista requieren equipamiento físico en Ferretería Carnevale y se clasifican como **`NOT TESTED`** en entorno automatizado.

## 1. Impresora Térmica (Xprinter 58 mm / 80 mm)
- [ ] Imprimir comprobante de una caja recién preparada desde escritorio (`ThermalReceiptModal`, ahora cargado de forma diferida).
- [ ] Verificar ancho de papel sin cortes laterales en nombre, marca, cantidades y código `C-XXXXXX`.
- [ ] Verificar nitidez y contraste del código QR impreso.
- [ ] Confirmar que el contador de versión impresa se actualiza tras solicitar la impresión.

## 2. Escaneo de Códigos QR con Celular en Depósito
- [ ] Abrir AFM STOCK PWA en celular Android/iOS con iluminación real del depósito.
- [ ] Escanear etiqueta QR de una caja preparada y confirmar apertura directa del modal de recepción rápida.
- [ ] Verificar fallback de búsqueda manual escribiendo `C-XXXXXX`.

## 3. Operación Real en Red de Local y Celulares
- [ ] Instalar / actualizar PWA y verificar en DevTools / ajustes que el Service Worker activo es `afmstock-shell-v32`.
- [ ] Ejecutar un **Ingreso Directo Múltiple** real desde celular (2–5 artículos) y verificar actualización instantánea por Realtime en la PC del mostrador.
- [ ] Simular corte momentáneo de Wi-Fi en celular antes de confirmar un ingreso y confirmar que el reintento conserva el mismo `operationId` sin duplicar stock.
