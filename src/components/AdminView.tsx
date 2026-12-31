import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  Layers,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createServiceCategory,
  deleteServiceCategory,
  fetchAllServiceCategories,
  toggleServiceCategory,
} from '../services/categoryService';
import {
  ACCESS_PRICE_BRL,
  evaluateSubscription,
  executeMasterSubscriptionAction,
  fetchMasterAdminUsers,
  getEffectivePriceBrl,
} from '../services/subscriptionService';
import type { MasterAdminRow, ServiceCategory } from '../types';
import {
  formatCurrencyBrl,
  formatDateBr,
  formatPriceInput,
  getShowcaseUrl,
  parsePriceInput,
  slugify,
} from '../utils/format';
import { InstallAppButton } from './InstallAppButton';

interface AdminViewProps {
  userEmail: string;
  accessToken: string;
  onSignOut: () => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'trial' | 'blocked';

export function AdminView({ userEmail, accessToken, onSignOut }: AdminViewProps) {
  const [admins, setAdmins] = useState<MasterAdminRow[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryBusyId, setCategoryBusyId] = useState<string | null>(null);

  const [trialEmail, setTrialEmail] = useState('');
  const [trialDays, setTrialDays] = useState<number>(3);
  const [customTrialDays, setCustomTrialDays] = useState('');
  const [grantingTrial, setGrantingTrial] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<MasterAdminRow | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    try {
      const list = await fetchMasterAdminUsers(accessToken);
      setAdmins(list);
      const nextPrices: Record<string, string> = {};
      for (const row of list) {
        nextPrices[row.userId] = formatPriceInput(getEffectivePriceBrl(row.subscription));
      }
      setPriceInputs(nextPrices);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao carregar clientes.');
    } finally {
      setLoadingAdmins(false);
    }
  }, [accessToken, showToast]);

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    try {
      const list = await fetchAllServiceCategories();
      setCategories(list);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erro ao carregar tipos de serviço.'
      );
    } finally {
      setLoadingCategories(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAdmins();
    void loadCategories();
  }, [loadAdmins, loadCategories]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name);
    }
    return map;
  }, [categories]);

  const stats = useMemo(() => {
    let active = 0;
    let trial = 0;
    let blocked = 0;

    for (const row of admins) {
      const evalSub = evaluateSubscription(row.subscription, row.email);
      if (evalSub.kind === 'active') active += 1;
      else if (evalSub.kind === 'trial') trial += 1;
      else blocked += 1;
    }

    return { total: admins.length, active, trial, blocked };
  }, [admins]);

  const filteredAdmins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return admins.filter((row) => {
      const evalSub = evaluateSubscription(row.subscription, row.email);
      if (statusFilter !== 'all' && evalSub.kind !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.email.toLowerCase().includes(q) ||
        row.studioName.toLowerCase().includes(q) ||
        (row.ownerName ?? '').toLowerCase().includes(q) ||
        (row.slug ?? '').toLowerCase().includes(q)
      );
    });
  }, [admins, searchQuery, statusFilter]);

  const effectiveTrialDays = useMemo(() => {
    const custom = Number.parseInt(customTrialDays, 10);
    if (Number.isFinite(custom) && custom >= 1) return Math.min(365, custom);
    return trialDays;
  }, [customTrialDays, trialDays]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setSavingCategory(true);
    try {
      const created = await createServiceCategory(newCategoryName, accessToken);
      setCategories((prev) => [...prev, created]);
      setNewCategoryName('');
      showToast('success', `Tipo de serviço "${created.name}" adicionado com sucesso!`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao criar tipo de serviço.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleToggleCategory = async (cat: ServiceCategory) => {
    setCategoryBusyId(cat.id);
    try {
      const updated = await toggleServiceCategory(cat.id, !cat.is_active, accessToken);
      setCategories((prev) => prev.map((item) => (item.id === cat.id ? updated : item)));
      showToast(
        'success',
        `Categoria "${cat.name}" ${updated.is_active ? 'ativada' : 'desativada'}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao alterar categoria.');
    } finally {
      setCategoryBusyId(null);
    }
  };

  const handleDeleteCategory = async (cat: ServiceCategory) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir o tipo de serviço "${cat.name}"? Ele deixará de aparecer no cadastro.`
    );
    if (!confirmed) return;

    setCategoryBusyId(cat.id);
    try {
      await deleteServiceCategory(cat.id, accessToken);
      setCategories((prev) => prev.filter((item) => item.id !== cat.id));
      showToast('success', `Categoria "${cat.name}" excluída.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir categoria.');
    } finally {
      setCategoryBusyId(null);
    }
  };

  const handleQuickGrantTrial = async (e: FormEvent) => {
    e.preventDefault();
    if (!trialEmail.trim()) return;

    setGrantingTrial(true);
    try {
      await executeMasterSubscriptionAction(accessToken, {
        action: 'grant_trial',
        email: trialEmail.trim().toLowerCase(),
        days: effectiveTrialDays,
      });
      showToast(
        'success',
        `Teste gratuito de ${effectiveTrialDays} dia(s) concedido para ${trialEmail.trim()}.`
      );
      setTrialEmail('');
      await loadAdmins();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao conceder teste.');
    } finally {
      setGrantingTrial(false);
    }
  };

  const handleSaveCustomPrice = async (row: MasterAdminRow) => {
    const rawValue = priceInputs[row.userId] ?? formatPriceInput(ACCESS_PRICE_BRL);
    const parsed = parsePriceInput(rawValue);
    if (parsed === null) {
      showToast('error', 'Informe um valor de Pix válido (mínimo R$ 1,00).');
      return;
    }

    setBusyCardId(row.userId);
    try {
      await executeMasterSubscriptionAction(accessToken, {
        action: 'update_price',
        userId: row.userId,
        customPriceBrl: parsed,
      });
      showToast(
        'success',
        `Valor do Pix de ${row.studioName} atualizado para ${formatCurrencyBrl(parsed)}.`
      );
      await loadAdmins();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar preço.');
    } finally {
      setBusyCardId(null);
    }
  };

  const handleCardAction = async (
    row: MasterAdminRow,
    action: 'grant_trial' | 'activate' | 'revoke'
  ) => {
    setBusyCardId(row.userId);
    try {
      if (action === 'grant_trial') {
        await executeMasterSubscriptionAction(accessToken, {
          action: 'grant_trial',
          userId: row.userId,
          days: effectiveTrialDays,
        });
        showToast('success', `Teste de ${effectiveTrialDays}d aplicado para ${row.studioName}.`);
      } else if (action === 'activate') {
        await executeMasterSubscriptionAction(accessToken, {
          action: 'activate',
          userId: row.userId,
          days: 30,
        });
        showToast('success', `Acesso de ${row.studioName} liberado por 30 dias.`);
      } else if (action === 'revoke') {
        await executeMasterSubscriptionAction(accessToken, {
          action: 'revoke',
          userId: row.userId,
        });
        showToast('success', `Acesso de ${row.studioName} bloqueado.`);
      }
      await loadAdmins();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusyCardId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      await executeMasterSubscriptionAction(accessToken, {
        action: 'delete',
        userId: deleteTarget.userId,
      });
      showToast(
        'success',
        `Conta, vitrine e assinatura de "${deleteTarget.studioName}" excluídas com sucesso.`
      );
      setDeleteTarget(null);
      await loadAdmins();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao excluir conta.');
    } finally {
      setDeletingUser(false);
    }
  };

  const handleCopyShowcase = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(getShowcaseUrl(slug));
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      showToast('error', 'Não foi possível copiar o link.');
    }
  };

  const generatedSlugPreview = slugify(newCategoryName);

  return (
    <div className="min-h-screen text-zinc-100">
      {/* Header Vitrificado */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09070f]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="btn-neon flex h-10 w-10 items-center justify-center rounded-2xl">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif-display text-2xl font-bold leading-none text-white">
                  NUVORA <span className="neon-text">Stetic</span>
                </h1>
                <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-200">
                  Painel Master
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Controle global de assinaturas, preços Pix e tipos de serviço • {userEmail}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <InstallAppButton />

            <button
              type="button"
              onClick={() => {
                void loadAdmins();
                void loadCategories();
              }}
              className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-rose-400 ${loadingAdmins || loadingCategories ? 'animate-spin' : ''}`}
              />
              Atualizar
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

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6">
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

        {/* 1. Cards de Resumo */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card glass-card-hover rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Total de Admins
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-200">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-white">{stats.total}</p>
            <p className="mt-1 text-xs text-zinc-400">Estúdios cadastrados na plataforma</p>
          </div>

          <div className="glass-card glass-card-hover rounded-2xl border-emerald-500/25 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Pagos / Ativos
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-emerald-300">{stats.active}</p>
            <p className="mt-1 text-xs text-zinc-400">Assinaturas liberadas e ativas</p>
          </div>

          <div className="glass-card glass-card-hover rounded-2xl border-amber-500/25 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Em Teste
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-amber-300">{stats.trial}</p>
            <p className="mt-1 text-xs text-zinc-400">Período gratuito em andamento</p>
          </div>

          <div className="glass-card glass-card-hover rounded-2xl border-rose-500/30 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider neon-text">
                Bloqueados
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
                <Ban className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold neon-text">{stats.blocked}</p>
            <p className="mt-1 text-xs text-zinc-400">Expirados ou revogados (no Paywall)</p>
          </div>
        </section>

        {/* 2. Tipos de Serviço + Conceder Teste Gratuito */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="glass-panel rounded-3xl p-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <Layers className="h-5 w-5 text-rose-400" />
                  Gerenciar Tipos de Serviço
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Qualquer categoria criada, ativada/desativada ou excluída reflete imediatamente no
                  cadastro e filtros.
                </p>
              </div>
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-200">
                {categories.filter((c) => c.is_active).length} ativos / {categories.length} total
              </span>
            </div>

            <form onSubmit={handleAddCategory} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <div className="flex-1">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Novo tipo de serviço (ex.: Depilação, Estética Facial, Massagem)"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                {generatedSlugPreview && (
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Slug gerado:{' '}
                    <code className="rounded bg-white/10 px-1.5 py-0.5 font-semibold text-rose-300">
                      {generatedSlugPreview}
                    </code>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingCategory || !newCategoryName.trim()}
                className="btn-neon inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold disabled:opacity-60"
              >
                {savingCategory ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Adicionar
              </button>
            </form>

            <div className="mt-5 space-y-2">
              {loadingCategories ? (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                  Carregando categorias do Supabase...
                </div>
              ) : categories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-6 text-center text-sm text-zinc-400">
                  Nenhum tipo de serviço cadastrado ainda.
                </div>
              ) : (
                categories.map((cat) => {
                  const isBusy = categoryBusyId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={`glass-card glass-card-hover flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ${
                        cat.is_active ? '' : 'opacity-60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Tag className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          <span className="font-semibold text-white">{cat.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              cat.is_active
                                ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                                : 'border border-white/15 bg-white/5 text-zinc-400'
                            }`}
                          >
                            {cat.is_active ? 'Ativa' : 'Inativa'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">slug: /{cat.slug}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleCategory(cat)}
                          className="btn-glass rounded-xl px-3 py-1.5 text-xs font-semibold"
                        >
                          {cat.is_active ? 'Desativar' : 'Ativar'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteCategory(cat)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-500/35 bg-red-500/15 px-2.5 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Conceder Teste Gratuito */}
          <div className="glass-panel rounded-3xl p-6 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Gift className="h-5 w-5 text-rose-400" />
              Conceder Teste Gratuito
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Libere dias de teste rapidamente por e-mail. A duração selecionada também vale para o
              botão rápido nos cards.
            </p>

            <form onSubmit={handleQuickGrantTrial} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  E-mail da empreendedora
                </label>
                <input
                  type="email"
                  required
                  value={trialEmail}
                  onChange={(e) => setTrialEmail(e.target.value)}
                  placeholder="cliente@estudio.com"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Duração do teste
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[3, 7, 15].map((daysOption) => {
                    const active = !customTrialDays && trialDays === daysOption;
                    return (
                      <button
                        key={daysOption}
                        type="button"
                        onClick={() => {
                          setTrialDays(daysOption);
                          setCustomTrialDays('');
                        }}
                        className={`rounded-xl py-2 text-sm font-semibold transition ${
                          active ? 'btn-neon' : 'btn-glass'
                        }`}
                      >
                        {daysOption} dias
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customTrialDays}
                    onChange={(e) => setCustomTrialDays(e.target.value)}
                    placeholder="Ou digite dias customizados (ex.: 10, 30)"
                    className="input-glass w-full rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={grantingTrial || !trialEmail.trim()}
                className="btn-neon flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-60"
              >
                {grantingTrial ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Aplicando teste...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Conceder {effectiveTrialDays} dia(s) de teste
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* 3. Cards Individuais de Admins */}
        <section className="space-y-4">
          <div className="glass-panel flex flex-col justify-between gap-4 rounded-3xl p-5 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-white">
                Empreendedoras & Assinaturas ({filteredAdmins.length})
              </h2>
              <p className="text-xs text-zinc-400">
                Configure o preço personalizado do Pix, gerencie testes, libere, bloqueie ou exclua
                contas individualmente.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative min-w-[260px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por e-mail, nome ou estúdio..."
                  className="input-glass w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Todos' },
                    { key: 'active', label: 'Ativos' },
                    { key: 'trial', label: 'Em Teste' },
                    { key: 'blocked', label: 'Bloqueados' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      statusFilter === tab.key ? 'btn-neon' : 'btn-glass'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingAdmins ? (
            <div className="glass-panel flex items-center justify-center gap-2 rounded-3xl py-16 text-sm text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-rose-400" />
              Carregando contas cadastradas...
            </div>
          ) : filteredAdmins.length === 0 ? (
            <div className="glass-panel rounded-3xl py-14 text-center">
              <Users className="mx-auto h-10 w-10 text-zinc-600" />
              <p className="mt-3 text-sm font-semibold text-zinc-200">
                Nenhuma empreendedora encontrada
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Ajuste sua busca ou aguarde novos cadastros na plataforma.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredAdmins.map((row) => {
                const evalSub = evaluateSubscription(row.subscription, row.email);
                const isBusy = busyCardId === row.userId;
                const priceValue =
                  priceInputs[row.userId] ??
                  formatPriceInput(getEffectivePriceBrl(row.subscription));
                const showcaseUrl = row.slug ? getShowcaseUrl(row.slug) : null;

                return (
                  <article
                    key={row.userId}
                    className="glass-card glass-card-hover flex flex-col justify-between rounded-3xl p-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-white">
                            {row.studioName}
                          </h3>
                          <p className="truncate text-sm text-zinc-300">{row.email}</p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            {row.ownerName ? `${row.ownerName} • ` : ''}
                            Cadastro em {formatDateBr(row.createdAt)}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              evalSub.kind === 'active'
                                ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                : evalSub.kind === 'trial'
                                  ? 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
                                  : 'border border-rose-400/40 bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {evalSub.label}
                          </span>
                          {evalSub.expiresAt && (
                            <p className="mt-1 text-[11px] text-zinc-400">
                              {evalSub.kind === 'blocked' ? 'Venceu' : 'Até'}{' '}
                              {formatDateBr(evalSub.expiresAt)}
                              {evalSub.daysRemaining !== null && evalSub.daysRemaining > 0
                                ? ` (${evalSub.daysRemaining}d)`
                                : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {row.serviceCategories.length === 0 ? (
                          <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-400">
                            Sem categorias selecionadas
                          </span>
                        ) : (
                          row.serviceCategories.map((slug) => (
                            <span
                              key={slug}
                              className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200"
                            >
                              {categoryNameMap.get(slug) ?? slug}
                            </span>
                          ))
                        )}
                      </div>

                      {row.slug && showcaseUrl && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs">
                          <a
                            href={`/v/${row.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-w-0 items-center gap-1.5 truncate font-semibold text-rose-300 hover:text-rose-200 hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">/v/{row.slug}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopyShowcase(row.slug!)}
                            className="btn-glass inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                          >
                            {copiedSlug === row.slug ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copiar link
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
                        <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                          Valor mensal do Pix (R$) para esta cliente
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-400">
                              R$
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={priceValue}
                              onChange={(e) =>
                                setPriceInputs((prev) => ({
                                  ...prev,
                                  [row.userId]: e.target.value,
                                }))
                              }
                              className="input-glass w-full rounded-xl py-2 pl-9 pr-3 text-sm font-semibold"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveCustomPrice(row)}
                            className="btn-neon inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            Salvar preço
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4 sm:grid-cols-4">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'grant_trial')}
                        className="btn-glass inline-flex items-center justify-center gap-1.5 rounded-xl border-amber-400/35 px-3 py-2 text-xs font-bold text-amber-300 disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Teste {effectiveTrialDays}d
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'activate')}
                        className="btn-glass inline-flex items-center justify-center gap-1.5 rounded-xl border-emerald-400/35 px-3 py-2 text-xs font-bold text-emerald-300 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Liberar
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'revoke')}
                        className="btn-glass inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-zinc-200 disabled:opacity-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Bloquear
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Modal de Confirmação de Exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/15 text-red-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Excluir conta permanentemente?</h3>
                <p className="mt-1 text-sm text-zinc-300">
                  Você está prestes a remover <strong>{deleteTarget.studioName}</strong> (
                  {deleteTarget.email}). Esta ação apaga a conta de login, a vitrine pública, todos
                  os serviços, agendamentos e a assinatura.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTarget(null)}
                className="btn-glass rounded-xl px-4 py-2.5 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-60"
              >
                {deletingUser ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Excluindo...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    Confirmar Exclusão
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
