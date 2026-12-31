import { supabase } from '../lib/supabase';
import type {
  MasterAdminRow,
  PixCheckResponse,
  PixPaymentResponse,
  SubscriptionRecord,
} from '../types';

export const ADMIN_EMAIL = 'jonatan.jc1919@gmail.com';
export const ACCESS_PRICE_BRL = 51;
export const TRIAL_DAYS = 3;

export function isMasterEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

/**
 * Prioriza o valor custom_price_brl salvo na assinatura do usuário (fallback para R$ 51,00).
 */
export function getEffectivePriceBrl(
  subscription?: Pick<SubscriptionRecord, 'custom_price_brl'> | null
): number {
  const custom = Number(subscription?.custom_price_brl);
  if (Number.isFinite(custom) && custom >= 1) {
    return Math.round(custom * 100) / 100;
  }
  return ACCESS_PRICE_BRL;
}

export interface EvaluatedSubscription {
  hasAccess: boolean;
  kind: 'master' | 'active' | 'trial' | 'blocked';
  label: string;
  daysRemaining: number | null;
  expiresAt: string | null;
}

export function evaluateSubscription(
  subscription: SubscriptionRecord | null | undefined,
  email?: string | null
): EvaluatedSubscription {
  if (isMasterEmail(email)) {
    return {
      hasAccess: true,
      kind: 'master',
      label: 'Master',
      daysRemaining: null,
      expiresAt: null,
    };
  }

  if (!subscription) {
    return {
      hasAccess: false,
      kind: 'blocked',
      label: 'Bloqueado',
      daysRemaining: 0,
      expiresAt: null,
    };
  }

  const now = Date.now();

  if (subscription.status === 'revoked' || subscription.status === 'expired') {
    return {
      hasAccess: false,
      kind: 'blocked',
      label: 'Bloqueado',
      daysRemaining: 0,
      expiresAt: subscription.current_period_end ?? subscription.trial_ends_at,
    };
  }

  if (subscription.status === 'active') {
    if (subscription.current_period_end) {
      const endMs = new Date(subscription.current_period_end).getTime();
      if (!Number.isNaN(endMs) && endMs < now) {
        return {
          hasAccess: false,
          kind: 'blocked',
          label: 'Bloqueado',
          daysRemaining: 0,
          expiresAt: subscription.current_period_end,
        };
      }
      const daysLeft = Math.max(0, Math.ceil((endMs - now) / (24 * 60 * 60 * 1000)));
      return {
        hasAccess: true,
        kind: 'active',
        label: 'Pago / Ativo',
        daysRemaining: daysLeft,
        expiresAt: subscription.current_period_end,
      };
    }

    return {
      hasAccess: true,
      kind: 'active',
      label: 'Pago / Ativo',
      daysRemaining: null,
      expiresAt: null,
    };
  }

  if (subscription.status === 'trial') {
    const endMs = subscription.trial_ends_at ? new Date(subscription.trial_ends_at).getTime() : 0;
    if (endMs > now) {
      const daysLeft = Math.max(1, Math.ceil((endMs - now) / (24 * 60 * 60 * 1000)));
      return {
        hasAccess: true,
        kind: 'trial',
        label: 'Em Teste',
        daysRemaining: daysLeft,
        expiresAt: subscription.trial_ends_at,
      };
    }
    return {
      hasAccess: false,
      kind: 'blocked',
      label: 'Bloqueado',
      daysRemaining: 0,
      expiresAt: subscription.trial_ends_at,
    };
  }

  return {
    hasAccess: false,
    kind: 'blocked',
    label: 'Bloqueado',
    daysRemaining: 0,
    expiresAt: null,
  };
}

