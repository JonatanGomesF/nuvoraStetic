import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Instagram,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  SlotConflictError,
  createPublicAppointment,
  fetchBookedSlotsForDate,
  fetchPublicShowcaseBySlug,
} from '../services/studioService';
import type {
  ServiceCategory,
  SteticAppointment,
  SteticProfile,
  SteticService,
} from '../types';
import {
  buildWhatsAppUrl,
  formatCurrencyBrl,
  formatDateBr,
  getBrandCssVars,
  hexToRgba,
} from '../utils/format';
import { CategoryAmbientBackground } from './CategoryAmbientBackground';

const TIME_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
];

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function isTimeSlotInPast(dateIso: string, slot: string): boolean {
  const todayIso = getLocalTodayIso();
  if (dateIso < todayIso) return true;
  if (dateIso > todayIso) return false;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [hStr, mStr] = slot.split(':');
  const slotMinutes = Number.parseInt(hStr ?? '0', 10) * 60 + Number.parseInt(mStr ?? '0', 10);
  return slotMinutes <= currentMinutes;
}

export function PublicShowcase() {
  const { slug } = useParams<{ slug: string }>();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<SteticProfile | null>(null);
  const [services, setServices] = useState<SteticService[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [bookingService, setBookingService] = useState<SteticService | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(getLocalTodayIso);
  const [appointmentTime, setAppointmentTime] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<SteticAppointment | null>(null);

  useEffect(() => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(null);

    void fetchPublicShowcaseBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setNotFound(true);
        } else {
          setProfile(res.profile);
          setServices(res.services);
          setCategories(res.categories);
          setSelectedCategory('all');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar vitrine.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name);
    }
    return map;
  }, [categories]);

  const offeredCategories = useMemo(() => {
    if (!profile) return [];
    return (profile.service_categories ?? []).map((catSlug) => ({
      slug: catSlug,
      name: categoryNameMap.get(catSlug) ?? catSlug,
    }));
  }, [categoryNameMap, profile]);

  const visibleServices = useMemo(() => {
    if (!profile) return [];
    const allowedSet = new Set(profile.service_categories ?? []);
    return services.filter((svc) => {
      if (allowedSet.size > 0 && !allowedSet.has(svc.category_slug)) {
        return false;
      }
      if (selectedCategory !== 'all' && svc.category_slug !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [profile, selectedCategory, services]);

  const openBooking = (svc: SteticService) => {
    setBookingService(svc);
    setConfirmedAppointment(null);
    setBookingError(null);
  };

  // Carrega horários já ocupados no servidor sempre que o modal abre ou a data muda
  useEffect(() => {
    if (!bookingService || !profile || !appointmentDate) return;

    let cancelled = false;
    setLoadingSlots(true);

    void fetchBookedSlotsForDate(profile.id, appointmentDate)
      .then((times) => {
        if (cancelled) return;
        setBookedSlots(times);
        setAppointmentTime((current) => {
          const isCurrentValid =
            Boolean(current) &&
            !times.includes(current) &&
            !isTimeSlotInPast(appointmentDate, current);
          if (isCurrentValid) return current;

          const firstAvailable = TIME_SLOTS.find(
            (slot) => !times.includes(slot) && !isTimeSlotInPast(appointmentDate, slot)
          );
          return firstAvailable ?? '';
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [appointmentDate, bookingService, profile]);

  const handleSubmitBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !bookingService) return;

    if (!clientName.trim() || !clientPhone.trim() || !appointmentDate || !appointmentTime) {
      setBookingError('Preencha seu nome, WhatsApp e escolha uma data e horário disponível.');
      return;
    }

    if (isTimeSlotInPast(appointmentDate, appointmentTime)) {
      setBookingError('Este horário já passou. Escolha um horário futuro.');
      return;
    }

    if (bookedSlots.includes(appointmentTime)) {
      setBookingError('Este horário não está disponível. Escolha outro horário.');
      return;
    }

    setSubmitting(true);
    setBookingError(null);

    try {
      const created = await createPublicAppointment({
        profile_id: profile.id,
        service_id: bookingService.id,
        service_name: bookingService.name,
        service_price_brl: bookingService.price_brl,
        category_slug: bookingService.category_slug,
        client_name: clientName,
        client_phone: clientPhone,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
        notes,
      });
      setBookedSlots((prev) => Array.from(new Set([...prev, appointmentTime])));
      setConfirmedAppointment(created);
    } catch (err) {
      if (err instanceof SlotConflictError) {
        if (err.bookedTimes.length > 0) {
          setBookedSlots(err.bookedTimes);
        } else {
          setBookedSlots((prev) => Array.from(new Set([...prev, appointmentTime])));
        }
        setAppointmentTime('');
        setBookingError(err.message);
      } else {
        setBookingError(err instanceof Error ? err.message : 'Erro ao enviar agendamento.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm font-medium text-zinc-200">
          <Loader2 className="h-5 w-5 animate-spin text-rose-400" />
          Carregando vitrine...
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-rose-400" />
          <h1 className="mt-4 text-xl font-bold text-white">Vitrine não encontrada</h1>
          <p className="mt-2 text-sm text-zinc-400">
            {error ||
              'Verifique se o link do estúdio está correto ou entre em contato com a profissional.'}
          </p>
          <Link
            to="/"
            className="btn-neon mt-6 inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            Ir para NUVORA Stetic
          </Link>
        </div>
      </div>
    );
  }

  const primary = profile.primary_color || '#ff2e88';
  const accent = profile.accent_color || '#fb7185';
  const style = profile.design_style || 'sofisticado';

  const isMinimal = style === 'minimalista';
  const isSophisticated = style === 'sofisticado';

  const brandVars = getBrandCssVars(primary, accent) as CSSProperties;

  const confirmWhatsAppText = confirmedAppointment
    ? `Olá *${profile.studio_name}*! Acabei de solicitar um agendamento pela vitrine NUVORA Stetic:\n\n• *Serviço:* ${confirmedAppointment.service_name}\n• *Data:* ${formatDateBr(confirmedAppointment.appointment_date)}\n• *Horário:* ${confirmedAppointment.appointment_time}\n• *Cliente:* ${confirmedAppointment.client_name}\n• *Telefone:* ${confirmedAppointment.client_phone}${
        confirmedAppointment.notes ? `\n• *Observação:* ${confirmedAppointment.notes}` : ''
      }\n\nPode confirmar meu horário, por favor?`
    : '';

  return (
    <div
      style={brandVars}
      className="relative min-h-screen text-zinc-100"
    >
      {/* Fundo dinâmico com imagens das categorias que a empreendedora presta */}
      <CategoryAmbientBackground
        categorySlugs={profile.service_categories ?? []}
        activeCategorySlug={selectedCategory}
        primaryColor={primary}
        accentColor={accent}
        variant="showcase"
      />

      <div className="relative z-10">
      {/* Hero / Cabeçalho Vitrificado da Vitrine */}
      <header className="relative overflow-hidden border-b border-white/10">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isMinimal
              ? 'rgba(10, 9, 15, 0.72)'
              : isSophisticated
                ? `linear-gradient(135deg, ${hexToRgba(primary, 0.28)} 0%, rgba(10, 8, 16, 0.92) 55%, ${hexToRgba(accent, 0.2)} 100%)`
                : `linear-gradient(135deg, ${hexToRgba(primary, 0.18)} 0%, rgba(15, 12, 22, 0.85) 100%)`,
          }}
        />
        <div className="relative mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 sm:gap-5">
              {profile.logo_url ? (
                <img
                  src={profile.logo_url}
                  alt={profile.studio_name}
                  className={`h-20 w-20 shrink-0 object-cover ${
                    isMinimal
                      ? 'rounded-xl border border-white/20'
                      : isSophisticated
                        ? 'rounded-full border-2'
                        : 'rounded-3xl border-2'
                  }`}
                  style={{
                    borderColor: hexToRgba(primary, 0.65),
                    boxShadow: `0 0 28px ${hexToRgba(primary, 0.35)}`,
                  }}
                />
              ) : (
                <div
                  className={`flex h-20 w-20 shrink-0 items-center justify-center text-white ${
                    isMinimal ? 'rounded-xl' : isSophisticated ? 'rounded-full' : 'rounded-3xl'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${primary}, ${accent})`,
                    boxShadow: `0 0 26px ${hexToRgba(primary, 0.45)}`,
                  }}
                >
                  <Sparkles className="h-9 w-9" />
                </div>
              )}

              <div>
                <h1
                  className={
                    isMinimal
                      ? 'text-2xl font-bold tracking-tight text-white sm:text-3xl'
                      : 'font-serif-display text-4xl font-bold tracking-tight text-white sm:text-5xl'
                  }
                >
                  {profile.studio_name}
                </h1>

                {profile.bio && (
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-300">
                    {profile.bio}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-zinc-400">
                  {profile.opening_hours && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" style={{ color: primary }} />
                      {profile.opening_hours}
                    </span>
                  )}
                  {profile.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" style={{ color: primary }} />
                      {profile.address}
                    </span>
                  )}
                  {profile.instagram && (
                    <span className="inline-flex items-center gap-1.5">
                      <Instagram className="h-3.5 w-3.5" style={{ color: primary }} />
                      {profile.instagram}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {profile.whatsapp && (
              <a
                href={buildWhatsAppUrl(
                  profile.whatsapp,
                  `Olá ${profile.studio_name}! Vim pela vitrine online e gostaria de tirar uma dúvida.`
                )}
                target="_blank"
                rel="noreferrer"
                className="btn-neon inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold"
              >
                <MessageCircle className="h-4 w-4" />
                Falar no WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        {offeredCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {offeredCategories.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-4 py-2 text-xs font-bold transition ${
                  isMinimal ? 'rounded-lg' : 'rounded-full'
                } ${selectedCategory === 'all' ? 'btn-neon' : 'btn-glass'}`}
              >
                Todos os serviços
              </button>
            )}

            {offeredCategories.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`px-4 py-2 text-xs font-bold transition ${
                    isMinimal ? 'rounded-lg' : 'rounded-full'
                  } ${active ? 'btn-neon' : 'btn-glass'}`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {visibleServices.length === 0 ? (
          <div className="glass-panel rounded-3xl py-16 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-zinc-600" />
            <p className="mt-3 text-sm font-semibold text-zinc-200">
              Nenhum serviço disponível nesta categoria no momento
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Selecione outra aba acima ou entre em contato diretamente pelo WhatsApp.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleServices.map((svc) => (
              <article
                key={svc.id}
                className={`glass-card glass-card-hover flex flex-col justify-between p-5 ${
                  isMinimal ? 'rounded-xl' : isSophisticated ? 'rounded-2xl' : 'rounded-3xl'
                }`}
              >
                <div>
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: hexToRgba(primary, 0.2),
                      color: '#ffe4ef',
                      border: `1px solid ${hexToRgba(primary, 0.4)}`,
                    }}
                  >
                    {categoryNameMap.get(svc.category_slug) ?? svc.category_slug}
                  </span>

                  <h2
                    className={`mt-3 font-bold text-white ${
                      isSophisticated ? 'font-serif-display text-2xl' : 'text-lg'
                    }`}
                  >
                    {svc.name}
                  </h2>

                  {svc.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                      {svc.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-extrabold neon-text">
                      {formatCurrencyBrl(svc.price_brl)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400">
                      <Clock className="h-3.5 w-3.5" />
                      {svc.duration_minutes} min
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBooking(svc)}
                    className={`btn-neon w-full py-2.5 text-xs font-bold ${
                      isMinimal ? 'rounded-lg' : 'rounded-xl'
                    }`}
                  >
                    Agendar Horário
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <footer className="border-t border-white/10 pt-6 text-center text-xs text-zinc-500">
          Vitrine criada com{' '}
          <Link to="/" className="font-semibold text-zinc-300 hover:text-white hover:underline">
            NUVORA Stetic
          </Link>
        </footer>
      </main>

      {/* Modal de Agendamento */}
      {bookingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider neon-text">
                  {profile.studio_name}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-white">
                  {confirmedAppointment ? 'Agendamento Registrado!' : bookingService.name}
                </h3>
                {!confirmedAppointment && (
                  <p className="text-xs font-medium text-zinc-400">
                    {formatCurrencyBrl(bookingService.price_brl)} •{' '}
                    {bookingService.duration_minutes} minutos
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setBookingService(null)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>

            {confirmedAppointment ? (
              <div className="space-y-5">
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-sm text-emerald-100">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    Pedido enviado com sucesso!
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-100/80">
                    Agora clique no botão abaixo para confirmar seu horário diretamente no WhatsApp
                    do estúdio.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-white/10 bg-black/40 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Serviço</span>
                    <span className="font-semibold text-white">
                      {confirmedAppointment.service_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Data e Horário</span>
                    <span className="font-semibold text-white">
                      {formatDateBr(confirmedAppointment.appointment_date)} às{' '}
                      {confirmedAppointment.appointment_time}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Cliente</span>
                    <span className="font-semibold text-white">
                      {confirmedAppointment.client_name}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={buildWhatsAppUrl(profile.whatsapp, confirmWhatsAppText)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-[0_0_24px_rgba(16,185,129,0.35)] transition hover:-translate-y-0.5 hover:bg-emerald-500"
                  >
                    <MessageCircle className="h-5 w-5" />
                    Confirmar via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setBookingService(null)}
                    className="btn-glass w-full rounded-xl py-2.5 text-xs font-semibold"
                  >
                    Voltar para a vitrine
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="space-y-4">
                {bookingError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                      Seu Nome *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Nome completo"
                        className="input-glass w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                      Seu WhatsApp *
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="tel"
                        required
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="input-glass w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Escolha a Data *
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="date"
                      required
                      min={getLocalTodayIso()}
                      value={appointmentDate}
                      onChange={(e) => {
                        setAppointmentDate(e.target.value);
                        setBookingError(null);
                      }}
                      className="input-glass w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-zinc-300">
                      Escolha o Horário *
                    </label>
                    {loadingSlots && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                        <Loader2 className="h-3 w-3 animate-spin text-rose-400" />
                        Verificando disponibilidade...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {TIME_SLOTS.map((slot) => {
                      const isBooked = bookedSlots.includes(slot);
                      const isPast = isTimeSlotInPast(appointmentDate, slot);
                      const unavailable = isBooked || isPast;
                      const active = !unavailable && appointmentTime === slot;

                      if (unavailable) {
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled
                            title={
                              isBooked
                                ? 'Horário já reservado por outra cliente'
                                : 'Horário já encerrado hoje'
                            }
                            className={`flex cursor-not-allowed flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center ${
                              isBooked
                                ? 'border-red-500/60 bg-red-950/50 text-red-300'
                                : 'border-red-500/30 bg-black/45 text-zinc-500 opacity-75'
                            }`}
                          >
                            <span className="text-xs font-bold line-through decoration-red-500 decoration-2">
                              {slot}
                            </span>
                            <span className="mt-0.5 text-[9px] font-bold leading-none text-red-400">
                              Não disponível
                            </span>
                          </button>
                        );
                      }

                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            setAppointmentTime(slot);
                            setBookingError(null);
                          }}
                          className={`rounded-xl py-2.5 text-xs font-bold transition ${
                            active ? 'btn-neon' : 'btn-glass'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>

                  {!loadingSlots &&
                    TIME_SLOTS.every(
                      (slot) => bookedSlots.includes(slot) || isTimeSlotInPast(appointmentDate, slot)
                    ) && (
                      <p className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                        Não há mais horários disponíveis para esta data. Por favor, selecione o
                        próximo dia acima.
                      </p>
                    )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Observações (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Alguma preferência ou observação?"
                    className="input-glass w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !appointmentTime}
                  className="btn-neon flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Confirmando agendamento...
                    </>
                  ) : (
                    'Finalizar Agendamento'
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
