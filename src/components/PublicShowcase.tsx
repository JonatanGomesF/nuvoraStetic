import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
  createPublicAppointment,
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
  hexToRgba,
} from '../utils/format';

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

export function PublicShowcase() {
  const { slug } = useParams<{ slug: string }>();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<SteticProfile | null>(null);
  const [services, setServices] = useState<SteticService[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Estado do Modal de Agendamento
  const [bookingService, setBookingService] = useState<SteticService | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  });
  const [appointmentTime, setAppointmentTime] = useState('10:00');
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

  // Exibe abas/filtros APENAS para os tipos de serviço que a empreendedora presta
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

  const handleSubmitBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !bookingService) return;

    if (!clientName.trim() || !clientPhone.trim() || !appointmentDate || !appointmentTime) {
      setBookingError('Preencha seu nome, WhatsApp, data e horário desejados.');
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
      setConfirmedAppointment(created);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Erro ao enviar agendamento.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium text-slate-600 shadow-xs">
          <Loader2 className="h-5 w-5 animate-spin text-rose-600" />
          Carregando vitrine...
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Sparkles className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Vitrine não encontrada</h1>
          <p className="mt-2 text-sm text-slate-600">
            {error || 'Verifique se o link do estúdio está correto ou entre em contato com a profissional.'}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
          >
            Ir para NUVORA Stetic
          </Link>
        </div>
      </div>
    );
  }

  const primary = profile.primary_color || '#be185d';
  const accent = profile.accent_color || '#d97706';
  const style = profile.design_style || 'classico';

  const isMinimal = style === 'minimalista';
  const isSophisticated = style === 'sofisticado';

  const confirmWhatsAppText = confirmedAppointment
    ? `Olá *${profile.studio_name}*! Acabei de solicitar um agendamento pela vitrine NUVORA Stetic:\n\n• *Serviço:* ${confirmedAppointment.service_name}\n• *Data:* ${formatDateBr(confirmedAppointment.appointment_date)}\n• *Horário:* ${confirmedAppointment.appointment_time}\n• *Cliente:* ${confirmedAppointment.client_name}\n• *Telefone:* ${confirmedAppointment.client_phone}${
        confirmedAppointment.notes ? `\n• *Observação:* ${confirmedAppointment.notes}` : ''
      }\n\nPode confirmar meu horário, por favor?`
    : '';

  return (
    <div
      className="min-h-screen text-slate-900"
      style={{
        backgroundColor: isMinimal ? '#ffffff' : isSophisticated ? '#faf8f6' : '#f8fafc',
      }}
    >
      {/* Hero / Cabeçalho da Vitrine */}
      <header
        className={
          isMinimal
            ? 'border-b border-slate-200 bg-white'
            : isSophisticated
              ? 'text-white'
              : 'border-b border-slate-200/70'
        }
        style={
          isMinimal
            ? undefined
            : isSophisticated
              ? {
                  background: `linear-gradient(135deg, ${primary} 0%, #1e1b24 100%)`,
                }
              : {
                  background: `linear-gradient(135deg, ${hexToRgba(primary, 0.13)} 0%, #ffffff 55%, ${hexToRgba(accent, 0.13)} 100%)`,
                }
        }
      >
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 sm:gap-5">
              {profile.logo_url ? (
                <img
                  src={profile.logo_url}
                  alt={profile.studio_name}
                  className={`h-20 w-20 shrink-0 object-cover shadow-md ${
                    isMinimal
                      ? 'rounded-xl border border-slate-200'
                      : isSophisticated
                        ? 'rounded-full border-2 border-white/40'
                        : 'rounded-3xl border-2 border-white'
                  }`}
                />
              ) : (
                <div
                  className={`flex h-20 w-20 shrink-0 items-center justify-center text-white shadow-md ${
                    isMinimal ? 'rounded-xl' : isSophisticated ? 'rounded-full' : 'rounded-3xl'
                  }`}
                  style={{ backgroundColor: isSophisticated ? accent : primary }}
                >
                  <Sparkles className="h-9 w-9" />
                </div>
              )}

              <div>
                <h1
                  className={
                    isSophisticated
                      ? 'font-serif-display text-4xl font-bold tracking-tight text-white sm:text-5xl'
                      : isMinimal
                        ? 'text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl'
                        : 'font-serif-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl'
                  }
                >
                  {profile.studio_name}
                </h1>

                {profile.bio && (
                  <p
                    className={`mt-2 max-w-xl text-sm leading-relaxed ${
                      isSophisticated ? 'text-white/85' : 'text-slate-600'
                    }`}
                  >
                    {profile.bio}
                  </p>
                )}

                <div
                  className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium ${
                    isSophisticated ? 'text-white/80' : 'text-slate-600'
                  }`}
                >
                  {profile.opening_hours && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {profile.opening_hours}
                    </span>
                  )}
                  {profile.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {profile.address}
                    </span>
                  )}
                  {profile.instagram && (
                    <span className="inline-flex items-center gap-1.5">
                      <Instagram className="h-3.5 w-3.5" />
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
                className="inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: isSophisticated ? accent : primary,
                  color: '#ffffff',
                }}
              >
                <MessageCircle className="h-4 w-4" />
                Falar no WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo Principal: Abas de Categorias e Lista de Serviços */}
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        {/* Abas/Filtros APENAS para os tipos de serviço que a empreendedora presta */}
        {offeredCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {offeredCategories.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-4 py-2 text-xs font-bold transition ${
                  isMinimal ? 'rounded-lg' : 'rounded-full'
                }`}
                style={
                  selectedCategory === 'all'
                    ? { backgroundColor: primary, color: '#ffffff' }
                    : {
                        backgroundColor: '#ffffff',
                        color: '#334155',
                        border: '1px solid #cbd5e1',
                      }
                }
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
                  }`}
                  style={
                    active
                      ? { backgroundColor: primary, color: '#ffffff' }
                      : {
                          backgroundColor: '#ffffff',
                          color: '#334155',
                          border: `1px solid ${hexToRgba(primary, 0.25)}`,
                        }
                  }
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Grade de Serviços */}
        {visibleServices.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Nenhum serviço disponível nesta categoria no momento
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Selecione outra aba acima ou entre em contato diretamente pelo WhatsApp.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleServices.map((svc) => (
              <article
                key={svc.id}
                className={`flex flex-col justify-between bg-white p-5 transition ${
                  isMinimal
                    ? 'rounded-xl border border-slate-200 hover:border-slate-400'
                    : isSophisticated
                      ? 'rounded-2xl border border-stone-200 shadow-sm hover:-translate-y-0.5 hover:shadow-md'
                      : 'rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md'
                }`}
              >
                <div>
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: hexToRgba(primary, 0.1),
                      color: primary,
                    }}
                  >
                    {categoryNameMap.get(svc.category_slug) ?? svc.category_slug}
                  </span>

                  <h2
                    className={`mt-3 font-bold text-slate-900 ${
                      isSophisticated ? 'font-serif-display text-2xl' : 'text-lg'
                    }`}
                  >
                    {svc.name}
                  </h2>

                  {svc.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {svc.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-extrabold" style={{ color: accent }}>
                      {formatCurrencyBrl(svc.price_brl)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {svc.duration_minutes} min
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBooking(svc)}
                    className={`w-full py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-90 ${
                      isMinimal ? 'rounded-lg' : 'rounded-xl'
                    }`}
                    style={{ backgroundColor: primary }}
                  >
                    Agendar Horário
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <footer className="border-t border-slate-200/80 pt-6 text-center text-xs text-slate-400">
          Vitrine criada com{' '}
          <Link to="/" className="font-semibold text-slate-600 hover:underline">
            NUVORA Stetic
          </Link>
        </footer>
      </main>

      {/* Modal de Agendamento */}
      {bookingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: primary }}>
                  {profile.studio_name}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                  {confirmedAppointment ? 'Agendamento Registrado!' : bookingService.name}
                </h3>
                {!confirmedAppointment && (
                  <p className="text-xs font-medium text-slate-500">
                    {formatCurrencyBrl(bookingService.price_brl)} •{' '}
                    {bookingService.duration_minutes} minutos
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {confirmedAppointment ? (
              <div className="space-y-5">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Pedido enviado com sucesso!
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                    Agora clique no botão abaixo para confirmar seu horário diretamente no WhatsApp
                    do estúdio.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Serviço</span>
                    <span className="font-semibold text-slate-900">
                      {confirmedAppointment.service_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Data e Horário</span>
                    <span className="font-semibold text-slate-900">
                      {formatDateBr(confirmedAppointment.appointment_date)} às{' '}
                      {confirmedAppointment.appointment_time}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cliente</span>
                    <span className="font-semibold text-slate-900">
                      {confirmedAppointment.client_name}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={buildWhatsAppUrl(profile.whatsapp, confirmWhatsAppText)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-5 w-5" />
                    Confirmar via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setBookingService(null)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Voltar para a vitrine
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="space-y-4">
                {bookingError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Seu Nome *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Nome completo"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Seu WhatsApp *
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="tel"
                        required
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Escolha a Data *
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().split('T')[0]}
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Escolha o Horário *
                  </label>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                    {TIME_SLOTS.map((slot) => {
                      const active = appointmentTime === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setAppointmentTime(slot)}
                          className="rounded-lg border py-1.5 text-xs font-semibold transition"
                          style={
                            active
                              ? {
                                  backgroundColor: primary,
                                  borderColor: primary,
                                  color: '#ffffff',
                                }
                              : {
                                  backgroundColor: '#ffffff',
                                  borderColor: '#cbd5e1',
                                  color: '#334155',
                                }
                          }
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Observações (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Alguma preferência ou observação?"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: primary }}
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
  );
}
