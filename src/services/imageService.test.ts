import { describe, it, expect } from 'vitest';
import {
  validateImageFile,
  ENABLE_PRODUCT_PHOTOS,
  MAX_PHOTOS_PER_PRODUCT,
  MAX_FILE_SIZE_BYTES,
} from './imageService';

describe('ImageService (Fotografías Opcionales)', () => {
  it('mantiene fotografías desactivadas por defecto en producción (Plan Spark sin Storage pago)', () => {
    expect(ENABLE_PRODUCT_PHOTOS).toBe(false);
    expect(MAX_PHOTOS_PER_PRODUCT).toBe(3);
  });

  it('valida correctamente formatos permitidos y tamaño máximo', () => {
    expect(validateImageFile({ type: 'image/jpeg', size: 500_000 }).valid).toBe(true);
    expect(validateImageFile({ type: 'image/webp', size: 120_000 }).valid).toBe(true);
    expect(validateImageFile({ type: 'application/pdf', size: 100_000 }).valid).toBe(false);
    expect(validateImageFile({ type: 'image/png', size: MAX_FILE_SIZE_BYTES + 1 }).valid).toBe(false);
  });
});
