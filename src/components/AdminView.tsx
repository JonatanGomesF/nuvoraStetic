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

interface AdminViewProps {
  userEmail: string;
  accessToken: string;
  onSignOut: () => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'trial' | 'blocked';

export function AdminView({ userEmail, accessToken, onSignOut }: AdminViewProps) {
  // Lista de empreendedoras (Admins)
  const [admins, setAdmins] = useState<MasterAdminRow[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);

  // Tipos de serviço dinâmicos (service_categories)
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryBusyId, setCategoryBusyId] = useState<string | null>(null);

  // Formulário rápido de Teste Gratuito por e-mail
  const [trialEmail, setTrialEmail] = useState('');
  const [trialDays, setTrialDays] = useState<number>(3);
  const [customTrialDays, setCustomTrialDays] = useState('');
  const [grantingTrial, setGrantingTrial] = useState(false);

  // Busca & filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Preços editáveis por card (userId -> string formatada "51,00")
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Confirmação de exclusão
  const [deleteTarget, setDeleteTarget] = useState<MasterAdminRow | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // Feedbacks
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

  // Mapa slug -> nome legível da categoria
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name);
    }
    return map;
  }, [categories]);

  // Estatísticas do topo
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

    return {
      total: admins.length,
      active,
      trial,
      blocked,
    };
  }, [admins]);

  // Lista filtrada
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

  // Handlers de Categorias Dinâmicas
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

  // Formulário rápido de Teste Gratuito por e-mail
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

  // Ações nos cards dos Admins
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
        showToast(
          'success',
          `Teste de ${effectiveTrialDays}d aplicado para ${row.studioName}.`
        );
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header Light-Mode */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-700 text-white shadow-xs">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif-display text-2xl font-bold leading-none text-slate-900">
                  NUVORA <span className="text-rose-700">Stetic</span>
                </h1>
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-800">
                  Painel Master
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Controle global de assinaturas, preços Pix e tipos de serviço • {userEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void loadAdmins();
                void loadCategories();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingAdmins || loadingCategories ? 'animate-spin' : ''}`}
              />
              Atualizar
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

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6">
        {/* Toast de Notificação */}
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-sm ${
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
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 1. Cards de Resumo no Topo */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total de Admins
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-slate-900">{stats.total}</p>
            <p className="mt-1 text-xs text-slate-500">Estúdios cadastrados na plataforma</p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Pagos / Ativos
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-emerald-700">{stats.active}</p>
            <p className="mt-1 text-xs text-slate-500">Assinaturas liberadas e ativas</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Em Teste
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-amber-700">{stats.trial}</p>
            <p className="mt-1 text-xs text-slate-500">Período gratuito em andamento</p>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                Bloqueados
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                <Ban className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-rose-700">{stats.blocked}</p>
            <p className="mt-1 text-xs text-slate-500">Expirados ou revogados (no Paywall)</p>
          </div>
        </section>

        {/* 2. Grade: Gerenciar Tipos de Serviço + Conceder Teste Gratuito */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Gerenciar Tipos de Serviço (Dinâmicos no Supabase) */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <Layers className="h-5 w-5 text-rose-700" />
                  Gerenciar Tipos de Serviço
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Tudo que você adicionar, ativar/desativar ou excluir aqui reflete imediatamente no
                  cadastro de novas empreendedoras e filtros.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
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
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
                {generatedSlugPreview && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Slug gerado automaticamente:{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                      {generatedSlugPreview}
                    </code>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingCategory || !newCategoryName.trim()}
                className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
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
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Carregando categorias do Supabase...
                </div>
              ) : categories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  Nenhum tipo de serviço cadastrado ainda. Adicione o primeiro acima!
                </div>
              ) : (
                categories.map((cat) => {
                  const isBusy = categoryBusyId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${
                        cat.is_active
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200/80 bg-slate-50 opacity-75'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Tag className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                          <span className="font-semibold text-slate-900">{cat.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              cat.is_active
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {cat.is_active ? 'Ativa' : 'Inativa'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">slug: /{cat.slug}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleCategory(cat)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                            cat.is_active
                              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {cat.is_active ? 'Desativar' : 'Ativar'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteCategory(cat)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                          title="Excluir tipo de serviço"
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

          {/* Formulário rápido: Conceder Teste Gratuito por E-mail */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Gift className="h-5 w-5 text-amber-600" />
              Conceder Teste Gratuito
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Libere dias de teste rapidamente por e-mail. A duração selecionada abaixo também é
              usada no botão rápido de teste dos cards.
            </p>

            <form onSubmit={handleQuickGrantTrial} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  E-mail da empreendedora
                </label>
                <input
                  type="email"
                  required
                  value={trialEmail}
                  onChange={(e) => setTrialEmail(e.target.value)}
                  placeholder="cliente@estudio.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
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
                        className={`rounded-xl border py-2 text-sm font-semibold transition ${
                          active
                            ? 'border-rose-600 bg-rose-50 text-rose-800'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={grantingTrial || !trialEmail.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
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

        {/* 3. Lista e Cards Individuais de Admins Cadastrados */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Empreendedoras & Assinaturas ({filteredAdmins.length})
              </h2>
              <p className="text-xs text-slate-500">
                Configure o preço personalizado do Pix, gerencie testes, libere, bloqueie ou exclua
                contas individualmente.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative min-w-[260px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por e-mail, nome ou estúdio..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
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
                      statusFilter === tab.key
                        ? 'bg-rose-700 text-white shadow-xs'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingAdmins ? (
            <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-rose-600" />
              Carregando contas cadastradas...
            </div>
          ) : filteredAdmins.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Nenhuma empreendedora encontrada
              </p>
              <p className="mt-1 text-xs text-slate-500">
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
                    className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="space-y-4">
                      {/* Cabeçalho do Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-slate-900">
                            {row.studioName}
                          </h3>
                          <p className="truncate text-sm text-slate-600">{row.email}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {row.ownerName ? `${row.ownerName} • ` : ''}
                            Cadastro em {formatDateBr(row.createdAt)}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              evalSub.kind === 'active'
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                : evalSub.kind === 'trial'
                                  ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                                  : 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
                            }`}
                          >
                            {evalSub.label}
                          </span>
                          {evalSub.expiresAt && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {evalSub.kind === 'blocked' ? 'Venceu' : 'Até'}{' '}
                              {formatDateBr(evalSub.expiresAt)}
                              {evalSub.daysRemaining !== null && evalSub.daysRemaining > 0
                                ? ` (${evalSub.daysRemaining}d)`
                                : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Categorias Selecionadas */}
                      <div className="flex flex-wrap gap-1.5">
                        {row.serviceCategories.length === 0 ? (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                            Sem categorias selecionadas
                          </span>
                        ) : (
                          row.serviceCategories.map((slug) => (
                            <span
                              key={slug}
                              className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 ring-1 ring-inset ring-rose-100"
                            >
                              {categoryNameMap.get(slug) ?? slug}
                            </span>
                          ))
                        )}
                      </div>

                      {/* Link da Vitrine */}
                      {row.slug && showcaseUrl && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                          <a
                            href={`/v/${row.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-w-0 items-center gap-1.5 truncate font-semibold text-rose-700 hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">/v/{row.slug}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopyShowcase(row.slug!)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {copiedSlug === row.slug ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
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

                      {/* Input Configurável do Valor do Pix (R$) */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          Valor mensal do Pix (R$) para esta cliente
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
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
                              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-semibold text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveCustomPrice(row)}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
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

                    {/* 4 Botões de Ação no Card */}
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-4">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'grant_trial')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Teste {effectiveTrialDays}d
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'activate')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Liberar
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCardAction(row, 'revoke')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Bloquear
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Excluir conta permanentemente?</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Você está prestes a remover <strong>{deleteTarget.studioName}</strong> (
                  {deleteTarget.email}). Esta ação apaga a conta de login, a vitrine pública, todos
                  os serviços, agendamentos e a assinatura — sem possibilidade de desfazer.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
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
