import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ACCESS_PRICE_BRL,
  authenticateRequest,
  getSupabaseAdmin,
  parseValidPriceBrl,
  setCorsHeaders,
} from './_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!mpToken) {
    return res.status(500).json({
      error: 'MERCADOPAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente da Vercel.',
    });
  }

  const auth = await authenticateRequest(req);
  if (!auth.user) {
    return res.status(auth.status ?? 401).json({ error: auth.error });
  }

  const user = auth.user;
  const userEmail = user.email ?? '';

  try {
    const supabase = getSupabaseAdmin();

    // Busca a assinatura atual no servidor para garantir o preço configurado (custom_price_brl)
    const { data: sub, error: subError } = await supabase
      .from('subscriptions')
      .select('id, user_id, custom_price_brl, status, trial_ends_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (subError) {
      return res.status(500).json({ error: `Erro ao ler assinatura: ${subError.message}` });
    }

    const effectiveAmount = parseValidPriceBrl(sub?.custom_price_brl) ?? ACCESS_PRICE_BRL;

    const { data: profile } = await supabase
      .from('stetic_profiles')
      .select('studio_name, owner_name')
      .eq('id', user.id)
      .maybeSingle();

    const firstName =
      (profile?.owner_name || profile?.studio_name || userEmail.split('@')[0] || 'Cliente')
        .trim()
        .split(/\s+/)[0] || 'Cliente';

    const expirationDate = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const payload: Record<string, unknown> = {
      transaction_amount: effectiveAmount,
      description: `NUVORA Stetic — Assinatura Mensal (${profile?.studio_name || userEmail})`,
      payment_method_id: 'pix',
      external_reference: user.id,
      date_of_expiration: expirationDate,
      payer: {
        email: userEmail || `user-${user.id.slice(0, 8)}@nuvorastetic.com`,
        first_name: firstName,
      },
      metadata: {
        user_id: user.id,
        user_email: userEmail,
        product: 'nuvora_stetic_monthly',
        amount_brl: effectiveAmount,
      },
    };

    const baseUrl = process.env.APP_BASE_URL?.replace(/\/$/, '');
    if (baseUrl && baseUrl.startsWith('https://')) {
      payload.notification_url = `${baseUrl}/api/mp-webhook`;
    }

    const idempotencyKey = crypto.randomUUID();
    const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
    });

    const mpData = (await mpResponse.json()) as Record<string, unknown>;

    if (!mpResponse.ok) {
      const mpMsg =
        (mpData?.message as string) ||
        'Não foi possível gerar o Pix no Mercado Pago. Verifique as credenciais.';
      return res.status(mpResponse.status).json({ error: mpMsg, details: mpData });
    }

    const paymentId = String(mpData.id ?? '');
    const pointOfInteraction = mpData.point_of_interaction as
      | {
          transaction_data?: {
            qr_code?: string;
            qr_code_base64?: string;
            ticket_url?: string;
          };
        }
      | undefined;

    const txData = pointOfInteraction?.transaction_data;

    if (!paymentId || !txData?.qr_code) {
      return res.status(502).json({
        error: 'Resposta inesperada do Mercado Pago ao gerar o QR Code Pix.',
      });
    }

    // Garante registro em subscriptions e salva last_payment_id
    if (sub) {
      await supabase
        .from('subscriptions')
        .update({
          last_payment_id: paymentId,
          last_payment_status: String(mpData.status ?? 'pending'),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);
    } else {
      await supabase.from('subscriptions').insert({
        user_id: user.id,
        user_email: userEmail,
        status: 'expired',
        custom_price_brl: effectiveAmount,
        last_payment_id: paymentId,
        last_payment_status: String(mpData.status ?? 'pending'),
      });
    }

    return res.status(200).json({
      paymentId,
      status: String(mpData.status ?? 'pending'),
      amount: effectiveAmount,
      qrCode: txData.qr_code,
      qrCodeBase64: txData.qr_code_base64 ?? null,
      ticketUrl: txData.ticket_url ?? null,
      expiresAt: (mpData.date_of_expiration as string) ?? expirationDate,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao criar Pix.';
    return res.status(500).json({ error: message });
  }
}
