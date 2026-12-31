import webpush from 'web-push';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ADMIN_EMAIL,
  authenticateRequest,
  getSupabaseAdmin,
  setCorsHeaders,
} from './_lib/supabaseAdmin.js';

function formatDateBrServer(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}

function formatBrlServer(value: number | null | undefined): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return `R$ ${num.toFixed(2).replace('.', ',')}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || `mailto:${ADMIN_EMAIL}`;

  if (!publicKey || !privateKey) {
    return res.status(200).json({
      ok: false,
      sent: 0,
      reason: 'VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY não configuradas no servidor.',
    });
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const supabase = getSupabaseAdmin();
  const body = (req.body ?? {}) as {
    action?: 'appointment' | 'test';
    appointmentId?: string;
  };

  try {
    let targetUserId = '';
    let notificationPayload: {
      title: string;
      body: string;
      url: string;
      tag: string;
    };

    if (body.action === 'test') {
      const auth = await authenticateRequest(req);
      if (!auth.user) {
        return res.status(auth.status ?? 401).json({ error: auth.error });
      }
      targetUserId = auth.user.id;
      const { data: profile } = await supabase
        .from('stetic_profiles')
        .select('studio_name')
        .eq('id', targetUserId)
        .maybeSingle();

      notificationPayload = {
        title: `✨ ${profile?.studio_name || 'NUVORA Stetic'} — Notificações Ativas!`,
        body: 'Tudo certo! Todo novo agendamento da sua vitrine chegará aqui na barra do seu celular.',
        url: '/',
        tag: `nuvora-test-${Date.now()}`,
      };
    } else {
      const appointmentId = String(body.appointmentId ?? '').trim();
      if (!appointmentId) {
        return res.status(400).json({ error: 'appointmentId é obrigatório.' });
      }

      const { data: appt, error: apptErr } = await supabase
        .from('stetic_appointments')
        .select('*')
        .eq('id', appointmentId)
        .maybeSingle();

      if (apptErr || !appt) {
        return res.status(404).json({ error: 'Agendamento não encontrado.' });
      }

      targetUserId = appt.profile_id;

      const { data: profile } = await supabase
        .from('stetic_profiles')
        .select('studio_name')
        .eq('id', targetUserId)
        .maybeSingle();

      const pricePart =
        appt.service_price_brl !== null && appt.service_price_brl !== undefined
          ? ` (${formatBrlServer(Number(appt.service_price_brl))})`
          : '';

      notificationPayload = {
        title: `💖 Novo Agendamento — ${profile?.studio_name || 'NUVORA Stetic'}`,
        body: `${appt.client_name} agendou ${appt.service_name}${pricePart} para ${formatDateBrServer(appt.appointment_date)} às ${appt.appointment_time}.`,
        url: '/',
        tag: `nuvora-appt-${appt.id}`,
      };
    }

    const { data: subs, error: subsErr } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', targetUserId);

    if (subsErr) {
      return res.status(500).json({ error: subsErr.message });
    }

    if (!subs || subs.length === 0) {
      return res.status(200).json({
        ok: true,
        sent: 0,
        message: 'Nenhum dispositivo inscrito para notificações desta conta.',
      });
    }

    const jsonPayload = JSON.stringify(notificationPayload);
    let sent = 0;
    const expiredIds: string[] = [];

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            jsonPayload
          );
          sent += 1;
        } catch (pushErr: unknown) {
          const statusCode =
            typeof pushErr === 'object' && pushErr !== null && 'statusCode' in pushErr
              ? Number((pushErr as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabase.from('push_subscriptions').delete().in('id', expiredIds);
    }

    return res.status(200).json({ ok: true, sent, totalDevices: subs.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao enviar notificação push.';
    return res.status(500).json({ error: message });
  }
}
