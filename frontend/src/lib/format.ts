export function formatCurrency(amount: number | null | undefined, currency = 'INR'): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  const normalizedCurrency = (currency || 'INR').toUpperCase();
  const locale = normalizedCurrency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: normalizedCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${normalizedCurrency} ${safe.toFixed(2)}`;
  }
}

export function formatNumber(value: number | null | undefined, maximumFractionDigits = 2): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits,
  }).format(safe);
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function formatUnit(quantity: number | null | undefined, unit: string): string {
  return `${formatNumber(quantity)} ${unit || ''}`.trim();
}

export function formatDate(date: string | Date | null | undefined, timeZone = 'Asia/Kolkata'): string {
  if (!date) return '—';
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone,
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString('en-IN');
  }
}

export function formatDateTime(date: string | Date | null | undefined, timeZone = 'Asia/Kolkata'): string {
  if (!date) return '—';
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(parsed);
  } catch {
    return parsed.toLocaleString('en-IN');
  }
}

export function getMovementSign(movement: {
  type: string;
  reason?: string;
  direction?: string;
}): '+' | '-' {
  if (movement.type === 'receive' || movement.type === 'return') return '+';
  if (movement.type === 'use' || movement.type === 'waste') return '-';
  if (movement.type === 'adjust' || movement.type === 'transfer') {
    if (movement.direction === 'increase') return '+';
    if (movement.direction === 'decrease') return '-';
    const reason = (movement.reason || '').trim();
    if (
      reason.startsWith('[INCREASE]') ||
      reason.includes('(+') ||
      reason.startsWith('[IN]')
    ) {
      return '+';
    }
    if (
      reason.startsWith('[DECREASE]') ||
      reason.includes('(-') ||
      reason.startsWith('[OUT]')
    ) {
      return '-';
    }
    return movement.type === 'adjust' ? '+' : '-';
  }
  return '-';
}

export function formatMovementSignedQuantity(movement: {
  type: string;
  quantity: number;
  unit?: string;
  reason?: string;
  direction?: string;
}): string {
  const sign = getMovementSign(movement);
  return `${sign}${movement.quantity}${movement.unit ? ` ${movement.unit}` : ''}`;
}
