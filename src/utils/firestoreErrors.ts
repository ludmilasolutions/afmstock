/**
 * Detecta errores de cuota agotada (Spark) o red de Firestore y devuelve mensajes claros
 * para los empleados sin jerga técnica ni falsas confirmaciones.
 */
export function isQuotaExceededError(err: unknown): boolean {
  const code = String((err as any)?.code || '').toLowerCase();
  const msg = String((err as any)?.message || '').toLowerCase();
  return (
    code.includes('resource-exhausted') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota exceeded') ||
    msg.includes('429')
  );
}

export function formatFirestoreError(err: unknown, fallback = 'No se pudo completar la operación.'): string {
  if (isQuotaExceededError(err)) {
    return 'El sistema alcanzó temporalmente su límite de uso. No se confirmó ninguna modificación de stock. Verificá el estado de la operación antes de volver a intentarlo.';
  }
  const code = String((err as any)?.code || '').toLowerCase();
  if (code.includes('unavailable') || code.includes('network')) {
    return 'Sin conexión estable con el servidor. No se confirmó la operación; verificá en Movimientos antes de reintentar.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