export async function fetchMySubscription(userId: string): Promise<SubscriptionRecord | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao carregar assinatura: ${error.message}`);
  }

  if (!data) return null;

  return {
    ...data,
    custom_price_brl: Number(data.custom_price_brl ?? ACCESS_PRICE_BRL),
  } as SubscriptionRecord;
}

export async function ensureInitialTrialSubscription(
  userId: string,
  userEmail: string
): Promise<SubscriptionRecord | null> {
  const existing = await fetchMySubscription(userId);
  if (existing) return existing;

  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      user_id: userId,
      user_email: userEmail,
      status: 'trial',
      trial_ends_at: trialEndsAt,
      custom_price_brl: ACCESS_PRICE_BRL,
    })
    .select('*')
    .single();

  if (error) {
    // Em caso de corrida de inserção simultânea, recarrega o registro existente
    const retry = await fetchMySubscription(userId);
    if (retry) return retry;
    throw new Error(`Erro ao criar assinatura trial: ${error.message}`);
  }

  return {
    ...data,
    custom_price_brl: Number(data.custom_price_brl ?? ACCESS_PRICE_BRL),
  } as SubscriptionRecord;
}

/**
 * Gera cobrança Pix no Mercado Pago via /api/create-pix.
 * O servidor lê subscriptions.custom_price_brl diretamente do Supabase (fallback 51).
 */
export async function createMercadoPagoPix(accessToken: string): Promise<PixPaymentResponse> {
  const response = await fetch('/api/create-pix', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const rawText = await response.text().catch(() => '');
    const snippet = rawText.trim().slice(0, 140);
    throw new Error(
      `Erro HTTP ${response.status} em /api/create-pix (resposta não-JSON).${
        snippet ? ` Detalhe: ${snippet}` : ''
      }`
    );
  }

  const data = (await response.json()) as PixPaymentResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Não foi possível gerar o Pix.');
  }
  return data;
}

/**
 * Verifica status do pagamento Pix no Mercado Pago via /api/check-pix.
 */
export async function checkMercadoPagoPix(
  accessToken: string,
  paymentId: string
): Promise<PixCheckResponse> {
  const response = await fetch(
    `/api/check-pix?paymentId=${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('A rota /api/check-pix não está disponível neste ambiente.');
  }

  const data = (await response.json()) as PixCheckResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Não foi possível verificar o pagamento Pix.');
  }
  return data;
}

/**
 * Lista todos os Admins cadastrados para o Painel Master.
 * Usa /api/admin-subscriptions e faz fallback para consulta direta via RLS Master no dev local.
 */
export async function fetchMasterAdminUsers(accessToken: string): Promise<MasterAdminRow[]> {
  try {
    const response = await fetch('/api/admin-subscriptions', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('application/json')) {
      const data = (await response.json()) as { users: MasterAdminRow[] };
      return data.users ?? [];
    }

    if (contentType.includes('application/json')) {
      const errData = (await response.json()) as { error?: string };
      throw new Error(errData.error || 'Erro ao carregar lista de admins.');
    }
  } catch (err) {
    // Fallback para ambiente local Vite (sem vercel dev), usando políticas RLS exclusivas do Master
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      // Se não for indisponibilidade de rota local, tenta fallback ainda assim se vier HTML do Vite
    }
  }

  const [{ data: profiles, error: pErr }, { data: subs, error: sErr }] = await Promise.all([
    supabase.from('stetic_profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('subscriptions').select('*'),
  ]);

  if (pErr) throw new Error(pErr.message);
  if (sErr) throw new Error(sErr.message);

  const subMap = new Map((subs ?? []).map((s) => [s.user_id, s]));
  const profileIds = new Set((profiles ?? []).map((p) => p.id));

  const rows: MasterAdminRow[] = (profiles ?? [])
    .filter((p) => !isMasterEmail(p.email))
    .map((p) => {
      const sub = subMap.get(p.id) ?? null;
      return {
        userId: p.id,
        email: p.email,
        createdAt: p.created_at,
        ownerName: p.owner_name,
        studioName: p.studio_name,
        slug: p.slug,
        serviceCategories: Array.isArray(p.service_categories) ? p.service_categories : [],
        whatsapp: p.whatsapp,
        logoUrl: p.logo_url,
        subscription: sub
          ? ({
              ...sub,
              custom_price_brl: Number(sub.custom_price_brl ?? ACCESS_PRICE_BRL),
            } as SubscriptionRecord)
          : null,
      };
    });

  // Inclui assinaturas órfãs (sem profile ainda)
  for (const s of subs ?? []) {
    if (!profileIds.has(s.user_id) && !isMasterEmail(s.user_email)) {
      rows.push({
        userId: s.user_id,
        email: s.user_email,
        createdAt: s.created_at,
        ownerName: null,
        studioName: 'Estúdio sem perfil completo',
        slug: null,
        serviceCategories: [],
        whatsapp: null,
        logoUrl: null,
        subscription: {
          ...s,
          custom_price_brl: Number(s.custom_price_brl ?? ACCESS_PRICE_BRL),
        } as SubscriptionRecord,
      });
    }
  }

  return rows;
}

