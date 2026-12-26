const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatIncorporatedDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;

  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return isoDate;

  return `${day} ${MONTHS[monthIndex]} ${year}`;
}

export function formatCurrencyInr(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  return inrFormatter.format(amount);
}

export function getStatusPresentation(status) {
  const normalized = typeof status === 'string' ? status.trim().toLowerCase() : '';

  if (normalized === 'active') {
    return { label: status.trim(), tone: 'active' };
  }
  if (normalized === 'under liquidation') {
    return { label: status.trim(), tone: 'caution' };
  }
  if (normalized === 'amalgamated') {
    return { label: status.trim(), tone: 'neutral-info' };
  }
  if (normalized === 'strike off' || normalized === 'struck off') {
    return { label: status.trim(), tone: 'inactive' };
  }
  return {
    label: status && status.trim() ? status.trim() : 'Unknown',
    tone: 'unknown',
  };
}
