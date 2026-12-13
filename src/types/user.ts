export type UserRole = 'admin' | 'operador';

export interface UserProfile {
  uid: string;
  email: string;
  nombre?: string;
  rol: UserRole;
  activo: boolean;
  sucursal?: string;
}

/**
 * Normaliza roles históricos (por ejemplo 'usuario' -> 'operador')
 */
export function normalizeUserRole(rawRole: unknown): UserRole {
  if (rawRole === 'admin') return 'admin';
  return 'operador';
}
