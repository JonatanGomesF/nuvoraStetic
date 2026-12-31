import { useMemo, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Instagram,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  DEMO_CATEGORIES,
  INITIAL_DEMO_APPOINTMENTS,
  INITIAL_DEMO_PROFILE,
  INITIAL_DEMO_SERVICES,
  NEON_PALETTE_PRESETS,
} from '../data/demoData';
import type { AppointmentStatus, DesignStyle, SteticAppointment, SteticService } from '../types';
import {
  formatCurrencyBrl,
  formatDateBr,
  getBrandCssVars,
  hexToRgba,
} from '../utils/format';
import { CategoryAmbientBackground } from './CategoryAmbientBackground';
import { InstallAppButton } from './InstallAppButton';
import { SalesDashboard } from './SalesDashboard';

const DEMO_SLOTS = [
  '09:00',
  '10:00',
  '11:00',
  '13:30',
  '14:30',
  '15:30',
  '16:30',
  '17:30',
  '18:30',
];

interface DemoTopBarProps {
  currentView: 'admin' | 'vitrine';
}

function DemoTopBar({ currentView }: DemoTopBarProps) {
  return (
    <div className="sticky top-0 z-50 border-b border-rose-500/25 bg-[#09070f]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-200">
            <Sparkles className="h-3 w-3 text-rose-400" />
            Modo Demonstração Gratuita
          </span>
          <span className="hidden text-xs text-zinc-400 md:inline">
            {currentView === 'admin'
              ? 'Explore como seria o seu Painel ADM no NUVORA Stetic'
              : 'Veja como sua cliente visualiza e agenda pela sua Vitrine Pública'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentView === 'admin' ? (
            <Link
              to="/demo/vitrine"
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
            >
              <Eye className="h-3.5 w-3.5 text-rose-400" />
              Ver Vitrine Pública Demo
            </Link>
          ) : (
            <Link
              to="/demo/admin"
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-rose-400" />
              Ver Painel ADM Demo
            </Link>
          )}

          <Link
            to="/"
            className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar / Criar Conta
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Experiência interativa gratuita do Painel ADM fictício (/demo/admin)
 */
export function DemoAdminView() {
  const [activeTab, setActiveTab] = useState<'overview' | 'sales' | 'services'>('overview');
  const [primaryColor, setPrimaryColor] = useState(INITIAL_DEMO_PROFILE.primary_color);
  const [accentColor, setAccentColor] = useState(INITIAL_DEMO_PROFILE.accent_color);
  const [logoUrl, setLogoUrl] = useState(INITIAL_DEMO_PROFILE.logo_url || '');
  const [studioName] = useState(INITIAL_DEMO_PROFILE.studio_name);

  const [services, setServices] = useState<SteticService[]>(INITIAL_DEMO_SERVICES);
  const [appointments, setAppointments] = useState<SteticAppointment[]>(INITIAL_DEMO_APPOINTMENTS);
  const [paletteModalOpen, setPaletteModalOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');
  const [newSvcCategory, setNewSvcCategory] = useState('sobrancelha');

  const brandVars = useMemo(
    () => getBrandCssVars(primaryColor, accentColor) as CSSProperties,
    [primaryColor, accentColor]
  );

  const categoryMap = useMemo(
    () => new Map(DEMO_CATEGORIES.map((c) => [c.slug, c.name])),
    []
  );

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const handleStatusChange = (id: string, status: AppointmentStatus) => {
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    notify('Status atualizado na demonstração!');
  };

  const handleAddDemoService = (e: FormEvent) => {
    e.preventDefault();
    if (!newSvcName.trim()) return;
    const price = Number.parseFloat(newSvcPrice.replace(',', '.')) || 89;
    const created: SteticService = {
      id: `demo-svc-${Date.now()}`,
      profile_id: INITIAL_DEMO_PROFILE.id,
      category_slug: newSvcCategory,
      name: newSvcName.trim(),
      description: 'Serviço adicionado durante o teste interativo.',
      price_brl: price,
      duration_minutes: 60,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setServices((prev) => [created, ...prev]);
    setNewSvcName('');
    setNewSvcPrice('');
    notify(`Serviço "${created.name}" adicionado na demonstração!`);
  };

  const handleDemoLogoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
        notify('Logo aplicada ao vivo no Painel ADM Demo!');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div style={brandVars} className="relative min-h-screen text-zinc-100">
      <CategoryAmbientBackground
        categorySlugs={INITIAL_DEMO_PROFILE.service_categories}
        primaryColor={primaryColor}
        accentColor={accentColor}
        variant="admin"
      />
      <div className="relative z-10">
      <DemoTopBar currentView="admin" />

      {/* Header do Estúdio Fictício */}
      <header className="border-b border-white/10 bg-black/35 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => setLogoModalOpen(true)}
              className="group relative h-12 w-12 overflow-hidden rounded-2xl border border-white/20 bg-black/60 shadow-lg transition hover:border-rose-400/70"
              title="Testar alteração da Logo"
            >
              {logoUrl ? (
                <img src={logoUrl} alt={studioName} className="h-full w-full object-cover" />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-white"
                  style={{ backgroundColor: primaryColor }}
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
                <h1 className="text-lg font-bold text-white">{studioName}</h1>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: hexToRgba(primaryColor, 0.2),
                    color: '#ffe4ef',
                    border: `1px solid ${hexToRgba(primaryColor, 0.45)}`,
                  }}
                >
                  Painel ADM Demo
                </span>
              </div>
              <p className="text-xs text-zinc-400">Helena Duarte • demo@studiolumiere.com</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <InstallAppButton />

            <button
              type="button"
              onClick={() => setLogoModalOpen(true)}
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Camera className="h-3.5 w-3.5" style={{ color: primaryColor }} />
              Alterar Logo
            </button>

            <button
              type="button"
              onClick={() => setPaletteModalOpen(true)}
              className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <Palette className="h-3.5 w-3.5" />
              Mudar paleta de cores
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div className="glass-card flex items-center justify-between rounded-2xl border-rose-500/40 px-4 py-3 text-sm text-rose-100">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-rose-400" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4 text-zinc-400" />
            </button>
          </div>
        )}

        {/* Card Link da Vitrine */}
        <section className="glass-card glass-card-hover flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider neon-text">
              Link da Vitrine Pública
            </p>
            <p className="mt-1 font-mono text-sm text-white">
              {typeof window !== 'undefined' ? `${window.location.origin}/v/studio-lumiere-demo` : '/v/studio-lumiere-demo'}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Suas clientes acessam este link sem precisar de login e agendam direto com você.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCopiedLink(true);
                notify('Link de exemplo copiado!');
                window.setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
            >
              {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copiedLink ? 'Copiado!' : 'Copiar Link'}
            </button>
            <Link
              to="/demo/vitrine"
              className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
            >
              <Eye className="h-4 w-4" />
              Abrir Vitrine Demo
            </Link>
          </div>
        </section>

        {/* Tabs */}
        <div className="glass-panel flex flex-wrap gap-2 rounded-2xl p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'overview' ? 'btn-neon' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            Resumo & Agendamentos ({appointments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'sales' ? 'btn-neon' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Dashboard de Vendas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'services' ? 'btn-neon' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Scissors className="h-4 w-4" />
            Meus Serviços ({services.length})
          </button>
        </div>

        {activeTab === 'sales' ? (
          <SalesDashboard
            appointments={appointments}
            services={services}
            categories={DEMO_CATEGORIES}
            primaryColor={primaryColor}
            accentColor={accentColor}
          />
        ) : activeTab === 'overview' ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Agendamentos Hoje
                </p>
                <p className="mt-2 text-3xl font-extrabold text-white">{appointments.length}</p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Pendentes
                </p>
                <p className="mt-2 text-3xl font-extrabold text-amber-300">
                  {appointments.filter((a) => a.status === 'pending').length}
                </p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Confirmados
                </p>
                <p className="mt-2 text-3xl font-extrabold text-emerald-300">
                  {appointments.filter((a) => a.status === 'confirmed').length}
                </p>
              </div>
              <div className="glass-card glass-card-hover rounded-2xl p-5">
                <p className="text-xs font-semibold uppercase tracking-wider neon-text">
                  Serviços Ativos
                </p>
                <p className="mt-2 text-3xl font-extrabold text-white">{services.length}</p>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6">
              <h2 className="text-lg font-bold text-white">Agendamentos Recebidos (Exemplo)</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Clique em Confirmar ou Concluir para testar o fluxo do dia a dia.
              </p>

              <div className="mt-5 space-y-3">
                {appointments.map((appt) => (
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
                              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : appt.status === 'completed'
                                ? 'border border-sky-500/40 bg-sky-500/15 text-sky-300'
                                : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {appt.status === 'pending'
                            ? 'Pendente'
                            : appt.status === 'confirmed'
                              ? 'Confirmado'
                              : 'Concluído'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold neon-text">
                        {appt.service_name} • {formatCurrencyBrl(appt.service_price_brl)}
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
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {appt.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(appt.id, 'confirmed')}
                          className="btn-glass rounded-xl border-emerald-500/35 px-3 py-2 text-xs font-bold text-emerald-300"
                        >
                          Confirmar
                        </button>
                      )}
                      {appt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(appt.id, 'completed')}
                          className="btn-glass rounded-xl border-sky-400/35 px-3 py-2 text-xs font-bold text-sky-300"
                        >
                          Concluir
                        </button>
                      )}
                      {appt.status === 'completed' && (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          Concluído
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <form
              onSubmit={handleAddDemoService}
              className="glass-panel grid gap-3 rounded-3xl p-5 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <select
                  value={newSvcCategory}
                  onChange={(e) => setNewSvcCategory(e.target.value)}
                  className="input-glass w-full rounded-xl px-3 py-2.5 text-sm"
                >
                  {DEMO_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={newSvcName}
                  onChange={(e) => setNewSvcName(e.target.value)}
                  placeholder="Nome do novo serviço (teste aqui)"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={newSvcPrice}
                  onChange={(e) => setNewSvcPrice(e.target.value)}
                  placeholder="Preço (R$)"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="btn-neon flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar (Demo)
                </button>
              </div>
            </form>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {services.map((svc) => (
                <div key={svc.id} className="glass-card glass-card-hover rounded-3xl p-5">
                  <span
                    className="inline-block rounded-full px-2.5 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: hexToRgba(primaryColor, 0.2),
                      color: '#ffe4ef',
                    }}
                  >
                    {categoryMap.get(svc.category_slug) ?? svc.category_slug}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-white">{svc.name}</h3>
                  {svc.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                      {svc.description}
                    </p>
                  )}
                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <span className="text-lg font-extrabold neon-text">
                      {formatCurrencyBrl(svc.price_brl)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Clock className="h-3.5 w-3.5" />
                      {svc.duration_minutes} min
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Modal Demo: Mudar Paleta de Cores */}
      {paletteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <Palette className="h-5 w-5 neon-text" />
                Mudar paleta de cores
              </h3>
              <button type="button" onClick={() => setPaletteModalOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              No seu painel real, essa paleta altera apenas o seu visual (sem afetar outras
              usuárias). Experimente clicar nas opções abaixo!
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {NEON_PALETTE_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(p.primary);
                    setAccentColor(p.accent);
                  }}
                  className="btn-glass flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold"
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full shadow"
                    style={{
                      background: `linear-gradient(135deg, ${p.primary}, ${p.accent})`,
                    }}
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Cor Neon Principal
                </label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Cor de Destaque
                </label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-xl border border-white/15 bg-black/50 p-1"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setPrimaryColor('#ff2e88');
                  setAccentColor('#fb7185');
                }}
                className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Padrão
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaletteModalOpen(false);
                  notify('Paleta aplicada na demonstração!');
                }}
                className="btn-neon rounded-xl px-5 py-2 text-xs font-bold"
              >
                Aplicar Visual
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Demo: Logo */}
      {logoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Logo da Vitrine & Painel</h3>
              <button type="button" onClick={() => setLogoModalOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Ao enviar sua logo na conta real, ela aparece automaticamente no topo do Painel ADM e
              na sua Vitrine Pública.
            </p>
            <div className="mt-4 flex items-center gap-4">
              <img
                src={logoUrl}
                alt="Logo Preview"
                className="h-16 w-16 rounded-2xl border border-white/20 object-cover"
              />
              <label className="btn-neon inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold">
                <Camera className="h-4 w-4" />
                Testar imagem do seu computador
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDemoLogoFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

/**
 * Experiência interativa gratuita da Vitrine Pública fictícia (/demo/vitrine)
 */
function getDemoLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function isDemoSlotPast(dateIso: string, slot: string): boolean {
  const todayIso = getDemoLocalTodayIso();
  if (dateIso < todayIso) return true;
  if (dateIso > todayIso) return false;
  const now = new Date();
  const [hStr, mStr] = slot.split(':');
  const slotMin = Number.parseInt(hStr ?? '0', 10) * 60 + Number.parseInt(mStr ?? '0', 10);
  return slotMin <= now.getHours() * 60 + now.getMinutes();
}

export function DemoShowcaseView() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [designStyle, setDesignStyle] = useState<DesignStyle>('sofisticado');
  const [bookingService, setBookingService] = useState<SteticService | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(getDemoLocalTodayIso);
  const [demoBookedByDate, setDemoBookedByDate] = useState<Record<string, string[]>>(() => ({
    [getDemoLocalTodayIso()]: ['10:00', '14:30'],
  }));
  const [appointmentTime, setAppointmentTime] = useState(() => {
    const today = getDemoLocalTodayIso();
    const firstFree = DEMO_SLOTS.find(
      (s) => !['10:00', '14:30'].includes(s) && !isDemoSlotPast(today, s)
    );
    return firstFree ?? '';
  });
  const [confirmed, setConfirmed] = useState(false);

  const bookedForSelectedDate = demoBookedByDate[appointmentDate] ?? [];

  const primary = INITIAL_DEMO_PROFILE.primary_color;
  const accent = INITIAL_DEMO_PROFILE.accent_color;
  const brandVars = useMemo(() => getBrandCssVars(primary, accent) as CSSProperties, [primary, accent]);

  const categoryMap = useMemo(
    () => new Map(DEMO_CATEGORIES.map((c) => [c.slug, c.name])),
    []
  );

  const visibleServices = useMemo(() => {
    if (selectedCategory === 'all') return INITIAL_DEMO_SERVICES;
    return INITIAL_DEMO_SERVICES.filter((s) => s.category_slug === selectedCategory);
  }, [selectedCategory]);

  return (
    <div style={brandVars} className="relative min-h-screen text-zinc-100">
      <CategoryAmbientBackground
        categorySlugs={INITIAL_DEMO_PROFILE.service_categories}
        activeCategorySlug={selectedCategory}
        primaryColor={primary}
        accentColor={accent}
        variant="showcase"
      />
      <div className="relative z-10">
      <DemoTopBar currentView="vitrine" />

      {/* Hero Vitrificado Neon Rose */}
      <header className="relative overflow-hidden border-b border-white/10">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              designStyle === 'minimalista'
                ? `radial-gradient(circle at 20% 20%, ${hexToRgba(primary, 0.14)}, transparent 45%)`
                : `linear-gradient(135deg, ${hexToRgba(primary, 0.24)} 0%, rgba(10,8,15,0.92) 55%, ${hexToRgba(accent, 0.18)} 100%)`,
          }}
        />
        <div className="relative mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-5">
              <img
                src={INITIAL_DEMO_PROFILE.logo_url || ''}
                alt={INITIAL_DEMO_PROFILE.studio_name}
                className="h-20 w-20 rounded-3xl border border-rose-400/50 object-cover shadow-[0_0_28px_rgba(255,46,136,0.35)]"
              />
              <div>
                <h1 className="font-serif-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                  {INITIAL_DEMO_PROFILE.studio_name}
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-300">
                  {INITIAL_DEMO_PROFILE.bio}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-rose-400" />
                    {INITIAL_DEMO_PROFILE.opening_hours}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-rose-400" />
                    {INITIAL_DEMO_PROFILE.address}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Instagram className="h-3.5 w-3.5 text-rose-400" />
                    {INITIAL_DEMO_PROFILE.instagram}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start gap-2 sm:items-end">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Testar estilo visual:
              </span>
              <div className="flex gap-1.5">
                {(['classico', 'minimalista', 'sofisticado'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDesignStyle(st)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      designStyle === st ? 'btn-neon' : 'btn-glass'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-7 px-4 py-8 sm:px-6">
        {/* Filtros de Categoria */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              selectedCategory === 'all' ? 'btn-neon' : 'btn-glass'
            }`}
          >
            Todos os serviços
          </button>
          {DEMO_CATEGORIES.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                selectedCategory === cat.slug ? 'btn-neon' : 'btn-glass'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Grade de Serviços */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleServices.map((svc) => (
            <article
              key={svc.id}
              className={`glass-card glass-card-hover flex flex-col justify-between p-5 ${
                designStyle === 'minimalista' ? 'rounded-xl' : 'rounded-3xl'
              }`}
            >
              <div>
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: hexToRgba(primary, 0.2),
                    color: '#ffd7e8',
                    border: `1px solid ${hexToRgba(primary, 0.4)}`,
                  }}
                >
                  {categoryMap.get(svc.category_slug)}
                </span>
                <h2
                  className={`mt-3 font-bold text-white ${
                    designStyle === 'sofisticado' ? 'font-serif-display text-2xl' : 'text-lg'
                  }`}
                >
                  {svc.name}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{svc.description}</p>
              </div>

              <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xl font-extrabold neon-text">
                    {formatCurrencyBrl(svc.price_brl)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                    <Clock className="h-3.5 w-3.5" />
                    {svc.duration_minutes} min
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBookingService(svc);
                    setConfirmed(false);
                  }}
                  className="btn-neon w-full rounded-xl py-2.5 text-xs font-bold"
                >
                  Agendar Horário
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>

      {/* Modal Demo de Agendamento */}
      {bookingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider neon-text">
                  Agendamento (Demonstração)
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-white">{bookingService.name}</h3>
                <p className="text-xs text-zinc-400">
                  {formatCurrencyBrl(bookingService.price_brl)} • {bookingService.duration_minutes}{' '}
                  min
                </p>
              </div>
              <button type="button" onClick={() => setBookingService(null)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>

            {confirmed ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-sm text-emerald-200">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    Agendamento simulado com sucesso!
                  </div>
                  <p className="mt-1 text-xs text-emerald-100/80">
                    Na sua vitrine real, o pedido cai instantaneamente no seu Painel ADM e sua
                    cliente confirma direto no seu WhatsApp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingService(null)}
                  className="btn-neon flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold"
                >
                  <MessageCircle className="h-4 w-4" />
                  Simular Confirmação via WhatsApp
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!appointmentTime) return;
                  setDemoBookedByDate((prev) => ({
                    ...prev,
                    [appointmentDate]: Array.from(
                      new Set([...(prev[appointmentDate] ?? []), appointmentTime])
                    ),
                  }));
                  setConfirmed(true);
                }}
                className="space-y-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Seu Nome *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ex.: Ana Clara"
                        className="input-glass w-full rounded-xl py-2.5 pl-9 pr-3 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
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
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">Data *</label>
                  <input
                    type="date"
                    required
                    min={getDemoLocalTodayIso()}
                    value={appointmentDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setAppointmentDate(nextDate);
                      const nextBooked = demoBookedByDate[nextDate] ?? [];
                      const firstFree = DEMO_SLOTS.find(
                        (s) => !nextBooked.includes(s) && !isDemoSlotPast(nextDate, s)
                      );
                      setAppointmentTime(firstFree ?? '');
                    }}
                    className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Horário *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {DEMO_SLOTS.map((slot) => {
                      const isBooked = bookedForSelectedDate.includes(slot);
                      const isPast = isDemoSlotPast(appointmentDate, slot);
                      if (isBooked || isPast) {
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled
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
                          onClick={() => setAppointmentTime(slot)}
                          className={`rounded-xl py-2.5 text-xs font-bold transition ${
                            appointmentTime === slot ? 'btn-neon' : 'btn-glass'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!appointmentTime}
                  className="btn-neon w-full rounded-2xl py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55"
                >
                  Finalizar Agendamento (Demo)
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
