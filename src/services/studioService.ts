import { supabase } from '../lib/supabase';
import type {
  AppointmentStatus,
  DesignStyle,
  ServiceCategory,
  SteticAppointment,
  SteticProfile,
  SteticService,
} from '../types';
import { slugify } from '../utils/format';
import { triggerAppointmentPushNotification } from './pushService';
import { ensureInitialTrialSubscription } from './subscriptionService';

export async function generateUniqueStudioSlug(studioName: string, excludeUserId?: string): Promise<string> {
  const base = slugify(studioName) || 'estudio-nuvora';
  let candidate = base;

  for (let attempt = 0; attempt < 8; attempt++) {
    let query = supabase.from('stetic_profiles').select('id').eq('slug', candidate);
    if (excludeUserId) {
      query = query.neq('id', excludeUserId);
    }
    const { data } = await query.maybeSingle();
    if (!data) return candidate;

    const suffix = Math.random().toString(36).slice(2, 6);
    candidate = `${base}-${suffix}`;
  }

  return `${base}-${Date.now().toString(36).slice(-4)}`;
}

export async function provisionEntrepreneurAccount(params: {
  userId: string;
  email: string;
  ownerName?: string | null;
  studioName: string;
  serviceCategories: string[];
}): Promise<SteticProfile> {
  const existingProfile = await fetchMyProfile(params.userId);
  if (existingProfile) {
    await ensureInitialTrialSubscription(params.userId, params.email);
    return existingProfile;
  }

  const uniqueSlug = await generateUniqueStudioSlug(params.studioName, params.userId);

  const { data: profile, error } = await supabase
    .from('stetic_profiles')
    .insert({
      id: params.userId,
      email: params.email,
      owner_name: params.ownerName?.trim() || null,
      studio_name: params.studioName.trim(),
      slug: uniqueSlug,
      service_categories: params.serviceCategories,
      primary_color: '#ff2e88',
      accent_color: '#fb7185',
      design_style: 'sofisticado',
      bio: `Bem-vinda ao ${params.studioName.trim()}! Agende seu horário online com praticidade.`,
      opening_hours: 'Seg a Sáb • 09:00 às 19:00',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao criar perfil do estúdio: ${error.message}`);
  }

  await ensureInitialTrialSubscription(params.userId, params.email);

  return profile as SteticProfile;
}

export async function fetchMyProfile(userId: string): Promise<SteticProfile | null> {
  const { data, error } = await supabase
    .from('stetic_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao carregar perfil: ${error.message}`);
  }

  return (data as SteticProfile | null) ?? null;
}

export async function updateMyProfile(
  userId: string,
  updates: Partial<{
    studio_name: string;
    owner_name: string | null;
    slug: string;
    service_categories: string[];
    logo_url: string | null;
    primary_color: string;
    accent_color: string;
    design_style: DesignStyle;
    bio: string | null;
    whatsapp: string | null;
    address: string | null;
    instagram: string | null;
    opening_hours: string | null;
  }>
): Promise<SteticProfile> {
  const payload = { ...updates };
  if (payload.slug) {
    payload.slug = slugify(payload.slug);
  }

  const { data, error } = await supabase
    .from('stetic_profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Este link (slug) já está em uso por outro estúdio. Escolha outro.');
    }
    throw new Error(`Erro ao salvar configurações: ${error.message}`);
  }

  return data as SteticProfile;
}

