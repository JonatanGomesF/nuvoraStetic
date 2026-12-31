import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  authenticateRequest,
  getSupabaseAdmin,
  setCorsHeaders,
} from './_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!mpToken) {
    return res.status(500).json({
      error: 'MERCADOPAGO_ACCESS_TOKEN não configurado no servidor.',
    });
  }

  const auth = await authenticateRequest(req);
  if (!auth.user) {
    return res.status(auth.status ?? 401).json({ error: auth.error });
  }

  const user = auth.user;

  try {
    const supabase = getSupabaseAdmin();

    const { data: sub, error: subError } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (subError) {
      return res.status(500).json({ error: subError.message });
    }

    const queryPaymentId =
      typeof req.query.paymentId === 'string'
        ? req.query.paymentId
        : typeof req.body?.paymentId === 'string'
          ? req.body.paymentId
          : sub?.last_payment_id;

    if (!queryPaymentId) {
      return res.status(400).json({ error: 'paymentId não informado.' });
    }

    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(queryPaymentId)}`,
      {
        headers: {
          Authorization: `Bearer ${mpToken}`,
        },
      }
    );

    const mpData = (await mpResponse.json()) as Record<string, unknown>;

    if (!mpResponse.ok) {
      return res.status(mpResponse.status).json({
        error: (mpData?.message as string) || 'Erro ao consultar pagamento no Mercado Pago.',
      });
    }

    const externalRef = String(mpData.external_reference ?? '');
    if (externalRef && externalRef !== user.id && sub?.last_payment_id !== String(queryPaymentId)) {
      return res.status(403).json({ error: 'Pagamento não pertence ao usuário autenticado.' });
    }

    const paymentStatus = String(mpData.status ?? 'pending');
    const isApproved = paymentStatus === 'approved';

    let updatedSubscription = sub;

    if (isApproved) {
      const now = new Date();
      const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      const { data: updated, error: updateErr } = await supabase
        .from('subscriptions')
        .upsert(
          {
            user_id: user.id,
            user_email: user.email ?? sub?.user_email ?? '',
            status: 'active',
            current_period_end: nextPeriodEnd.toISOString(),
            custom_price_brl: sub?.custom_price_brl ?? 51,
            last_payment_id: String(queryPaymentId),
            last_payment_status: 'approved',
            last_payment_at: now.toISOString(),
            updated_at: now.toISOString(),
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single();

      if (!updateErr && updated) {
        updatedSubscription = updated;
      }
    } else if (sub) {
      await supabase
        .from('subscriptions')
        .update({
          last_payment_status: paymentStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);
    }

    return res.status(200).json({
      paymentId: String(queryPaymentId),
      status: paymentStatus,
      approved: isApproved,
      subscription: updatedSubscription,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao verificar pagamento Pix.';
    return res.status(500).json({ error: message });
  }
}
