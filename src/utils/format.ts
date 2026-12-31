export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatCurrencyBrl(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

export function formatPriceInput(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 51;
  return num.toFixed(2).replace('.', ',');
}

export function parsePriceInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  // Se o usuário digitou algo como "51.00", preservar ponto decimal
  const normalized =
    raw.includes(',') ? cleaned : raw.trim().replace(/[^\d.]/g, '');
  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num) || num < 1) return null;
  return Math.round(num * 100) / 100;
}

export function formatDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = isoDate.length === 10 ? new Date(`${isoDate}T12:00:00`) : new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizePhoneDigits(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const digits = sanitizePhoneDigits(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function getShowcaseUrl(slug: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/v/${slug}`;
}

export function hexToRgbString(hex: string | null | undefined, fallback = '255, 46, 136'): string {
  const clean = (hex ?? '').replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return fallback;
  return `${r}, ${g}, ${b}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  return `rgba(${hexToRgbString(hex)}, ${alpha})`;
}

export function getBrandCssVars(
  primaryColor?: string | null,
  accentColor?: string | null
): Record<string, string> {
  const primary = primaryColor?.trim() || '#ff2e88';
  const accent = accentColor?.trim() || '#fb7185';
  return {
    '--brand-primary': primary,
    '--brand-accent': accent,
    '--brand-primary-rgb': hexToRgbString(primary, '255, 46, 136'),
    '--brand-accent-rgb': hexToRgbString(accent, '251, 113, 133'),
  };
}