export type MasterActionPayload =
  | { action: 'grant_trial'; userId?: string; email?: string; days: number }
  | { action: 'activate'; userId: string; days?: number }
  | { action: 'revoke'; userId: string }
  | { action: 'update_price'; userId: string; customPriceBrl: number }
  | { action: 'delete'; userId: string };

export async function executeMasterSubscriptionAction(
  accessToken: string,
  payload: MasterActionPayload
): Promise<{ ok: boolean; subscription?: SubscriptionRecord }> {
  const response = await fetch('/api/admin-subscriptions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const data = (await response.json()) as {
      ok?: boolean;
      error?: string;
      subscription?: SubscriptionRecord;
    };
    if (!response.ok) {
      throw new Error(data.error || 'Erro ao executar ação administrativa.');
    }
    return { ok: true, subscription: data.subscription };
  }

  // Fallback para Vite local sem /api (exceto exclusão de auth.users, que exige Service Role)
  if (payload.action === 'delete') {
    throw new Error(
      'A exclusão completa da conta no Supabase Auth requer a rota /api/admin-subscriptions rodando na Vercel (ou `vercel dev`).'
    );
  }

  let targetUserId = 'userId' in payload ? payload.userId : undefined;
  let targetEmail = 'email' in payload ? payload.email : undefined;

  if (!targetUserId && targetEmail) {
    const { data: profile } = await supabase
      .from('stetic_profiles')
      .select('id, email')
      .ilike('email', targetEmail.trim())
      .maybeSingle();
    if (!profile) {
      throw new Error(`Usuário ${targetEmail} não encontrado.`);
    }
    targetUserId = profile.id;
    targetEmail = profile.email;
  }

  if (!targetUserId) {
    throw new Error('Usuário não identificado.');
  }

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', targetUserId)
    .maybeSingle();

  const currentPrice = getEffectivePriceBrl(existing as SubscriptionRecord | null);

  if (payload.action === 'grant_trial') {
    const trialEndsAt = new Date(Date.now() + payload.days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('subscriptions')
      .upsert(
        {
          user_id: targetUserId,
          user_email: targetEmail || existing?.user_email || '',
          status: 'trial',
          trial_ends_at: trialEndsAt,
          custom_price_brl: currentPrice,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, subscription: data as SubscriptionRecord };
  }

  if (payload.action === 'activate') {
    const periodEnd = new Date(Date.now() + (payload.days ?? 30) * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('subscriptions')
      .upsert(
        {
          user_id: targetUserId,
          user_email: existing?.user_email || '',
          status: 'active',
          current_period_end: periodEnd,
          custom_price_brl: currentPrice,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, subscription: data as SubscriptionRecord };
  }

  if (payload.action === 'revoke') {
    const { data, error } = await supabase
      .from('subscriptions')
      .upsert(
        {
          user_id: targetUserId,
          user_email: existing?.user_email || '',
          status: 'revoked',
          custom_price_brl: currentPrice,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, subscription: data as SubscriptionRecord };
  }

  if (payload.action === 'update_price') {
    const { data, error } = await supabase
      .from('subscriptions')
      .upsert(
        {
          user_id: targetUserId,
          user_email: existing?.user_email || '',
          status: existing?.status ?? 'trial',
          trial_ends_at: existing?.trial_ends_at ?? null,
          current_period_end: existing?.current_period_end ?? null,
          custom_price_brl: payload.customPriceBrl,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, subscription: data as SubscriptionRecord };
  }

  return { ok: false };
}
