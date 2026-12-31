import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  BellRing,
  Calendar,
  Camera,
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
  RotateCcw,
  Save,
  Scissors,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { NEON_PALETTE_PRESETS } from '../data/demoData';
import {
  fetchActiveServiceCategories,
  subscribeToServiceCategories,
} from '../services/categoryService';
import {
  enablePushNotificationsForUser,
  getCurrentPushStatus,
  sendTestPushNotification,
  showLocalAppointmentNotification,
  syncPushSubscriptionIfPermitted,
} from '../services/pushService';
import {
  createManualCompletedSale,
  createStudioService,
  deleteAppointment,
  deleteStudioService,
  fetchMyAppointments,
  fetchMyServices,
  subscribeToMyAppointments,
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
  getBrandCssVars,
  getShowcaseUrl,
  hexToRgba,
  slugify,
} from '../utils/format';
import { CategoryAmbientBackground } from './CategoryAmbientBackground';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { InstallAppButton } from './InstallAppButton';
import { SalesDashboard } from './SalesDashboard';

interface EntrepreneurDashboardProps {
  profile: SteticProfile;
  subscription: SubscriptionRecord | null;
  accessToken: string;
  onProfileUpdated: (profile: SteticProfile) => void;
  onOpenPaywall: () => void;
  onSignOut: () => Promise<void>;
}

type ActiveTab = 'overview' | 'sales' | 'services' | 'settings';

const DESIGN_STYLES: Array<{
  id: DesignStyle;
  name: string;
  description: string;
}> = [
  {
    id: 'classico',
    name: 'Clássico',
    description: 'Vitrificado acolhedor com brilho suave neon e cards arredondados.',
  },
  {
    id: 'minimalista',
    name: 'Minimalista',
    description: 'Visual galeria escuro limpo, linhas finas e foco total nos serviços.',
  },
  {
    id: 'sofisticado',
    name: 'Sofisticado',
    description: 'Boutique editorial luxuosa com tipografia serifada e aura neon.',
  },
];

