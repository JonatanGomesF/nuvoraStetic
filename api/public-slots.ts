import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseAdmin, setCorsHeaders } from './_lib/supabaseAdmin.js';

function isSlotInPast(
  appointmentDate: string,
  appointmentTime: string,
  timezoneOffsetMinutes: number
): boolean {
  // timezoneOffsetMinutes vem de new Date().getTimezoneOffset() no cliente (ex.: Brasil = 180)
  const safeOffset = Number.isFinite(timezoneOffsetMinutes) ? timezoneOffsetMinutes : 180;
  const nowUtcMs = Date.now();
  const clientNow = new Date(nowUtcMs - safeOffset * 60 * 1000);

  const todayIso = `${clientNow.getUTCFullYear()}-${String(clientNow.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(clientNow.getUTCDate()).padStart(2, '0')}`;

  if (appointmentDate < todayIso) return true;
  if (appointmentDate > todayIso) return false;

  const [hStr, mStr] = appointmentTime.split(':');
  const slotMinutes = Number.parseInt(hStr ?? '0', 10) * 60 + Number.parseInt(mStr ?? '0', 10);
  const currentMinutes = clientNow.getUTCHours() * 60 + clientNow.getUTCMinutes();

  return slotMinutes <= currentMinutes;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const supabase = getSupabaseAdmin();

  // GET: retorna apenas a lista de horários já ocupados (sem vazar dados pessoais de clientes)
  if (req.method === 'GET') {
    const profileId = String(req.query.profileId ?? '').trim();
    const date = String(req.query.date ?? '').trim();

    if (!profileId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Informe profileId e date (YYYY-MM-DD).' });
    }

    try {
      const { data, error } = await supabase
        .from('stetic_appointments')
        .select('appointment_time')
        .eq('profile_id', profileId)
        .eq('appointment_date', date)
        .neq('status', 'cancelled');

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      const bookedTimes = Array.from(
        new Set(
          (data ?? [])
            .map((row) => String(row.appointment_time ?? '').slice(0, 5))
            .filter(Boolean)
        )
      );

      return res.status(200).json({ bookedTimes });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao consultar horários.';
      return res.status(500).json({ error: message });
    }
  }

  // POST: cria agendamento garantindo que o horário não está no passado e não existe conflito
  if (req.method === 'POST') {
    const body = (req.body ?? {}) as {
      profile_id?: string;
      service_id?: string | null;
      service_name?: string;
      service_price_brl?: number | null;
      category_slug?: string | null;
      client_name?: string;
      client_phone?: string;
      appointment_date?: string;
      appointment_time?: string;
      notes?: string | null;
      timezoneOffsetMinutes?: number;
    };

    const profileId = String(body.profile_id ?? '').trim();
    const appointmentDate = String(body.appointment_date ?? '').trim();
    const appointmentTime = String(body.appointment_time ?? '').trim().slice(0, 5);
    const clientName = String(body.client_name ?? '').trim();
    const clientPhone = String(body.client_phone ?? '').trim();
    const serviceName = String(body.service_name ?? '').trim();

    if (
      !profileId ||
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !/^\d{2}:\d{2}$/.test(appointmentTime) ||
      !clientName ||
      !clientPhone ||
      !serviceName
    ) {
      return res.status(400).json({ error: 'Preencha todos os campos obrigatórios do agendamento.' });
    }

    const tzOffset =
      typeof body.timezoneOffsetMinutes === 'number' ? body.timezoneOffsetMinutes : 180;

    if (isSlotInPast(appointmentDate, appointmentTime, tzOffset)) {
      return res.status(400).json({
        error: 'Não é possível agendar em um horário que já passou. Escolha um horário futuro.',
      });
    }

    try {
      // Verifica se já existe agendamento ativo no mesmo horário
      const { data: existing, error: checkErr } = await supabase
        .from('stetic_appointments')
        .select('id, appointment_time')
        .eq('profile_id', profileId)
        .eq('appointment_date', appointmentDate)
        .neq('status', 'cancelled');

      if (checkErr) {
        return res.status(500).json({ error: checkErr.message });
      }

      const bookedTimes = Array.from(
        new Set(
          (existing ?? [])
            .map((r) => String(r.appointment_time ?? '').slice(0, 5))
            .filter(Boolean)
        )
      );

      if (bookedTimes.includes(appointmentTime)) {
        return res.status(409).json({
          error: `O horário ${appointmentTime} não está mais disponível. Por favor, escolha outro horário.`,
          bookedTimes,
        });
      }

      const { data: created, error: insertErr } = await supabase
        .from('stetic_appointments')
        .insert({
          profile_id: profileId,
          service_id: body.service_id ?? null,
          service_name: serviceName,
          service_price_brl:
            body.service_price_brl !== null && body.service_price_brl !== undefined
              ? Number(body.service_price_brl)
              : null,
          category_slug: body.category_slug ?? null,
          client_name: clientName,
          client_phone: clientPhone,
          appointment_date: appointmentDate,
          appointment_time: appointmentTime,
          notes: body.notes?.trim() || null,
          status: 'pending',
        })
        .select('*')
        .single();

      if (insertErr) {
        if (insertErr.code === '23505') {
          return res.status(409).json({
            error: `O horário ${appointmentTime} acabou de ser reservado. Escolha outro horário.`,
            bookedTimes: [...bookedTimes, appointmentTime],
          });
        }
        return res.status(500).json({ error: insertErr.message });
      }

      return res.status(201).json({
        appointment: {
          ...created,
          service_price_brl:
            created.service_price_brl !== null ? Number(created.service_price_brl) : null,
        },
        bookedTimes: [...bookedTimes, appointmentTime],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro interno ao registrar agendamento.';
      return res.status(500).json({ error: message });
    }
  }

  return res.status(405).json({ error: 'Método não permitido.' });
}
