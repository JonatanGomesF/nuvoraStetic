import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  Save,
  Scissors,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  fetchActiveServiceCategories,
  subscribeToServiceCategories,
} from '../services/categoryService';
import {
  createStudioService,
  deleteAppointment,
  deleteStudioService,
  fetchMyAppointments,
  fetchMyServices,
  updateAppointmentStatus,
  updateMyProfile,
  updateStudioService,
  uploadStudioLogo,
} from '../services/studioService';
import { evaluateSubscription, getEffectivePriceBrl } from '../services/subscriptionService';
import type {
  AppointmentStatus,
  DesignStyle,
  ServiceCategory,
  SteticAppointment,
  SteticProfile,
  SteticService,
  SubscriptionRecord,
} from '../types';
import {
  buildWhatsAppUrl,
  formatCurrencyBrl,
  formatDateBr,
  getShowcaseUrl,
  hexToRgba,
  slugify,
} from '../utils/format';
import { CategoryMultiSelect } from './CategoryMultiSelect';

interface EntrepreneurDashboardProps {
  profile: SteticProfile;
  subscription: SubscriptionRecord | null;
  onProfileUpdated: (profile: SteticProfile) => void;
  onOpenPaywall: () => void;
  onSignOut: () => Promise<void>;
}

type ActiveTab = 'overview' | 'services' | 'settings';

const COLOR_PRESETS = [
  { name: 'Rosé Nuvora', primary: '#be185d', accent: '#d97706' },
  { name: 'Terracota Chic', primary: '#b45309', accent: '#be123c' },
  { name: 'Lavanda Soft', primary: '#6d28d9', accent: '#db2777' },
  { name: 'Esmeralda Lux', primary: '#047857', accent: '#b45309' },
  { name: 'Vinho Editorial', primary: '#881337', accent: '#a16207' },
  { name: 'Noir & Champagne', primary: '#1e293b', accent: '#ca8a04' },
];

const DESIGN_STYLES: Array<{
  id: DesignStyle;
  name: string;
  description: string;
}> = [
  {
    id: 'classico',
    name: 'Clássico',
    description: 'Acolhedor, elegante e harmonioso com banner arredondado e destaque suave.',
  },
  {
    id: 'minimalista',
    name: 'Minimalista',
    description: 'Visual galeria ultra limpo, linhas finas e foco total nos serviços.',
  },
  {
    id: 'sofisticado',
    name: 'Sofisticado',
    description: 'Estética editorial de boutique com contraste refinado e tipografia luxuosa.',
  },
];