export function EntrepreneurDashboard({
  profile,
  subscription,
  accessToken,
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

  // Estado das notificações Push no celular
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  const [appointmentFilter, setAppointmentFilter] = useState<'all' | AppointmentStatus>('all');
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null);

  // Modal de Serviços (CRUD)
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

  // Modal dedicado "Mudar paleta de cores" (isolado por usuária!)
  const [paletteModalOpen, setPaletteModalOpen] = useState(false);
  const [savingPalette, setSavingPalette] = useState(false);

  // Modal rápido de Logo (atualiza Painel Admin + Vitrine Pública instantaneamente)
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [savingLogo, setSavingLogo] = useState(false);

  // Configurações / Personalização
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
  const [primaryColor, setPrimaryColor] = useState(profile.primary_color || '#ff2e88');
  const [accentColor, setAccentColor] = useState(profile.accent_color || '#fb7185');
  const [designStyle, setDesignStyle] = useState<DesignStyle>(profile.design_style || 'sofisticado');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    profile.service_categories ?? []
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Paleta CSS isolada exclusivamente para esta cliente logada
  const userBrandVars = useMemo(
    () => getBrandCssVars(primaryColor, accentColor) as CSSProperties,
    [primaryColor, accentColor]
  );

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
    const unsubCategories = subscribeToServiceCategories(() => {
      void fetchActiveServiceCategories().then(setCategories).catch(console.error);
    });
    const unsubAppointments = subscribeToMyAppointments(profile.id, (incoming) => {
      setAppointments((prev) => {
        if (prev.some((a) => a.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
      if (incoming.status === 'pending') {
        showToast(
          'success',
          `Novo agendamento: ${incoming.client_name} — ${incoming.service_name} (${formatDateBr(incoming.appointment_date)} às ${incoming.appointment_time})`
        );
        void showLocalAppointmentNotification(
          `💖 Novo Agendamento — ${profile.studio_name}`,
          `${incoming.client_name} agendou ${incoming.service_name} para ${formatDateBr(incoming.appointment_date)} às ${incoming.appointment_time}.`
        );
      }
    });

    // Sincroniza notificações push automaticamente se já autorizadas
    void getCurrentPushStatus().then(async (st) => {
      if (st.subscribed) {
        setPushSubscribed(true);
        await syncPushSubscriptionIfPermitted(profile.id);
      } else if (st.permission === 'granted') {
        const synced = await syncPushSubscriptionIfPermitted(profile.id);
        setPushSubscribed(synced);
      }
    });

    return () => {
      unsubCategories();
      unsubAppointments();
    };
  }, [loadAll, profile.id, profile.studio_name, showToast]);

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

  const studioCategoryOptions = useMemo(() => {
    const allowed = new Set(profile.service_categories ?? []);
    const matched = categories.filter((c) => allowed.has(c.slug));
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
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const kpis = useMemo(
    () => ({
      today: appointments.filter(
        (a) => a.appointment_date === todayIso && a.status !== 'cancelled'
      ).length,
      pending: appointments.filter((a) => a.status === 'pending').length,
      confirmed: appointments.filter((a) => a.status === 'confirmed').length,
      activeServices: services.filter((s) => s.is_active).length,
    }),
    [appointments, services, todayIso]
  );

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

  // Salva apenas a paleta desta usuária (isolado no stetic_profiles dela)
  const handleSavePaletteOnly = async () => {
    setSavingPalette(true);
    try {
      const updated = await updateMyProfile(profile.id, {
        primary_color: primaryColor,
        accent_color: accentColor,
      });
      onProfileUpdated(updated);
      setPaletteModalOpen(false);
      showToast(
        'success',
        'Sua paleta de cores pessoal foi salva! Apenas o seu painel e a sua vitrine usam essas cores.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar paleta.');
    } finally {
      setSavingPalette(false);
    }
  };

  // Upload da Logo (salva automaticamente para aparecer no Painel Admin e na Vitrine Pública)
  const handleLogoFileChange = async (e: ChangeEvent<HTMLInputElement>, autoPersist = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploadedUrl = await uploadStudioLogo(profile.id, file);
      setLogoUrl(uploadedUrl);
      if (autoPersist) {
        const updated = await updateMyProfile(profile.id, { logo_url: uploadedUrl });
        onProfileUpdated(updated);
        showToast('success', 'Logo atualizada no seu Painel Admin e na sua Vitrine Pública!');
      } else {
        showToast('success', 'Logo carregada! Clique em "Salvar Personalização" para aplicar.');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao enviar logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveLogoQuick = async (urlToSave: string) => {
    setSavingLogo(true);
    try {
      const updated = await updateMyProfile(profile.id, {
        logo_url: urlToSave.trim() || null,
      });
      setLogoUrl(updated.logo_url ?? '');
      onProfileUpdated(updated);
      setLogoModalOpen(false);
      showToast(
        'success',
        updated.logo_url
          ? 'Logo salva! Já está visível no seu Painel Admin e na sua Vitrine Pública.'
          : 'Logo removida do painel e da vitrine.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar logo.');
    } finally {
      setSavingLogo(false);
    }
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const result = await enablePushNotificationsForUser(profile.id);
      if (result.ok) {
        setPushSubscribed(true);
        showToast('success', result.message);
      } else {
        showToast('error', result.message);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao ativar notificações.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    try {
      const res = await sendTestPushNotification(accessToken);
      if (res.sent > 0) {
        showToast(
          'success',
          `Notificação de teste enviada para ${res.sent} aparelho(s)! Confira a barra do seu celular.`
        );
      } else {
        showToast(
          'error',
          res.message ||
            'Nenhum aparelho inscrito ainda. Clique em "Ativar notificações no celular" primeiro.'
        );
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao testar notificação.');
    } finally {
      setTestingPush(false);
    }
  };

  const handleCreateManualSale = async (payload: {
    serviceId: string | null;
    serviceName: string;
    priceBrl: number;
    categorySlug: string | null;
    clientName: string;
    clientPhone: string;
    date: string;
    time: string;
    notes?: string;
  }) => {
    const created = await createManualCompletedSale({
      profile_id: profile.id,
      service_id: payload.serviceId,
      service_name: payload.serviceName,
      service_price_brl: payload.priceBrl,
      category_slug: payload.categorySlug,
      client_name: payload.clientName,
      client_phone: payload.clientPhone,
      appointment_date: payload.date,
      appointment_time: payload.time,
      notes: payload.notes,
    });
    setAppointments((prev) => [created, ...prev]);
    showToast('success', `Venda "${created.service_name}" registrada no Dashboard!`);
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
      showToast('success', 'Personalização salva no Painel Admin e na Vitrine Pública!');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  };

  const effectivePixPrice = formatCurrencyBrl(getEffectivePriceBrl(subscription));

  return (
    <div
      style={userBrandVars}
      className="relative min-h-screen text-zinc-100"
    >
      {/* Fundo dinâmico exclusivo com fotos das categorias escolhidas pela cliente */}
      <CategoryAmbientBackground
        categorySlugs={selectedCategories}
        primaryColor={primaryColor}
        accentColor={accentColor}
        variant="admin"
      />

      <div className="relative z-10">
      {/* Header Vitrificado com Logo Clicável e Botão "Mudar paleta de cores" */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09070f]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3.5">
            {/* Logo da Cliente (clique para enviar/alterar logo diretamente) */}
            <button
              type="button"
              onClick={() => setLogoModalOpen(true)}
              className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-black/50 shadow-lg transition hover:border-rose-400/70"
              style={{ boxShadow: `0 0 18px ${hexToRgba(primaryColor, 0.28)}` }}
              title="Clique para inserir ou alterar a logo do seu estúdio"
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={profile.studio_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-white"
                  style={{
                    background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
                  }}
                >
                  <Sparkles className="h-5 w-5" />
                </div>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/65 opacity-0 transition group-hover:opacity-100">
                <Camera className="h-4 w-4 text-white" />
              </span>
            </button>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white sm:text-lg">
                  {profile.studio_name}
                </h1>
                <span
                  className="hidden rounded-full px-2.5 py-0.5 text-[11px] font-bold sm:inline-block"
                  style={{
                    backgroundColor: hexToRgba(primaryColor, 0.2),
                    color: '#ffe4ef',
                    border: `1px solid ${hexToRgba(primaryColor, 0.4)}`,
                  }}
                >
                  NUVORA Stetic
                </span>
              </div>
              <p className="text-xs text-zinc-400">{profile.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {evalSub.kind === 'trial' ? (
              <button
                type="button"
                onClick={onOpenPaywall}
                className="btn-glass inline-flex items-center gap-1.5 rounded-xl border-amber-400/35 px-3 py-2 text-xs font-bold text-amber-200"
              >
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                Teste: {evalSub.daysRemaining}d • Assinar ({effectivePixPrice})
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Ativo{evalSub.expiresAt ? ` até ${formatDateBr(evalSub.expiresAt)}` : ''}
              </span>
            )}

            {/* Botão PWA: Instalar aplicativo no celular */}
            <InstallAppButton />

            {/* Botão rápido de Logo */}
            <button
              type="button"
              onClick={() => setLogoModalOpen(true)}
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Camera className="h-3.5 w-3.5" style={{ color: primaryColor }} />
              {logoUrl ? 'Alterar Logo' : 'Inserir Logo'}
            </button>

            {/* Botão dedicado "Mudar paleta de cores" (isolado por cliente) */}
            <button
              type="button"
              onClick={() => setPaletteModalOpen(true)}
              className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Palette className="h-3.5 w-3.5" />
              Mudar paleta de cores
            </button>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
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
            className={`glass-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-medium ${
              toast.type === 'success'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                : 'border-red-400/40 bg-red-500/15 text-red-100'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              )}
              {toast.text}
            </span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4 text-zinc-400 hover:text-white" />
            </button>
          </div>
        )}

        {/* Barra de Notificações no Celular + Link da Vitrine Pública */}
        <section className="grid gap-4 lg:grid-cols-12">
          <div className="glass-card glass-card-hover flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center lg:col-span-7">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider neon-text">
                Link da sua Vitrine Pública
              </p>
              <p className="truncate font-mono text-sm font-semibold text-white">{showcaseUrl}</p>
              <p className="text-xs text-zinc-400">
                Compartilhe na bio do Instagram e WhatsApp para receber agendamentos sem login.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyShowcaseLink()}
                className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Copiado!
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
                className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir Vitrine
              </a>
            </div>
          </div>

          <div className="glass-card glass-card-hover flex flex-col justify-between gap-3 rounded-3xl p-5 sm:flex-row sm:items-center lg:col-span-5">
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                {pushSubscribed ? (
                  <BellRing className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Bell className="h-3.5 w-3.5 text-rose-400" />
                )}
                Notificações no Celular
              </p>
              <p className="text-xs leading-relaxed text-zinc-300">
                {pushSubscribed
                  ? 'Ativo! Todo novo agendamento chegará na barra de notificações do seu celular.'
                  : 'Ative para receber alertas na barra de notificações do celular a cada agendamento.'}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              {!pushSubscribed ? (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleEnablePush()}
                  className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:opacity-60"
                >
                  {pushBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bell className="h-3.5 w-3.5" />
                  )}
                  Ativar notificações
                </button>
              ) : (
                <button
                  type="button"
                  disabled={testingPush}
                  onClick={() => void handleTestPush()}
                  className="btn-glass inline-flex items-center gap-1.5 rounded-xl border-emerald-400/40 px-3.5 py-2.5 text-xs font-bold text-emerald-200 disabled:opacity-60"
                >
                  {testingPush ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  Testar alerta
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Navegação de Abas */}
        <nav className="glass-panel flex flex-wrap gap-2 rounded-2xl p-1.5">
          {(
            [
              { id: 'overview', label: 'Resumo & Agendamentos', icon: LayoutDashboard },
              { id: 'sales', label: 'Dashboard de Vendas', icon: BarChart3 },
              { id: 'services', label: `Meus Serviços (${services.length})`, icon: Scissors },
              { id: 'settings', label: 'Configurações & Vitrine', icon: Settings },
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
                  active ? 'btn-neon' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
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
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Agendamentos Hoje
                </p>
                <p className="mt-2 text-3xl font-extrabold text-white">{kpis.today}</p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl border-amber-500/25 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Pendentes
                </p>
                <p className="mt-2 text-3xl font-extrabold text-amber-300">{kpis.pending}</p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl border-emerald-500/25 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Confirmados
                </p>
                <p className="mt-2 text-3xl font-extrabold text-emerald-300">{kpis.confirmed}</p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider neon-text">
                  Serviços Ativos
                </p>
                <p className="mt-2 text-3xl font-extrabold text-white">{kpis.activeServices}</p>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-bold text-white">Agendamentos Recebidos</h2>
                  <p className="text-xs text-zinc-400">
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
                        appointmentFilter === f.key ? 'btn-neon' : 'btn-glass'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingData ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" style={{ color: primaryColor }} />
                  Carregando agendamentos...
                </div>
              ) : filteredAppointments.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-black/30 py-12 text-center">
                  <Calendar className="mx-auto h-10 w-10 text-zinc-600" />
                  <p className="mt-3 text-sm font-semibold text-zinc-200">
                    Nenhum agendamento nesta lista ainda
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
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
                        className="glass-card glass-card-hover flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">{appt.client_name}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                appt.status === 'confirmed'
                                  ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                  : appt.status === 'completed'
                                    ? 'border border-sky-400/40 bg-sky-500/15 text-sky-300'
                                    : appt.status === 'cancelled'
                                      ? 'border border-white/15 bg-white/5 text-zinc-400'
                                      : 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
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
                          <p className="text-sm font-semibold neon-text">
                            {appt.service_name}
                            {appt.service_price_brl !== null
                              ? ` • ${formatCurrencyBrl(appt.service_price_brl)}`
                              : ''}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatDateBr(appt.appointment_date)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {appt.appointment_time}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" />
                              {appt.client_phone}
                            </span>
                          </div>
                          {appt.notes && (
                            <p className="text-xs italic text-zinc-400">Obs.: {appt.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={buildWhatsAppUrl(appt.client_phone, whatsappMessage)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:-translate-y-0.5 hover:bg-emerald-500"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          {/* Fluxo correto: Pendente -> Confirmar -> Concluir -> Concluído */}
                          {appt.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAppointmentStatus(appt.id, 'confirmed')}
                                className="btn-glass rounded-xl border-emerald-400/35 px-3 py-2 text-xs font-bold text-emerald-300 disabled:opacity-50"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAppointmentStatus(appt.id, 'cancelled')}
                                className="btn-glass rounded-xl px-3 py-2 text-xs font-semibold text-zinc-300 disabled:opacity-50"
                              >
                                Cancelar
                              </button>
                            </>
                          )}

                          {appt.status === 'confirmed' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAppointmentStatus(appt.id, 'completed')}
                                className="btn-glass rounded-xl border-sky-400/40 px-3 py-2 text-xs font-bold text-sky-300 disabled:opacity-50"
                              >
                                Concluir
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAppointmentStatus(appt.id, 'cancelled')}
                                className="btn-glass rounded-xl px-3 py-2 text-xs font-semibold text-zinc-300 disabled:opacity-50"
                              >
                                Cancelar
                              </button>
                            </>
                          )}

                          {appt.status === 'completed' && (
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              Concluído
                            </span>
                          )}

                          {appt.status === 'cancelled' && (
                            <span className="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-400">
                              Cancelado
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteAppointment(appt.id)}
                            className="rounded-xl border border-red-500/35 bg-red-500/15 p-2 text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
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

        {/* ==================== ABA 1.5: DASHBOARD DE VENDAS ==================== */}
        {activeTab === 'sales' && (
          <SalesDashboard
            appointments={appointments}
            services={services}
            categories={categories}
            primaryColor={primaryColor}
            accentColor={accentColor}
            onCreateManualSale={handleCreateManualSale}
          />
        )}

        {/* ==================== ABA 2: GESTÃO DE SERVIÇOS (CRUD) ==================== */}
        {activeTab === 'services' && (
          <div className="space-y-5">
            <div className="glass-panel flex flex-col justify-between gap-3 rounded-3xl p-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-white">Catálogo de Serviços</h2>
                <p className="text-xs text-zinc-400">
                  Cadastre os serviços que aparecerão na sua vitrine dentro das categorias
                  escolhidas.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateService}
                className="btn-neon inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
              >
                <Plus className="h-4 w-4" />
                Novo Serviço
              </button>
            </div>

            {services.length === 0 ? (
              <div className="glass-panel rounded-3xl py-14 text-center">
                <Scissors className="mx-auto h-10 w-10 text-zinc-600" />
                <p className="mt-3 text-sm font-semibold text-zinc-200">
                  Você ainda não cadastrou nenhum serviço
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Clique em &quot;Novo Serviço&quot; para adicionar preços, durações e descrições à
                  sua vitrine.
                </p>
                <button
                  type="button"
                  onClick={openCreateService}
                  className="btn-neon mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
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
                      className={`glass-card glass-card-hover flex flex-col justify-between rounded-3xl p-5 ${
                        svc.is_active ? '' : 'opacity-60'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                            style={{
                              backgroundColor: hexToRgba(primaryColor, 0.2),
                              color: '#ffe4ef',
                              border: `1px solid ${hexToRgba(primaryColor, 0.4)}`,
                            }}
                          >
                            {categoryMap.get(svc.category_slug) ?? svc.category_slug}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              svc.is_active
                                ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                                : 'border border-white/15 bg-white/5 text-zinc-400'
                            }`}
                          >
                            {svc.is_active ? 'Ativo' : 'Oculto'}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-bold text-white">{svc.name}</h3>
                        {svc.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                            {svc.description}
                          </p>
                        )}

                        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                          <span className="text-lg font-extrabold neon-text">
                            {formatCurrencyBrl(svc.price_brl)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400">
                            <Clock className="h-3.5 w-3.5" />
                            {svc.duration_minutes} min
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditService(svc)}
                          className="btn-glass inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleServiceActive(svc)}
                          className="btn-glass rounded-xl px-3 py-2 text-xs font-semibold text-amber-200"
                        >
                          {svc.is_active ? 'Desativar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteService(svc)}
                          className="rounded-xl border border-red-500/35 bg-red-500/15 p-2 text-red-300 transition hover:bg-red-500/25"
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

        {/* ==================== ABA 3: CONFIGURAÇÕES & PERSONALIZAÇÃO ==================== */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="glass-panel rounded-3xl p-6">
                <h2 className="text-lg font-bold text-white">Dados do Estúdio</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Essas informações aparecem no cabeçalho da sua vitrine pública e nas mensagens do
                  WhatsApp.
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Nome do Estúdio *
                    </label>
                    <input
                      type="text"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Seu Nome
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      WhatsApp para Agendamentos
                    </label>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Link da Vitrine (slug) *
                    </label>
                    <div className="input-glass flex items-center overflow-hidden rounded-xl">
                      <span className="border-r border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-zinc-400">
                        /v/
                      </span>
                      <input
                        type="text"
                        required
                        value={slug}
                        onChange={(e) => setSlug(slugify(e.target.value))}
                        className="w-full border-0 bg-transparent px-2.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Horário de Atendimento
                    </label>
                    <input
                      type="text"
                      value={openingHours}
                      onChange={(e) => setOpeningHours(e.target.value)}
                      placeholder="Seg a Sáb • 09:00 às 19:00"
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Endereço / Cidade
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Ex.: Centro, São Paulo - SP"
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Bio Curta
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Conte um pouco sobre seu estúdio e diferenciais..."
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                      Instagram (opcional)
                    </label>
                    <input
                      type="text"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      placeholder="@seuestudio"
                      className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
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

              {/* Logo, Paleta Individual e Estilo */}
              <div className="glass-panel space-y-6 rounded-3xl p-6">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Logo, Paleta de Cores & Estilo da Vitrine
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Sua logo aparece automaticamente no topo do seu Painel Admin e na sua Vitrine
                    Pública. Sua paleta de cores é individual e não afeta outras usuárias.
                  </p>
                </div>

                {/* Upload ou URL da Logo */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-black/35 p-4">
                  <label className="block text-sm font-semibold text-zinc-200">
                    Logo do Estúdio (Painel Admin + Vitrine Pública)
                  </label>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-black/60">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Preview Logo"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-zinc-500" />
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <label className="btn-neon inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold">
                          {uploadingLogo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {uploadingLogo ? 'Enviando...' : 'Fazer Upload da Logo'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleLogoFileChange(e, false)}
                            className="hidden"
                          />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl('')}
                            className="btn-glass rounded-xl px-3 py-2 text-xs font-semibold"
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
                        className="input-glass w-full rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Paleta de Cores */}
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-zinc-200">
                    Sua Paleta de Cores Pessoal
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {NEON_PALETTE_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setPrimaryColor(preset.primary);
                          setAccentColor(preset.accent);
                        }}
                        className="btn-glass inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold"
                      >
                        <span
                          className="h-4 w-4 rounded-full"
                          style={{
                            background: `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`,
                          }}
                        />
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-400">
                        Cor Neon Principal
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                        />
                        <input
                          type="text"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="input-glass flex-1 rounded-xl px-3 py-2 font-mono text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-400">
                        Cor de Destaque
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                        />
                        <input
                          type="text"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="input-glass flex-1 rounded-xl px-3 py-2 font-mono text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Estilo / Design */}
                <div className="space-y-2.5">
                  <label className="block text-sm font-semibold text-zinc-200">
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
                          className={`glass-card glass-card-hover rounded-2xl p-4 text-left ${
                            active ? 'border-rose-400/70' : ''
                          }`}
                          style={
                            active
                              ? {
                                  borderColor: primaryColor,
                                  boxShadow: `0 0 20px ${hexToRgba(primaryColor, 0.25)}`,
                                }
                              : undefined
                          }
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{styleOpt.name}</span>
                            {active && (
                              <CheckCircle2 className="h-4 w-4" style={{ color: primaryColor }} />
                            )}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                            {styleOpt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end border-t border-white/10 pt-4">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="btn-neon inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-60"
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
                <div className="glass-panel rounded-3xl p-5">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Pré-visualização ({designStyle})
                  </p>
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0b0912]">
                    <div
                      className="p-5"
                      style={{
                        background: `linear-gradient(135deg, ${hexToRgba(primaryColor, 0.28)}, rgba(11,9,18,0.95))`,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Logo"
                            className="h-12 w-12 rounded-2xl border border-white/25 object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                            style={{ backgroundColor: primaryColor }}
                          >
                            <Sparkles className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-serif-display text-xl font-bold text-white">
                            {studioName || 'Seu Estúdio'}
                          </p>
                          <p className="truncate text-xs text-zinc-300">
                            {openingHours || 'Seg a Sáb • 09:00 às 19:00'}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-xs text-zinc-300">
                        {bio || 'Sua bio curta aparecerá aqui na vitrine pública.'}
                      </p>
                    </div>

                    <div className="space-y-2.5 p-4">
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCategories.slice(0, 3).map((s, idx) => (
                          <span
                            key={s}
                            className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                            style={
                              idx === 0
                                ? { backgroundColor: primaryColor, color: '#ffffff' }
                                : {
                                    backgroundColor: hexToRgba(primaryColor, 0.18),
                                    color: '#ffe4ef',
                                  }
                            }
                          >
                            {categoryMap.get(s) ?? s}
                          </span>
                        ))}
                      </div>

                      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">Exemplo de Serviço</span>
                          <span className="text-xs font-extrabold neon-text">R$ 85,00</span>
                        </div>
                        <div
                          className="mt-2.5 w-full rounded-lg py-1.5 text-center text-[11px] font-bold text-white"
                          style={{
                            background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
                          }}
                        >
                          Agendar horário
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Minha Assinatura */}
                <div className="glass-panel rounded-3xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Minha Assinatura
                    </span>
                    <CreditCard className="h-4 w-4" style={{ color: primaryColor }} />
                  </div>
                  <p className="mt-2 text-lg font-extrabold text-white">
                    {effectivePixPrice}{' '}
                    <span className="text-xs font-medium text-zinc-400">/mês</span>
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    Status: <strong className="text-white">{evalSub.label}</strong>
                    {evalSub.expiresAt ? ` • Até ${formatDateBr(evalSub.expiresAt)}` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenPaywall}
                    className="btn-glass mt-3 w-full rounded-xl py-2 text-xs font-bold"
                  >
                    Gerar Pix / Renovar Assinatura
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </main>

      {/* ==================== MODAL DEDICADO: MUDAR PALETA DE CORES ==================== */}
      {paletteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <Palette className="h-5 w-5" style={{ color: primaryColor }} />
                Mudar paleta de cores
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPrimaryColor(profile.primary_color || '#ff2e88');
                  setAccentColor(profile.accent_color || '#fb7185');
                  setPaletteModalOpen(false);
                }}
              >
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Personalize as cores exclusivas do <strong>seu</strong> Painel Admin e da{' '}
              <strong>sua</strong> Vitrine Pública. Essas alterações valem apenas para sua conta (
              {profile.email}) e não afetam nenhuma outra usuária.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {NEON_PALETTE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primary);
                    setAccentColor(preset.accent);
                  }}
                  className="btn-glass flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold"
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{
                      background: `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`,
                    }}
                  />
                  <span className="truncate">{preset.name}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Cor Neon Principal
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-11 cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="input-glass w-full rounded-xl px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Cor de Destaque
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-10 w-11 cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="input-glass w-full rounded-xl px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setPrimaryColor('#ff2e88');
                  setAccentColor('#fb7185');
                }}
                className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Padrão Rose Neon
              </button>

              <button
                type="button"
                disabled={savingPalette}
                onClick={() => void handleSavePaletteOnly()}
                className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {savingPalette ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Salvar minha paleta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL RÁPIDO: LOGO DA VITRINE + PAINEL ==================== */}
      {logoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <Camera className="h-5 w-5" style={{ color: primaryColor }} />
                Logo do seu Estúdio
              </h3>
              <button type="button" onClick={() => setLogoModalOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Ao enviar ou colar o link da sua logo aqui, ela aparece automaticamente tanto no{' '}
              <strong>seu Painel Admin</strong> quanto na <strong>sua Vitrine Pública</strong>.
            </p>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-black/60">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo Preview" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-7 w-7 text-zinc-500" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <label className="btn-neon inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold">
                  {uploadingLogo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {uploadingLogo ? 'Enviando imagem...' : 'Enviar imagem do dispositivo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleLogoFileChange(e, true)}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-zinc-400">PNG, JPG ou WebP até 2 MB</span>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Ou cole a URL da Logo
              </label>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                className="input-glass w-full rounded-xl px-3.5 py-2.5 text-xs"
              />
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              {logoUrl ? (
                <button
                  type="button"
                  disabled={savingLogo}
                  onClick={() => void handleSaveLogoQuick('')}
                  className="btn-glass rounded-xl px-3.5 py-2 text-xs font-semibold text-red-300"
                >
                  Remover logo
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                disabled={savingLogo}
                onClick={() => void handleSaveLogoQuick(logoUrl)}
                className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {savingLogo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Salvar Logo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CRIAR / EDITAR SERVIÇO ==================== */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-lg rounded-3xl p-6">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {editingService ? 'Editar Serviço' : 'Novo Serviço'}
              </h3>
              <button type="button" onClick={() => setServiceModalOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                  Tipo de Serviço *
                </label>
                <select
                  required
                  value={svcCategory}
                  onChange={(e) => setSvcCategory(e.target.value)}
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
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
                <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                  Nome do Serviço *
                </label>
                <input
                  type="text"
                  required
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  placeholder="Ex.: Design de Sobrancelha com Henna"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                    Preço (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder="75,00"
                    className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                    Duração (min) *
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    required
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={3}
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  placeholder="Detalhes do procedimento, produtos utilizados..."
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-zinc-300">
                <input
                  type="checkbox"
                  checked={svcActive}
                  onChange={(e) => setSvcActive(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 accent-rose-500"
                />
                Serviço visível para agendamento na vitrine pública
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  className="btn-glass rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingService}
                  className="btn-neon inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-60"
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
    </div>
  );
}
