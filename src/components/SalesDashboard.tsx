import { useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Loader2,
  Plus,
  ShoppingBag,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ServiceCategory, SteticAppointment, SteticService } from '../types';
import { formatCurrencyBrl, formatDateBr, hexToRgba } from '../utils/format';

type SalesPeriod = 'today' | '7d' | 'month' | '30d' | 'all';

interface SalesDashboardProps {
  appointments: SteticAppointment[];
  services: SteticService[];
  categories: ServiceCategory[];
  primaryColor: string;
  accentColor: string;
  onCreateManualSale?: (payload: {
    serviceId: string | null;
    serviceName: string;
    priceBrl: number;
    categorySlug: string | null;
    clientName: string;
    clientPhone: string;
    date: string;
    time: string;
    notes?: string;
  }) => Promise<void>;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getOffsetIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getShortDayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  const day = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  const dm = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${day} ${dm}`;
}

export function SalesDashboard({
  appointments,
  services,
  categories,
  primaryColor,
  accentColor,
  onCreateManualSale,
}: SalesDashboardProps) {
  const [period, setPeriod] = useState<SalesPeriod>('30d');
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [savingSale, setSavingSale] = useState(false);

  const [saleServiceId, setSaleServiceId] = useState('');
  const [saleCustomName, setSaleCustomName] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [saleClientName, setSaleClientName] = useState('');
  const [saleClientPhone, setSaleClientPhone] = useState('');
  const [saleDate, setSaleDate] = useState(getTodayIso);
  const [saleTime, setSaleTime] = useState('14:00');

  const todayIso = useMemo(() => getTodayIso(), []);
  const currentMonthPrefix = todayIso.slice(0, 7);

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.slug, c.name])),
    [categories]
  );

  // Filtra agendamentos pelo período selecionado
  const periodAppointments = useMemo(() => {
    const start7d = getOffsetIso(6);
    const start30d = getOffsetIso(29);

    return appointments.filter((a) => {
      const date = a.appointment_date.slice(0, 10);
      if (period === 'today') return date === todayIso;
      if (period === '7d') return date >= start7d && date <= todayIso;
      if (period === '30d') return date >= start30d && date <= todayIso;
      if (period === 'month') return date.startsWith(currentMonthPrefix);
      return true;
    });
  }, [appointments, currentMonthPrefix, period, todayIso]);

  // Vendas concluídas (status === 'completed')
  const completedSales = useMemo(
    () => periodAppointments.filter((a) => a.status === 'completed'),
    [periodAppointments]
  );

  // Receita prevista (pendentes + confirmados)
  const expectedAppointments = useMemo(
    () => periodAppointments.filter((a) => a.status === 'pending' || a.status === 'confirmed'),
    [periodAppointments]
  );

  const metrics = useMemo(() => {
    const totalRevenue = completedSales.reduce(
      (sum, item) => sum + Number(item.service_price_brl ?? 0),
      0
    );
    const salesCount = completedSales.length;
    const averageTicket = salesCount > 0 ? totalRevenue / salesCount : 0;

    const expectedRevenue = expectedAppointments.reduce(
      (sum, item) => sum + Number(item.service_price_brl ?? 0),
      0
    );

    const nonCancelled = periodAppointments.filter((a) => a.status !== 'cancelled').length;
    const conversionRate = nonCancelled > 0 ? Math.round((salesCount / nonCancelled) * 100) : 0;

    return {
      totalRevenue,
      salesCount,
      averageTicket,
      expectedRevenue,
      expectedCount: expectedAppointments.length,
      conversionRate,
    };
  }, [completedSales, expectedAppointments, periodAppointments]);

  // Gráfico de barras dos últimos 7 dias (vendas concluídas)
  const dailyChart = useMemo(() => {
    const days: Array<{ date: string; label: string; total: number; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const iso = getOffsetIso(i);
      const daySales = appointments.filter(
        (a) => a.status === 'completed' && a.appointment_date.slice(0, 10) === iso
      );
      const total = daySales.reduce((acc, s) => acc + Number(s.service_price_brl ?? 0), 0);
      days.push({
        date: iso,
        label: getShortDayLabel(iso),
        total,
        count: daySales.length,
      });
    }
    const maxTotal = Math.max(...days.map((d) => d.total), 1);
    return { days, maxTotal };
  }, [appointments]);

  // Ranking dos serviços mais vendidos no período
  const topServices = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number }>();
    for (const sale of completedSales) {
      const key = sale.service_name;
      const existing = map.get(key) ?? { name: key, count: 0, total: 0 };
      existing.count += 1;
      existing.total += Number(sale.service_price_brl ?? 0);
      map.set(key, existing);
    }
    const list = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const maxVal = Math.max(...list.map((i) => i.total), 1);
    return { list: list.slice(0, 6), maxVal };
  }, [completedSales]);

  // Faturamento por categoria no período
  const revenueByCategory = useMemo(() => {
    const map = new Map<string, { label: string; count: number; total: number }>();
    for (const sale of completedSales) {
      const slug = sale.category_slug || 'outros';
      const label = categoryNameMap.get(slug) ?? (slug === 'outros' ? 'Outros serviços' : slug);
      const existing = map.get(slug) ?? { label, count: 0, total: 0 };
      existing.count += 1;
      existing.total += Number(sale.service_price_brl ?? 0);
      map.set(slug, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [categoryNameMap, completedSales]);

  const handleSelectExistingService = (svcId: string) => {
    setSaleServiceId(svcId);
    const found = services.find((s) => s.id === svcId);
    if (found) {
      setSaleCustomName(found.name);
      setSalePrice(found.price_brl.toFixed(2).replace('.', ','));
    }
  };

  const handleSubmitManualSale = async (e: FormEvent) => {
    e.preventDefault();
    if (!onCreateManualSale) return;
    const price = Number.parseFloat(salePrice.replace(',', '.').replace(/[^\d.]/g, ''));
    if (!saleCustomName.trim() || !saleClientName.trim() || !Number.isFinite(price) || price < 0) {
      return;
    }

    const foundService = services.find((s) => s.id === saleServiceId);
    setSavingSale(true);
    try {
      await onCreateManualSale({
        serviceId: foundService?.id ?? null,
        serviceName: saleCustomName.trim(),
        priceBrl: Math.round(price * 100) / 100,
        categorySlug: foundService?.category_slug ?? null,
        clientName: saleClientName.trim(),
        clientPhone: saleClientPhone.trim() || 'Atendimento presencial',
        date: saleDate,
        time: saleTime,
      });
      setManualModalOpen(false);
      setSaleServiceId('');
      setSaleCustomName('');
      setSalePrice('');
      setSaleClientName('');
      setSaleClientPhone('');
    } finally {
      setSavingSale(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Filtro de Período */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-3xl p-5 lg:flex-row lg:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <BarChart3 className="h-5 w-5" style={{ color: primaryColor }} />
            Dashboard de Vendas Realizadas
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Todo agendamento marcado como <strong className="text-emerald-300">Concluído</strong> é
            contabilizado automaticamente aqui no seu faturamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'today', label: 'Hoje' },
                { id: '7d', label: '7 dias' },
                { id: 'month', label: 'Este mês' },
                { id: '30d', label: '30 dias' },
                { id: 'all', label: 'Tudo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  period === opt.id ? 'btn-neon' : 'btn-glass'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {onCreateManualSale && (
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Venda
            </button>
          )}
        </div>
      </div>

      {/* KPIs de Vendas */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card glass-card-hover rounded-2xl border-emerald-500/30 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Vendas Realizadas
            </span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-white">
            {formatCurrencyBrl(metrics.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-emerald-300/90">
            {metrics.salesCount} atendimento(s) concluído(s)
          </p>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider neon-text">
              Ticket Médio
            </span>
            <TrendingUp className="h-4 w-4" style={{ color: primaryColor }} />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-white">
            {formatCurrencyBrl(metrics.averageTicket)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Valor médio por venda concluída</p>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl border-amber-500/25 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              A Receber (Agenda)
            </span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-amber-200">
            {formatCurrencyBrl(metrics.expectedRevenue)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {metrics.expectedCount} horário(s) pendente/confirmado
          </p>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Taxa de Conclusão
            </span>
            <ShoppingBag className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2.5 text-3xl font-extrabold text-white">{metrics.conversionRate}%</p>
          <p className="mt-1 text-xs text-zinc-400">Agendamentos convertidos em vendas</p>
        </div>
      </div>

      {/* Gráfico de Vendas por Dia + Top Serviços */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Gráfico Últimos 7 Dias */}
        <div className="glass-panel rounded-3xl p-6 lg:col-span-7">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Faturamento dos últimos 7 dias</h3>
              <p className="text-xs text-zinc-400">Evolução diária das vendas concluídas</p>
            </div>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-300">
              7 dias
            </span>
          </div>

          <div className="grid h-56 grid-cols-7 items-end gap-2 sm:gap-3">
            {dailyChart.days.map((day) => {
              const pct = day.total > 0 ? Math.max(12, Math.round((day.total / dailyChart.maxTotal) * 100)) : 4;
              return (
                <div key={day.date} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="text-center text-[10px] font-bold text-zinc-300">
                    {day.total > 0 ? formatCurrencyBrl(day.total).replace('R$\u00a0', 'R$') : '—'}
                  </span>
                  <div className="flex h-36 w-full items-end justify-center rounded-2xl bg-white/[0.04] p-1">
                    <div
                      className="w-full rounded-xl transition-all duration-500"
                      style={{
                        height: `${pct}%`,
                        background:
                          day.total > 0
                            ? `linear-gradient(180deg, ${primaryColor} 0%, ${accentColor} 100%)`
                            : 'rgba(255,255,255,0.08)',
                        boxShadow:
                          day.total > 0 ? `0 0 18px ${hexToRgba(primaryColor, 0.4)}` : 'none',
                      }}
                      title={`${day.label}: ${formatCurrencyBrl(day.total)} (${day.count} venda(s))`}
                    />
                  </div>
                  <span className="text-center text-[10px] font-medium capitalize text-zinc-400">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ranking de Serviços + Categorias */}
        <div className="glass-panel flex flex-col justify-between gap-5 rounded-3xl p-6 lg:col-span-5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              <Award className="h-4 w-4" style={{ color: primaryColor }} />
              Serviços Mais Vendidos
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">Ranking de receita no período escolhido</p>

            {topServices.list.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-black/30 p-6 text-center text-xs text-zinc-400">
                Conclua agendamentos para ver o ranking dos seus serviços mais rentáveis.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {topServices.list.map((item) => {
                  const widthPct = Math.max(10, Math.round((item.total / topServices.maxVal) * 100));
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-white">{item.name}</span>
                        <span className="shrink-0 font-bold neon-text">
                          {formatCurrencyBrl(item.total)}{' '}
                          <span className="text-zinc-400">({item.count}x)</span>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            background: `linear-gradient(90deg, ${primaryColor}, ${accentColor})`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {revenueByCategory.length > 0 && (
            <div className="border-t border-white/10 pt-4">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                Por Categoria
              </p>
              <div className="flex flex-wrap gap-2">
                {revenueByCategory.map((cat) => (
                  <span
                    key={cat.label}
                    className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200"
                  >
                    <strong className="text-white">{cat.label}:</strong>{' '}
                    <span className="neon-text font-bold">{formatCurrencyBrl(cat.total)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Histórico de Vendas Concluídas */}
      <div className="glass-panel rounded-3xl p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              Histórico de Vendas Concluídas ({completedSales.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Detalhamento de todos os atendimentos finalizados neste período.
            </p>
          </div>
        </div>

        {completedSales.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-black/30 py-10 text-center text-xs text-zinc-400">
            Nenhuma venda concluída neste período ainda. Quando concluir um atendimento em{' '}
            <strong>Resumo & Agendamentos</strong> (ou clicar em <strong>Registrar Venda</strong>),
            ela aparecerá aqui!
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {completedSales.map((sale) => (
              <div
                key={sale.id}
                className="glass-card flex flex-col justify-between gap-2 rounded-2xl px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="truncate font-bold text-white">{sale.service_name}</span>
                    <span className="text-xs text-zinc-400">• {sale.client_name}</span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDateBr(sale.appointment_date)} às {sale.appointment_time}
                  </p>
                </div>

                <span className="text-base font-extrabold text-emerald-300">
                  + {formatCurrencyBrl(sale.service_price_brl)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Registrar Venda Manual */}
      {manualModalOpen && onCreateManualSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Registrar Venda Manual</h3>
              <button type="button" onClick={() => setManualModalOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>

            <form onSubmit={handleSubmitManualSale} className="space-y-3.5">
              {services.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Puxar de um serviço cadastrado (opcional)
                  </label>
                  <select
                    value={saleServiceId}
                    onChange={(e) => handleSelectExistingService(e.target.value)}
                    className="input-glass w-full rounded-xl px-3 py-2.5 text-sm"
                  >
                    <option value="">Selecionar serviço...</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({formatCurrencyBrl(s.price_brl)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Nome do Serviço / Venda *
                </label>
                <input
                  type="text"
                  required
                  value={saleCustomName}
                  onChange={(e) => setSaleCustomName(e.target.value)}
                  placeholder="Ex.: Design com Henna"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Valor (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="85,00"
                    className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">Data *</label>
                  <input
                    type="date"
                    required
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="input-glass w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Nome da Cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={saleClientName}
                    onChange={(e) => setSaleClientName(e.target.value)}
                    placeholder="Ex.: Maria Silva"
                    className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={saleTime}
                    onChange={(e) => setSaleTime(e.target.value)}
                    className="input-glass w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Telefone / WhatsApp (opcional)
                </label>
                <input
                  type="tel"
                  value={saleClientPhone}
                  onChange={(e) => setSaleClientPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="input-glass w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSale}
                  className="btn-neon inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-60"
                >
                  {savingSale ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Salvar Venda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
