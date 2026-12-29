// Limpia espacios en strings y convierte cadenas vacías ("") a null para campos opcionales anulables.
export function trimToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

// Limpia espacios, convierte a minúsculas y transforma cadenas vacías ("") a null (ej. emails opcionales).
export function trimLowerToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed.toLowerCase();
}

// Limpia espacios, convierte a mayúsculas y transforma cadenas vacías ("") a null (ej. códigos ISO opcionales).
export function trimUpperToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed.toUpperCase();
}