export function EntrepreneurDashboard({
  profile,
  subscription,
  onProfileUpdated,
  onOpenPaywall,
  onSignOut,
}: EntrepreneurDashboardProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<SteticService[]>([]);
  const [appointments, setAppointments] = useState<SteticAppointment[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  // Filtro de agendamentos
  const [appointmentFilter, setAppointmentFilter] = useState<'all' | AppointmentStatus>('all');
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null);

  // Modal / Formulário de Serviços (CRUD)
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<SteticService | null>(null);
  const [svcCategory, setSvcCategory] = useState('');
  const [svcName, setSvcName] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcActive, setSvcActive] = useState(true);
  const [savingService, setSavingService] = useState(false);
  const [busyServiceId, setBusyServiceId] = useState<string | null>(null);

  // Configurações / Personalização da Vitrine
  const [studioName, setStudioName] = useState(profile.studio_name);
  const [ownerName, setOwnerName] = useState(profile.owner_name ?? '');
  const [slug, setSlug] = useState(profile.slug);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [instagram, setInstagram] = useState(profile.instagram ?? '');
  const [openingHours, setOpeningHours] = useState(
    profile.opening_hours ?? 'Seg a Sáb • 09:00 às 19:00'
  );
  const [logoUrl, setLogoUrl] = useState(profile.logo_url ?? '');
  const [primaryColor, setPrimaryColor] = useState(profile.primary_color || '#be185d');
  const [accentColor, setAccentColor] = useState(profile.accent_color || '#d97706');
  const [designStyle, setDesignStyle] = useState<DesignStyle>(profile.design_style || 'classico');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    profile.service_categories ?? []
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    try {
      const [cats, svcs, appts] = await Promise.all([
        fetchActiveServiceCategories(),
        fetchMyServices(profile.id),
        fetchMyAppointments(profile.id),
      ]);
      setCategories(cats);
      setServices(svcs);
      setAppointments(appts);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao carregar dados do estúdio.');
    } finally {
      setLoadingData(false);
    }
  }, [profile.id, showToast]);

  useEffect(() => {
    void loadAll();
    return subscribeToServiceCategories(() => {
      void fetchActiveServiceCategories().then(setCategories).catch(console.error);
    });
  }, [loadAll]);

  const evalSub = useMemo(
    () => evaluateSubscription(subscription, profile.email),
    [subscription, profile.email]
  );

  const showcaseUrl = useMemo(() => getShowcaseUrl(profile.slug), [profile.slug]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name);
    }
    return map;
  }, [categories]);

  // Categorias disponíveis para os serviços desta empreendedora
  const studioCategoryOptions = useMemo(() => {
    const allowed = new Set(profile.service_categories ?? []);
    const matched = categories.filter((c) => allowed.has(c.slug));
    // Se alguma categoria selecionada foi desativada depois, ainda exibe no dropdown para não perder histórico
    for (const slugItem of profile.service_categories ?? []) {
      if (!matched.some((c) => c.slug === slugItem)) {
        matched.push({
          id: slugItem,
          name: slugItem,
          slug: slugItem,
          is_active: true,
          sort_order: 999,
          created_at: '',
        });
      }
    }
    return matched;
  }, [categories, profile.service_categories]);

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const kpis = useMemo(() => {
    return {
      today: appointments.filter(
        (a) => a.appointment_date === todayIso && a.status !== 'cancelled'
      ).length,
      pending: appointments.filter((a) => a.status === 'pending').length,
      confirmed: appointments.filter((a) => a.status === 'confirmed').length,
      activeServices: services.filter((s) => s.is_active).length,
    };
  }, [appointments, services, todayIso]);

  const filteredAppointments = useMemo(() => {
    if (appointmentFilter === 'all') return appointments;
    return appointments.filter((a) => a.status === appointmentFilter);
  }, [appointmentFilter, appointments]);

  const handleCopyShowcaseLink = async () => {
    try {
      await navigator.clipboard.writeText(showcaseUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showToast('error', 'Não foi possível copiar automaticamente.');
    }
  };

  // Ações de Agendamentos
  const handleAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    setBusyAppointmentId(id);
    try {
      const updated = await updateAppointmentStatus(id, status);
      setAppointments((prev) => prev.map((a) => (a.id === id ? updated : a)));
      showToast('success', 'Status do agendamento atualizado.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar agendamento.');
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleDeleteAppointment = async (id: string) => {
    if (!window.confirm('Deseja excluir este agendamento do histórico?')) return;
    setBusyAppointmentId(id);
    try {
      await deleteAppointment(id);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
      showToast('success', 'Agendamento removido.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir agendamento.');
    } finally {
      setBusyAppointmentId(null);
    }
  };

  // CRUD de Serviços
  const openCreateService = () => {
    setEditingService(null);
    setSvcCategory(studioCategoryOptions[0]?.slug ?? '');
    setSvcName('');
    setSvcPrice('');
    setSvcDuration('60');
    setSvcDescription('');
    setSvcActive(true);
    setServiceModalOpen(true);
  };

  const openEditService = (svc: SteticService) => {
    setEditingService(svc);
    setSvcCategory(svc.category_slug);
    setSvcName(svc.name);
    setSvcPrice(String(svc.price_brl.toFixed(2)).replace('.', ','));
    setSvcDuration(String(svc.duration_minutes));
    setSvcDescription(svc.description ?? '');
    setSvcActive(svc.is_active);
    setServiceModalOpen(true);
  };

  const handleSaveService = async (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number.parseFloat(svcPrice.replace(',', '.').replace(/[^\d.]/g, ''));
    const numericDuration = Number.parseInt(svcDuration, 10);

    if (!svcCategory) {
      showToast('error', 'Selecione uma categoria para o serviço.');
      return;
    }
    if (!svcName.trim()) {
      showToast('error', 'Informe o nome do serviço.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      showToast('error', 'Informe um preço válido.');
      return;
    }
    if (!Number.isFinite(numericDuration) || numericDuration <= 0) {
      showToast('error', 'Informe uma duração válida em minutos.');
      return;
    }

    setSavingService(true);
    try {
      if (editingService) {
        const updated = await updateStudioService(editingService.id, {
          category_slug: svcCategory,
          name: svcName.trim(),
          description: svcDescription.trim() || null,
          price_brl: Math.round(numericPrice * 100) / 100,
          duration_minutes: numericDuration,
          is_active: svcActive,
        });
        setServices((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        showToast('success', 'Serviço atualizado com sucesso!');
      } else {
        const created = await createStudioService({
          profile_id: profile.id,
          category_slug: svcCategory,
          name: svcName.trim(),
          description: svcDescription.trim() || null,
          price_brl: Math.round(numericPrice * 100) / 100,
          duration_minutes: numericDuration,
          is_active: svcActive,
        });
        setServices((prev) => [...prev, created]);
        showToast('success', 'Novo serviço adicionado à sua vitrine!');
      }
      setServiceModalOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar serviço.');
    } finally {
      setSavingService(false);
    }
  };

  const handleToggleServiceActive = async (svc: SteticService) => {
    setBusyServiceId(svc.id);
    try {
      const updated = await updateStudioService(svc.id, { is_active: !svc.is_active });
      setServices((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao alterar serviço.');
    } finally {
      setBusyServiceId(null);
    }
  };

  const handleDeleteService = async (svc: SteticService) => {
    if (!window.confirm(`Deseja excluir o serviço "${svc.name}"?`)) return;
    setBusyServiceId(svc.id);
    try {
      await deleteStudioService(svc.id);
      setServices((prev) => prev.filter((item) => item.id !== svc.id));
      showToast('success', 'Serviço excluído.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir serviço.');
    } finally {
      setBusyServiceId(null);
    }
  };

  // Upload de Logo e Salvar Configurações da Vitrine
  const handleLogoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploadedUrl = await uploadStudioLogo(profile.id, file);
      setLogoUrl(uploadedUrl);
      showToast('success', 'Logo carregada! Clique em "Salvar Personalização" para aplicar.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao enviar logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!studioName.trim()) {
      showToast('error', 'O nome do estúdio não pode ficar vazio.');
      return;
    }
    if (selectedCategories.length === 0) {
      showToast('error', 'Selecione pelo menos um tipo de serviço.');
      return;
    }

    const cleanSlug = slugify(slug || studioName);
    if (!cleanSlug) {
      showToast('error', 'Informe um slug válido para o link da sua vitrine.');
      return;
    }

    setSavingSettings(true);
    try {
      const updated = await updateMyProfile(profile.id, {
        studio_name: studioName.trim(),
        owner_name: ownerName.trim() || null,
        slug: cleanSlug,
        bio: bio.trim() || null,
        whatsapp: whatsapp.trim() || null,
        address: address.trim() || null,
        instagram: instagram.trim() || null,
        opening_hours: openingHours.trim() || null,
        logo_url: logoUrl.trim() || null,
        primary_color: primaryColor,
        accent_color: accentColor,
        design_style: designStyle,
        service_categories: selectedCategories,
      });
      setSlug(updated.slug);
      onProfileUpdated(updated);
      showToast('success', 'Personalização da vitrine salva com sucesso!');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  };

  const effectivePixPrice = formatCurrencyBrl(getEffectivePriceBrl(subscription));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header Light-Mode */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {profile.logo_url ? (
              <img
                src={profile.logo_url}
                alt={profile.studio_name}
                className="h-10 w-10 rounded-2xl border border-slate-200 object-cover shadow-xs"
              />
            ) : (
              <div
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-xs"
                style={{ backgroundColor: profile.primary_color || '#be185d' }}
              >
                <Sparkles className="h-5 w-5" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                  {profile.studio_name}
                </h1>
                <span className="hidden rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 sm:inline-block">
                  NUVORA Stetic
                </span>
              </div>
              <p className="text-xs text-slate-500">{profile.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status do plano / teste */}
            {evalSub.kind === 'trial' ? (
              <button
                type="button"
                onClick={onOpenPaywall}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
              >
                <Clock className="h-3.5 w-3.5 text-amber-700" />
                Teste grátis: {evalSub.daysRemaining}d • Assinar ({effectivePixPrice})
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Assinatura Ativa
                {evalSub.expiresAt ? ` até ${formatDateBr(evalSub.expiresAt)}` : ''}
              </span>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'settings'
                  ? 'border-rose-700 bg-rose-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Personalizar Vitrine
            </button>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xs ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              )}
              {toast.text}
            </span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Card do Link da Vitrine Pública */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-200/80 bg-gradient-to-r from-white via-rose-50/40 to-amber-50/40 p-5 shadow-xs sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Link da sua Vitrine Pública
            </p>
            <p className="truncate font-mono text-sm font-semibold text-slate-900">{showcaseUrl}</p>
            <p className="text-xs text-slate-500">
              Compartilhe na bio do Instagram e WhatsApp para receber agendamentos sem login.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShowcaseLink()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                copiedLink
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4" />
                  Link Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar Link
                </>
              )}
            </button>

            <a
              href={`/v/${profile.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-800"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir Vitrine
            </a>
          </div>
        </section>

        {/* Navegação de Abas */}
        <nav className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
          {(
            [
              { id: 'overview', label: 'Resumo & Agendamentos', icon: LayoutDashboard },
              { id: 'services', label: `Meus Serviços (${services.length})`, icon: Scissors },
              { id: 'settings', label: 'Configurações & Vitrine', icon: Palette },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:flex-none ${
                  active
                    ? 'bg-rose-700 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ==================== ABA 1: RESUMO & AGENDAMENTOS ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Agendamentos Hoje
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">{kpis.today}</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  Pendentes
                </p>
                <p className="mt-2 text-3xl font-extrabold text-amber-700">{kpis.pending}</p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Confirmados
                </p>
                <p className="mt-2 text-3xl font-extrabold text-emerald-700">{kpis.confirmed}</p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Serviços Ativos
                </p>
                <p className="mt-2 text-3xl font-extrabold text-rose-700">{kpis.activeServices}</p>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Agendamentos Recebidos</h2>
                  <p className="text-xs text-slate-500">
                    Solicitações enviadas pelas suas clientes através da vitrine pública.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'all', label: 'Todos' },
                      { key: 'pending', label: 'Pendentes' },
                      { key: 'confirmed', label: 'Confirmados' },
                      { key: 'completed', label: 'Concluídos' },
                      { key: 'cancelled', label: 'Cancelados' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setAppointmentFilter(f.key)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        appointmentFilter === f.key
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingData ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
                  Carregando agendamentos...
                </div>
              ) : filteredAppointments.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-12 text-center">
                  <Calendar className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">
                    Nenhum agendamento nesta lista ainda
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Cadastre seus serviços e compartilhe o link da sua vitrine com suas clientes!
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {filteredAppointments.map((appt) => {
                    const isBusy = busyAppointmentId === appt.id;
                    const whatsappMessage = `Olá ${appt.client_name}! Aqui é do *${profile.studio_name}*. Sobre seu agendamento de *${appt.service_name}* no dia *${formatDateBr(appt.appointment_date)}* às *${appt.appointment_time}* — horário confirmado!`;
                    return (
                      <div
                        key={appt.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900">{appt.client_name}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                appt.status === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                  : appt.status === 'completed'
                                    ? 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200'
                                    : appt.status === 'cancelled'
                                      ? 'bg-slate-100 text-slate-500'
                                      : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                              }`}
                            >
                              {appt.status === 'pending'
                                ? 'Pendente'
                                : appt.status === 'confirmed'
                                  ? 'Confirmado'
                                  : appt.status === 'completed'
                                    ? 'Concluído'
                                    : 'Cancelado'}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-rose-700">
                            {appt.service_name}
                            {appt.service_price_brl !== null
                              ? ` • ${formatCurrencyBrl(appt.service_price_brl)}`
                              : ''}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              {formatDateBr(appt.appointment_date)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {appt.appointment_time}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-slate-400" />
                              {appt.client_phone}
                            </span>
                          </div>
                          {appt.notes && (
                            <p className="text-xs italic text-slate-500">Obs.: {appt.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={buildWhatsAppUrl(appt.client_phone, whatsappMessage)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          {appt.status !== 'confirmed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAppointmentStatus(appt.id, 'confirmed')}
                              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              Confirmar
                            </button>
                          )}

                          {appt.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAppointmentStatus(appt.id, 'completed')}
                              className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                            >
                              Concluir
                            </button>
                          )}

                          {appt.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAppointmentStatus(appt.id, 'cancelled')}
                              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              Cancelar
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteAppointment(appt.id)}
                            className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-50"
                            title="Excluir agendamento"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== ABA 2: GESTÃO DE SERVIÇOS (CRUD) ==================== */}
        {activeTab === 'services' && (
          <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Catálogo de Serviços</h2>
                <p className="text-xs text-slate-500">
                  Cadastre os serviços que aparecerão na sua vitrine dentro das categorias
                  escolhidas.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateService}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-rose-800"
              >
                <Plus className="h-4 w-4" />
                Novo Serviço
              </button>
            </div>

            {services.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center">
                <Scissors className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Você ainda não cadastrou nenhum serviço
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Clique em "Novo Serviço" para adicionar preços, durações e descrições à sua
                  vitrine.
                </p>
                <button
                  type="button"
                  onClick={openCreateService}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-800"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar primeiro serviço
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {services.map((svc) => {
                  const isBusy = busyServiceId === svc.id;
                  return (
                    <div
                      key={svc.id}
                      className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-xs transition ${
                        svc.is_active
                          ? 'border-slate-200 hover:border-slate-300'
                          : 'border-slate-200/70 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                            {categoryMap.get(svc.category_slug) ?? svc.category_slug}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              svc.is_active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {svc.is_active ? 'Ativo' : 'Oculto'}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-bold text-slate-900">{svc.name}</h3>
                        {svc.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                            {svc.description}
                          </p>
                        )}

                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                          <span className="text-lg font-extrabold text-slate-900">
                            {formatCurrencyBrl(svc.price_brl)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                            <Clock className="h-3.5 w-3.5" />
                            {svc.duration_minutes} min
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditService(svc)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleServiceActive(svc)}
                          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          {svc.is_active ? 'Desativar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteService(svc)}
                          className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                          title="Excluir serviço"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== ABA 3: CONFIGURAÇÕES & PERSONALIZAÇÃO DA VITRINE ==================== */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              {/* Identidade e Informações do Estúdio */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="text-lg font-bold text-slate-900">Dados do Estúdio</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Essas informações aparecem no cabeçalho da sua vitrine pública e nas mensagens do
                  WhatsApp.
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Nome do Estúdio *
                    </label>
                    <input
                      type="text"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Seu Nome
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      WhatsApp para Agendamentos
                    </label>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Link da Vitrine (slug) *
                    </label>
                    <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100">
                      <span className="bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-500">
                        /v/
                      </span>
                      <input
                        type="text"
                        required
                        value={slug}
                        onChange={(e) => setSlug(slugify(e.target.value))}
                        className="w-full border-0 bg-white px-2.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Horário de Atendimento
                    </label>
                    <input
                      type="text"
                      value={openingHours}
                      onChange={(e) => setOpeningHours(e.target.value)}
                      placeholder="Seg a Sáb • 09:00 às 19:00"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Endereço / Cidade
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ex.: Centro, São Paulo - SP"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Bio Curta
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Conte um pouco sobre seu estúdio e diferenciais..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Instagram (opcional)
                    </label>
                    <input
                      type="text"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      placeholder="@seuestudio"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <CategoryMultiSelect
                      categories={categories}
                      selectedSlugs={selectedCategories}
                      onChange={setSelectedCategories}
                      label="Tipos de Serviço exibidos na Vitrine"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Logo, Paleta de Cores e Estilo da Vitrine */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Personalização Visual da Vitrine
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Envie sua logo, escolha a paleta de cores e selecione o design ideal para o seu
                    estúdio.
                  </p>
                </div>

                {/* Upload ou URL da Logo */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="block text-sm font-semibold text-slate-700">
                    Logo do Estúdio (Upload ou URL)
                  </label>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-300 bg-white">
                      {logoUrl ? (
                        <img src={logoUrl} alt="Preview Logo" className="h-full w-full object-cover" />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-slate-400" />
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">
                          {uploadingLogo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {uploadingLogo ? 'Enviando...' : 'Fazer Upload da Logo'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleLogoFileChange}
                            className="hidden"
                          />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl('')}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Remover logo
                          </button>
                        )}
                      </div>

                      <input
                        type="url"
                        value={logoUrl}
                        onChange={(e) => setLogoUrl(e.target.value)}
                        placeholder="Ou cole a URL da imagem (https://...)"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Paleta de Cores */}
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-slate-700">
                    Paleta de Cores
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setPrimaryColor(preset.primary);
                          setAccentColor(preset.accent);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400"
                      >
                        <span className="flex -space-x-1">
                          <span
                            className="h-4 w-4 rounded-full ring-2 ring-white"
                            style={{ backgroundColor: preset.primary }}
                          />
                          <span
                            className="h-4 w-4 rounded-full ring-2 ring-white"
                            style={{ backgroundColor: preset.accent }}
                          />
                        </span>
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Cor Primária
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                        />
                        <input
                          type="text"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Cor de Destaque
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                        />
                        <input
                          type="text"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Estilo / Design da Vitrine */}
                <div className="space-y-2.5">
                  <label className="block text-sm font-semibold text-slate-700">
                    Estilo / Design da Vitrine
                  </label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {DESIGN_STYLES.map((styleOpt) => {
                      const active = designStyle === styleOpt.id;
                      return (
                        <button
                          key={styleOpt.id}
                          type="button"
                          onClick={() => setDesignStyle(styleOpt.id)}
                          className={`rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-rose-600 bg-rose-50/70 ring-2 ring-rose-100'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{styleOpt.name}</span>
                            {active && <CheckCircle2 className="h-4 w-4 text-rose-700" />}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {styleOpt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-rose-800 disabled:opacity-60"
                  >
                    {savingSettings ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        Salvar Personalização
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Coluna Preview ao Vivo */}
            <div className="space-y-4 lg:col-span-4">
              <div className="sticky top-24 space-y-4">
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Pré-visualização ao vivo ({designStyle})
                  </p>
                  <div
                    className={`overflow-hidden border transition ${
                      designStyle === 'minimalista'
                        ? 'rounded-xl border-slate-200 bg-white'
                        : designStyle === 'sofisticado'
                          ? 'rounded-2xl border-slate-800 bg-slate-950 text-white'
                          : 'rounded-3xl border-slate-200 bg-white shadow-sm'
                    }`}
                  >
                    <div
                      className="p-5"
                      style={{
                        background:
                          designStyle === 'minimalista'
                            ? '#ffffff'
                            : designStyle === 'sofisticado'
                              ? `linear-gradient(135deg, ${primaryColor}, #0f172a)`
                              : `linear-gradient(135deg, ${hexToRgba(primaryColor, 0.14)}, ${hexToRgba(accentColor, 0.14)})`,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Logo"
                            className="h-12 w-12 rounded-2xl border border-white/60 object-cover shadow-xs"
                          />
                        ) : (
                          <div
                            className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-xs"
                            style={{ backgroundColor: primaryColor }}
                          >
                            <Sparkles className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p
                            className={`truncate font-bold ${
                              designStyle === 'sofisticado'
                                ? 'font-serif-display text-xl text-white'
                                : 'text-base text-slate-900'
                            }`}
                          >
                            {studioName || 'Seu Estúdio'}
                          </p>
                          <p
                            className={`truncate text-xs ${
                              designStyle === 'sofisticado' ? 'text-slate-200' : 'text-slate-600'
                            }`}
                          >
                            {openingHours || 'Seg a Sáb • 09:00 às 19:00'}
                          </p>
                        </div>
                      </div>
                      <p
                        className={`mt-3 line-clamp-2 text-xs ${
                          designStyle === 'sofisticado' ? 'text-slate-200' : 'text-slate-600'
                        }`}
                      >
                        {bio || 'Sua bio curta aparecerá aqui na vitrine pública.'}
                      </p>
                    </div>

                    <div className="space-y-2.5 bg-white p-4 text-slate-900">
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCategories.slice(0, 3).map((s, idx) => (
                          <span
                            key={s}
                            className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                            style={
                              idx === 0
                                ? { backgroundColor: primaryColor, color: '#ffffff' }
                                : {
                                    backgroundColor: hexToRgba(primaryColor, 0.1),
                                    color: primaryColor,
                                  }
                            }
                          >
                            {categoryMap.get(s) ?? s}
                          </span>
                        ))}
                      </div>

                      <div className="rounded-xl border border-slate-200 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">
                            Exemplo de Serviço
                          </span>
                          <span
                            className="text-xs font-extrabold"
                            style={{ color: accentColor }}
                          >
                            R$ 85,00
                          </span>
                        </div>
                        <button
                          type="button"
                          className="mt-2.5 w-full rounded-lg py-1.5 text-center text-[11px] font-bold text-white"
                          style={{ backgroundColor: primaryColor }}
                        >
                          Agendar horário
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card de Assinatura */}
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Minha Assinatura
                    </span>
                    <CreditCard className="h-4 w-4 text-rose-700" />
                  </div>
                  <p className="mt-2 text-lg font-extrabold text-slate-900">
                    {effectivePixPrice} <span className="text-xs font-medium text-slate-500">/mês</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Status: <strong>{evalSub.label}</strong>
                    {evalSub.expiresAt ? ` • Até ${formatDateBr(evalSub.expiresAt)}` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenPaywall}
                    className="mt-3 w-full rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-bold text-rose-800 transition hover:bg-rose-100"
                  >
                    Gerar Pix / Renovar Assinatura
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </main>

      {/* Modal Criar / Editar Serviço */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingService ? 'Editar Serviço' : 'Novo Serviço'}
              </h3>
              <button
                type="button"
                onClick={() => setServiceModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Tipo de Serviço *
                </label>
                <select
                  required
                  value={svcCategory}
                  onChange={(e) => setSvcCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                >
                  <option value="">Selecione uma categoria...</option>
                  {studioCategoryOptions.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Nome do Serviço *
                </label>
                <input
                  type="text"
                  required
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  placeholder="Ex.: Design de Sobrancelha com Henna"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Preço (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder="75,00"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Duração (min) *
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    required
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={3}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Detalhes do procedimento, produtos utilizados..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={svcActive}
                  onChange={(e) => setSvcActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-rose-700"
                />
                Serviço visível para agendamento na vitrine pública
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingService}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-60"
                >
                  {savingService ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Salvar Serviço
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
