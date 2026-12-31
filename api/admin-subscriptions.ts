import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ACCESS_PRICE_BRL,
  DEFAULT_TRIAL_DAYS,
  authenticateRequest,
  getSupabaseAdmin,
  isMasterEmail,
  parseValidPriceBrl,
  setCorsHeaders,
} from './_lib/supabaseAdmin.js';

type AdminAction = 'grant_trial' | 'activate' | 'revoke' | 'update_price' | 'delete';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const auth = await authenticateRequest(req);
  if (!auth.user) {
    return res.status(auth.status ?? 401).json({ error: auth.error });
  }

  if (!isMasterEmail(auth.user.email)) {
    return res.status(403).json({
      error: 'Acesso negado. Este recurso é exclusivo do Painel Master.',
    });
  }

  const supabase = getSupabaseAdmin();

  if (req.method === 'GET') {
    try {
      const [{ data: usersPage, error: usersErr }, { data: profiles }, { data: subscriptions }] =
        await Promise.all([
          supabase.auth.admin.listUsers({ perPage: 1000 }),
          supabase.from('stetic_profiles').select('*'),
          supabase.from('subscriptions').select('*'),
        ]);

      if (usersErr) {
        return res.status(500).json({ error: `Erro ao listar usuários: ${usersErr.message}` });
      }

      const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
      const subMap = new Map((subscriptions ?? []).map((s) => [s.user_id, s]));

      const users = (usersPage?.users ?? [])
        .filter((u) => !isMasterEmail(u.email))
        .map((u) => {
          const profile = profileMap.get(u.id) ?? null;
          const sub = subMap.get(u.id) ?? null;

          return {
            userId: u.id,
            email: u.email ?? profile?.email ?? sub?.user_email ?? '',
            createdAt: u.created_at,
            ownerName:
              profile?.owner_name ??
              (typeof u.user_metadata?.owner_name === 'string' ? u.user_metadata.owner_name : null),
            studioName:
              profile?.studio_name ??
              (typeof u.user_metadata?.studio_name === 'string'
                ? u.user_metadata.studio_name
                : 'Estúdio sem nome'),
            slug: profile?.slug ?? null,
            serviceCategories: Array.isArray(profile?.service_categories)
              ? profile.service_categories
              : [],
            whatsapp: profile?.whatsapp ?? null,
            logoUrl: profile?.logo_url ?? null,
            subscription: sub
              ? {
                  id: sub.id,
                  user_id: sub.user_id,
                  user_email: sub.user_email,
                  status: sub.status,
                  trial_ends_at: sub.trial_ends_at,
                  current_period_end: sub.current_period_end,
                  custom_price_brl: Number(sub.custom_price_brl ?? ACCESS_PRICE_BRL),
                  last_payment_id: sub.last_payment_id,
                  last_payment_status: sub.last_payment_status,
                  last_payment_at: sub.last_payment_at,
                  created_at: sub.created_at,
                  updated_at: sub.updated_at,
                }
              : null,
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return res.status(200).json({ users });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro interno ao buscar admins.';
      return res.status(500).json({ error: message });
    }
  }

  if (req.method === 'POST') {
    const body = (req.body ?? {}) as {
      action?: AdminAction;
      userId?: string;
      email?: string;
      days?: number;
      customPriceBrl?: number | string;
    };

    const action = body.action;
    if (!action) {
      return res.status(400).json({ error: 'Ação não especificada.' });
    }

    try {
      let targetUserId = body.userId?.trim() || '';
      let targetEmail = body.email?.trim().toLowerCase() || '';

      if (!targetUserId && targetEmail) {
        const { data: usersPage, error: listErr } = await supabase.auth.admin.listUsers({
          perPage: 1000,
        });
        if (listErr) {
          return res.status(500).json({ error: listErr.message });
        }
        const matched = (usersPage?.users ?? []).find(
          (u) => (u.email ?? '').trim().toLowerCase() === targetEmail
        );
        if (!matched) {
          return res.status(404).json({
            error: `Nenhuma conta encontrada com o e-mail ${targetEmail}.`,
          });
        }
        targetUserId = matched.id;
        targetEmail = matched.email ?? targetEmail;
      }

      if (!targetUserId) {
        return res.status(400).json({ error: 'Informe userId ou email do cliente.' });
      }

      if (isMasterEmail(targetEmail)) {
        return res.status(400).json({ error: 'Não é permitido alterar a conta Master por aqui.' });
      }

      // Garante e-mail do usuário quando apenas userId é informado
      if (!targetEmail) {
        const { data: found } = await supabase.auth.admin.getUserById(targetUserId);
        if (found?.user?.email && isMasterEmail(found.user.email)) {
          return res.status(400).json({ error: 'Não é permitido alterar a conta Master.' });
        }
        targetEmail = found?.user?.email ?? '';
      }

      const { data: existingSub } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', targetUserId)
        .maybeSingle();

      const currentPrice =
        parseValidPriceBrl(existingSub?.custom_price_brl) ?? ACCESS_PRICE_BRL;

      if (action === 'grant_trial') {
        const days = Math.max(1, Math.min(365, Math.floor(Number(body.days) || DEFAULT_TRIAL_DAYS)));
        const trialEndsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

        const { data: updated, error } = await supabase
          .from('subscriptions')
          .upsert(
            {
              user_id: targetUserId,
              user_email: targetEmail || existingSub?.user_email || '',
              status: 'trial',
              trial_ends_at: trialEndsAt,
              custom_price_brl: currentPrice,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          )
          .select('*')
          .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true, subscription: updated, days });
      }

      if (action === 'activate') {
        const days = Math.max(1, Math.min(365, Math.floor(Number(body.days) || 30)));
        const periodEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

        const { data: updated, error } = await supabase
          .from('subscriptions')
          .upsert(
            {
              user_id: targetUserId,
              user_email: targetEmail || existingSub?.user_email || '',
              status: 'active',
              current_period_end: periodEnd,
              custom_price_brl: currentPrice,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          )
          .select('*')
          .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true, subscription: updated });
      }

      if (action === 'revoke') {
        const { data: updated, error } = await supabase
          .from('subscriptions')
          .upsert(
            {
              user_id: targetUserId,
              user_email: targetEmail || existingSub?.user_email || '',
              status: 'revoked',
              custom_price_brl: currentPrice,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          )
          .select('*')
          .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true, subscription: updated });
      }

      if (action === 'update_price') {
        const parsedPrice = parseValidPriceBrl(body.customPriceBrl);
        if (parsedPrice === null) {
          return res.status(400).json({
            error: 'Informe um valor válido em reais (mínimo R$ 1,00).',
          });
        }

        const { data: updated, error } = await supabase
          .from('subscriptions')
          .upsert(
            {
              user_id: targetUserId,
              user_email: targetEmail || existingSub?.user_email || '',
              status: existingSub?.status ?? 'trial',
              trial_ends_at:
                existingSub?.trial_ends_at ??
                new Date(Date.now() + DEFAULT_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
              current_period_end: existingSub?.current_period_end ?? null,
              custom_price_brl: parsedPrice,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          )
          .select('*')
          .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true, subscription: updated });
      }

      if (action === 'delete') {
        // Remove agendamentos, serviços, perfil, assinatura e conta no Supabase Auth
        await supabase.from('stetic_appointments').delete().eq('profile_id', targetUserId);
        await supabase.from('stetic_services').delete().eq('profile_id', targetUserId);
        await supabase.from('stetic_profiles').delete().eq('id', targetUserId);
        await supabase.from('subscriptions').delete().eq('user_id', targetUserId);

        const { error: deleteUserError } = await supabase.auth.admin.deleteUser(targetUserId);
        if (deleteUserError) {
          return res.status(500).json({
            error: `Dados removidos, mas falha ao excluir usuário do Auth: ${deleteUserError.message}`,
          });
        }

        return res.status(200).json({ ok: true, deletedUserId: targetUserId });
      }

      return res.status(400).json({ error: `Ação desconhecida: ${String(action)}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro interno ao processar ação.';
      return res.status(500).json({ error: message });
    }
  }

  return res.status(405).json({ error: 'Método não permitido.' });
}
