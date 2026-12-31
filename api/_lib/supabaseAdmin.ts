import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export const ADMIN_EMAIL = 'jonatan.jc1919@gmail.com';
export const ACCESS_PRICE_BRL = 51;
export const DEFAULT_TRIAL_DAYS = 3;

export function isMasterEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'Variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não configuradas no servidor.'
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function authenticateRequest(
  req: VercelRequest
): Promise<{ user: User | null; error?: string; status?: number }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null, error: 'Token de autenticação ausente.', status: 401 };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { user: null, error: 'Token de autenticação inválido.', status: 401 };
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return { user: null, error: 'Sessão inválida ou expirada.', status: 401 };
    }
    return { user: data.user };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno de autenticação.';
    return { user: null, error: message, status: 500 };
  }
}

export function setCorsHeaders(res: VercelResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function parseValidPriceBrl(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const normalized =
    typeof raw === 'string' ? raw.replace(',', '.').replace(/[^\d.]/g, '') : String(raw);
  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 99999.99) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

export function slugifyText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
