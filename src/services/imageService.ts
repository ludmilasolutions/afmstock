/**
 * AFM STOCK — Servicio de Validación y Compresión de Fotografías de Productos
 *
 * NOTA DE COSTOS (Firebase Plan Spark):
 * La carga persistente de imágenes permanece desactivada en producción por defecto
 * (`ENABLE_PRODUCT_PHOTOS = false`) porque Firebase Storage requiere Plan Blaze (facturación)
 * y no se almacenan imágenes Base64 dentro de Firestore.
 * Cuando se habilite un backend gratuito o Storage autorizado, activar `VITE_ENABLE_PRODUCT_PHOTOS=true`.
 */

export const ENABLE_PRODUCT_PHOTOS = import.meta.env.VITE_ENABLE_PRODUCT_PHOTOS === 'true';
export const MAX_PHOTOS_PER_PRODUCT = 3;
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB antes de comprimir
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: { type: string; size: number }): ImageValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { valid: false, error: 'Formato no soportado. Usá JPG, PNG o WebP.' };
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: 'La imagen supera el tamaño máximo permitido (5 MB).' };
  }
  return { valid: true };
}

export async function compressImageToBlob(
  file: File,
  maxWidth = 1024,
  quality = 0.78
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el compresor de imágenes.');
  ctx.drawImage(bitmap, 0, 0, width, height);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo comprimir la imagen.'))),
      'image/webp',
      quality
    );
  });
}
