import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseAdmin } from './_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(200).json({ ok: true });
  }

  const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!mpToken) {
    return res.status(200).json({ ok: false, reason: 'missing_mp_token' });
  }

  try {
    const body = (req.body ?? {}) as {
      type?: string;
      topic?: string;
      data?: { id?: string | number };
      id?: string | number;
    };

    const topic = body.type || body.topic || String(req.query.topic ?? '');
    const paymentId = body.data?.id || body.id || req.query['data.id'] || req.query.id;

    if (topic !== 'payment' || !paymentId) {
      return res.status(200).json({ ignored: true });
    }

    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`,
      {
        headers: { Authorization: `Bearer ${mpToken}` },
      }
    );

    if (!mpRes.ok) {
      return res.status(200).json({ ok: false, reason: 'mp_fetch_failed' });
    }

    const payment = (await mpRes.json()) as {
      status?: string;
      external_reference?: string;
      payer?: { email?: string };
    };

    const userId = payment.external_reference;
    if (!userId) {
      return res.status(200).json({ ignored: true, reason: 'no_external_reference' });
    }

    const supabase = getSupabaseAdmin();

    if (payment.status === 'approved') {
      const now = new Date();
      const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      const { data: existing } = await supabase
        .from('subscriptions')
        .select('user_email, custom_price_brl')
        .eq('user_id', userId)
        .maybeSingle();

      await supabase.from('subscriptions').upsert(
        {
          user_id: userId,
          user_email: existing?.user_email || payment.payer?.email || '',
          status: 'active',
          current_period_end: nextPeriodEnd.toISOString(),
          custom_price_brl: existing?.custom_price_brl ?? 51,
          last_payment_id: String(paymentId),
          last_payment_status: 'approved',
          last_payment_at: now.toISOString(),
          updated_at: now.toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(200).json({ ok: false });
  }
}