export async function uploadStudioLogo(userId: string, file: File): Promise<string> {
  const maxBytes = 2 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('A imagem da logo deve ter no máximo 2 MB.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `${userId}/logo-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('studio-logos')
    .upload(filePath, file, { upsert: true, cacheControl: '3600' });

  if (!uploadError) {
    const { data } = supabase.storage.from('studio-logos').getPublicUrl(filePath);
    if (data?.publicUrl) {
      return data.publicUrl;
    }
  }

  // Fallback para Data URL caso o bucket ainda não tenha sido criado no Supabase Storage
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao processar arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// Serviços da Empreendedora (CRUD)
// ============================================================================

export async function fetchMyServices(profileId: string): Promise<SteticService[]> {
  const { data, error } = await supabase
    .from('stetic_services')
    .select('*')
    .eq('profile_id', profileId)
    .order('category_slug', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(`Erro ao carregar serviços: ${error.message}`);
  return (data ?? []).map((item) => ({
    ...item,
    price_brl: Number(item.price_brl ?? 0),
  })) as SteticService[];
}

export async function createStudioService(input: {
  profile_id: string;
  category_slug: string;
  name: string;
  description?: string | null;
  price_brl: number;
  duration_minutes: number;
  is_active?: boolean;
}): Promise<SteticService> {
  const { data, error } = await supabase
    .from('stetic_services')
    .insert({
      profile_id: input.profile_id,
      category_slug: input.category_slug,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      price_brl: input.price_brl,
      duration_minutes: input.duration_minutes,
      is_active: input.is_active ?? true,
    })
    .select('*')
    .single();

  if (error) throw new Error(`Erro ao criar serviço: ${error.message}`);
  return {
    ...data,
    price_brl: Number(data.price_brl ?? 0),
  } as SteticService;
}

export async function updateStudioService(
  serviceId: string,
  updates: Partial<{
    category_slug: string;
    name: string;
    description: string | null;
    price_brl: number;
    duration_minutes: number;
    is_active: boolean;
  }>
): Promise<SteticService> {
  const { data, error } = await supabase
    .from('stetic_services')
    .update(updates)
    .eq('id', serviceId)
    .select('*')
    .single();

  if (error) throw new Error(`Erro ao atualizar serviço: ${error.message}`);
  return {
    ...data,
    price_brl: Number(data.price_brl ?? 0),
  } as SteticService;
}

export async function deleteStudioService(serviceId: string): Promise<void> {
  const { error } = await supabase.from('stetic_services').delete().eq('id', serviceId);
  if (error) throw new Error(`Erro ao excluir serviço: ${error.message}`);
}

// ============================================================================
// Agendamentos da Empreendedora & Vitrine Pública
// ============================================================================

export async function fetchMyAppointments(profileId: string): Promise<SteticAppointment[]> {
  const { data, error } = await supabase
    .from('stetic_appointments')
    .select('*')
    .eq('profile_id', profileId)
    .order('appointment_date', { ascending: false })
    .order('appointment_time', { ascending: true });

  if (error) throw new Error(`Erro ao carregar agendamentos: ${error.message}`);
  return (data ?? []).map((item) => ({
    ...item,
    service_price_brl: item.service_price_brl !== null ? Number(item.service_price_brl) : null,
  })) as SteticAppointment[];
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus
): Promise<SteticAppointment> {
  const { data, error } = await supabase
    .from('stetic_appointments')
    .update({ status })
    .eq('id', appointmentId)
    .select('*')
    .single();

  if (error) throw new Error(`Erro ao atualizar agendamento: ${error.message}`);
  return data as SteticAppointment;
}

export async function deleteAppointment(appointmentId: string): Promise<void> {
  const { error } = await supabase.from('stetic_appointments').delete().eq('id', appointmentId);
  if (error) throw new Error(`Erro ao excluir agendamento: ${error.message}`);
}

export async function fetchPublicShowcaseBySlug(slug: string): Promise<{
  profile: SteticProfile;
  services: SteticService[];
  categories: ServiceCategory[];
} | null> {
  const { data: profile, error: pErr } = await supabase
    .from('stetic_profiles')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (pErr) throw new Error(`Erro ao carregar vitrine: ${pErr.message}`);
  if (!profile) return null;

  const [{ data: services, error: sErr }, { data: categories, error: cErr }] = await Promise.all([
    supabase
      .from('stetic_services')
      .select('*')
      .eq('profile_id', profile.id)
      .eq('is_active', true)
      .order('category_slug', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('service_categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ]);

  if (sErr) throw new Error(sErr.message);
  if (cErr) throw new Error(cErr.message);

  return {
    profile: profile as SteticProfile,
    services: (services ?? []).map((item) => ({
      ...item,
      price_brl: Number(item.price_brl ?? 0),
    })) as SteticService[],
    categories: (categories ?? []) as ServiceCategory[],
  };
}

export class SlotConflictError extends Error {
  bookedTimes: string[];

  constructor(message: string, bookedTimes: string[] = []) {
    super(message);
    this.name = 'SlotConflictError';
    this.bookedTimes = bookedTimes;
  }
}

export async function fetchBookedSlotsForDate(
  profileId: string,
  date: string
): Promise<string[]> {
  try {
    const res = await fetch(
      `/api/public-slots?profileId=${encodeURIComponent(profileId)}&date=${encodeURIComponent(date)}`
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { bookedTimes?: string[] };
      return Array.isArray(data.bookedTimes) ? data.bookedTimes : [];
    }
  } catch {
    // Fallback silencioso em ambiente sem /api
  }
  return [];
}

export async function createPublicAppointment(input: {
  profile_id: string;
  service_id: string | null;
  service_name: string;
  service_price_brl: number | null;
  category_slug: string | null;
  client_name: string;
  client_phone: string;
  appointment_date: string;
  appointment_time: string;
  notes?: string | null;
}): Promise<SteticAppointment> {
  const tzOffset = new Date().getTimezoneOffset();

  // Tenta criar pela rota de servidor /api/public-slots (valida horário passado e impede duplicidade atomicamente)
  try {
    const res = await fetch('/api/public-slots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...input,
        timezoneOffsetMinutes: tzOffset,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await res.json()) as {
        appointment?: SteticAppointment;
        bookedTimes?: string[];
        error?: string;
      };

      if (res.status === 409) {
        throw new SlotConflictError(
          body.error || 'Este horário não está mais disponível.',
          body.bookedTimes ?? []
        );
      }

      if (!res.ok) {
        throw new Error(body.error || 'Não foi possível registrar seu agendamento.');
      }

      if (body.appointment) {
        void triggerAppointmentPushNotification(body.appointment.id);
        return body.appointment;
      }
    }
  } catch (err) {
    if (err instanceof SlotConflictError) throw err;
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err;
    }
  }

  // Fallback para ambiente local Vite (sem vercel dev)
  const { data, error } = await supabase
    .from('stetic_appointments')
    .insert({
      profile_id: input.profile_id,
      service_id: input.service_id,
      service_name: input.service_name,
      service_price_brl: input.service_price_brl,
      category_slug: input.category_slug,
      client_name: input.client_name.trim(),
      client_phone: input.client_phone.trim(),
      appointment_date: input.appointment_date,
      appointment_time: input.appointment_time,
      notes: input.notes?.trim() || null,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new SlotConflictError(
        `O horário ${input.appointment_time} já está reservado. Escolha outro horário.`,
        [input.appointment_time]
      );
    }
    throw new Error(`Não foi possível registrar seu agendamento: ${error.message}`);
  }

  void triggerAppointmentPushNotification(data.id);

  return {
    ...data,
    service_price_brl: data.service_price_brl !== null ? Number(data.service_price_brl) : null,
  } as SteticAppointment;
}

export async function createManualCompletedSale(input: {
  profile_id: string;
  service_id: string | null;
  service_name: string;
  service_price_brl: number;
  category_slug: string | null;
  client_name: string;
  client_phone: string;
  appointment_date: string;
  appointment_time: string;
  notes?: string | null;
}): Promise<SteticAppointment> {
  const { data, error } = await supabase
    .from('stetic_appointments')
    .insert({
      profile_id: input.profile_id,
      service_id: input.service_id,
      service_name: input.service_name,
      service_price_brl: input.service_price_brl,
      category_slug: input.category_slug,
      client_name: input.client_name.trim(),
      client_phone: input.client_phone.trim(),
      appointment_date: input.appointment_date,
      appointment_time: input.appointment_time,
      notes: input.notes?.trim() || null,
      status: 'completed',
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao registrar venda: ${error.message}`);
  }

  return {
    ...data,
    service_price_brl: data.service_price_brl !== null ? Number(data.service_price_brl) : null,
  } as SteticAppointment;
}

export function subscribeToMyAppointments(
  profileId: string,
  onInsert: (appointment: SteticAppointment) => void
): () => void {
  const channel = supabase
    .channel(`appointments-${profileId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'stetic_appointments',
        filter: `profile_id=eq.${profileId}`,
      },
      (payload) => {
        if (payload.new) {
          const item = payload.new as SteticAppointment;
          onInsert({
            ...item,
            service_price_brl:
              item.service_price_brl !== null ? Number(item.service_price_brl) : null,
          });
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
