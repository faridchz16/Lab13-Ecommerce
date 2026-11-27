const solesFormatter = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a price in Peruvian soles: "3299.00" -> "S/ 3,299.00".
 * DRF sends decimals as strings, so numbers and numeric strings are accepted.
 */
export function formatPrice(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? solesFormatter.format(amount) : '—';
}
