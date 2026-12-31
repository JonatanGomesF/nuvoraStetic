import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ACCESS_PRICE_BRL,
  checkMercadoPagoPix,
  createMercadoPagoPix,
  getEffectivePriceBrl,
} from '../services/subscriptionService';
import type { PixPaymentResponse, SubscriptionRecord } from '../types';
import { formatCurrencyBrl } from '../utils/format';

interface PaywallPixScreenProps {
  userEmail: string;
  studioName?: string | null;
  accessToken: string;
  subscription: SubscriptionRecord | null;
  canReturnToPanel?: boolean;
  onReturnToPanel?: () => void;
  onPaymentApproved: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function PaywallPixScreen({
  userEmail,
  studioName,
  accessToken,
  subscription,
  canReturnToPanel = false,
  onReturnToPanel,
  onPaymentApproved,
  onSignOut,
}: PaywallPixScreenProps) {
  const effectivePrice = getEffectivePriceBrl(subscription);
  const formattedPrice = formatCurrencyBrl(effectivePrice);

  const [pixData, setPixData] = useState<PixPaymentResponse | null>(null);
  const [generating, setGenerating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const pollingRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollingRef.current !== null) {
      window.clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const handleCheckPayment = useCallback(
    async (silent = false) => {
      if (!pixData?.paymentId || approved) return;
      if (!silent) {
        setChecking(true);
        setError(null);
      }

      try {
        const result = await checkMercadoPagoPix(accessToken, pixData.paymentId);
        if (result.approved) {
          stopPolling();
          setApproved(true);
          setStatusMessage('Pagamento aprovado! Liberando seu painel NUVORA Stetic...');
          await onPaymentApproved();
        } else if (!silent) {
          setStatusMessage(
            result.status === 'pending'
              ? 'Pagamento ainda aguardando confirmação do banco. Assim que compensar, liberaremos automaticamente.'
              : `Status atual do pagamento: ${result.status}.`
          );
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Erro ao verificar pagamento Pix.');
        }
      } finally {
        if (!silent) {
          setChecking(false);
        }
      }
    },
    [accessToken, approved, onPaymentApproved, pixData?.paymentId, stopPolling]
  );

  useEffect(() => {
    if (!pixData?.paymentId || approved) {
      stopPolling();
      return;
    }

    pollingRef.current = window.setInterval(() => {
      void handleCheckPayment(true);
    }, 5000);

    return () => stopPolling();
  }, [approved, handleCheckPayment, pixData?.paymentId, stopPolling]);

  const handleGeneratePix = async () => {
    setGenerating(true);
    setError(null);
    setStatusMessage(null);
    setCopied(false);

    try {
      const response = await createMercadoPagoPix(accessToken);
      setPixData(response);
      setStatusMessage(
        'Pix gerado com sucesso! Escaneie o QR Code ou use o Pix Copia e Cola. Verificamos automaticamente a cada 5 segundos.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o Pix.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pixData?.qrCode) return;
    try {
      await navigator.clipboard.writeText(pixData.qrCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione o código manualmente.');
    }
  };

  const displayedAmount = pixData?.amount ?? effectivePrice ?? ACCESS_PRICE_BRL;

  return (
    <div className="min-h-screen px-4 py-8 text-zinc-100">
      <div className="mx-auto max-w-2xl">
        {/* Topo */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="btn-neon flex h-10 w-10 items-center justify-center rounded-2xl">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif-display text-2xl font-bold leading-none text-white">
                NUVORA <span className="neon-text">Stetic</span>
              </p>
              <p className="text-xs text-zinc-400">
                {studioName ? `${studioName} • ` : ''}
                {userEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canReturnToPanel && onReturnToPanel && (
              <button
                type="button"
                onClick={onReturnToPanel}
                className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar ao painel
              </button>
            )}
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

        {/* Card Principal Vitrificado */}
        <div className="glass-panel overflow-hidden rounded-3xl">
          <div className="border-b border-white/10 bg-gradient-to-r from-rose-500/15 via-transparent to-pink-500/10 px-6 py-6 sm:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-200">
              <ShieldCheck className="h-3.5 w-3.5 text-rose-400" />
              Assinatura Mensal • Liberação Imediata via Pix
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
              {canReturnToPanel
                ? 'Ative sua assinatura NUVORA Stetic'
                : 'Seu período de acesso expirou'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
              Mantenha sua vitrine pública ativa, gerencie serviços ilimitados e receba agendamentos
              com confirmação direta no WhatsApp.
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            {/* Card de Preço Dinâmico */}
            <div className="glass-card glass-card-hover flex flex-col justify-between gap-4 rounded-2xl border-rose-500/35 p-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider neon-text">
                  Plano Profissional NUVORA Stetic
                </p>
                <p className="mt-1 text-sm text-zinc-300">
                  30 dias de acesso completo ao Painel Admin e Vitrine Pública
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-3xl font-extrabold tracking-tight text-white">
                  {formatCurrencyBrl(displayedAmount)}
                </p>
                <p className="text-xs font-medium text-zinc-400">por 30 dias • pagamento único Pix</p>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-sm text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {approved && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-4 text-sm font-semibold text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                <span>Pagamento confirmado! Seu acesso ao NUVORA Stetic foi liberado.</span>
              </div>
            )}

            {!pixData ? (
              <div className="space-y-4">
                <ul className="grid gap-2.5 text-sm text-zinc-200 sm:grid-cols-2">
                  <li className="glass-card flex items-center gap-2 rounded-xl px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-400" />
                    Vitrine pública exclusiva (/v/seu-estudio)
                  </li>
                  <li className="glass-card flex items-center gap-2 rounded-xl px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-400" />
                    Logo, paleta própria e 3 designs
                  </li>
                  <li className="glass-card flex items-center gap-2 rounded-xl px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-400" />
                    Gestão completa de serviços e agenda
                  </li>
                  <li className="glass-card flex items-center gap-2 rounded-xl px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-400" />
                    Confirmação de horários via WhatsApp
                  </li>
                </ul>

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGeneratePix()}
                  className="btn-neon flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-base font-bold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Gerando QR Code Pix...
                    </>
                  ) : (
                    <>
                      <QrCode className="h-5 w-5" />
                      Gerar Pix de {formattedPrice}
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="glass-card flex flex-col items-center rounded-2xl p-6 text-center">
                  {pixData.qrCodeBase64 ? (
                    <div className="rounded-2xl border border-rose-400/40 bg-white p-3 shadow-[0_0_24px_rgba(255,46,136,0.25)]">
                      <img
                        src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                        alt="QR Code Pix NUVORA Stetic"
                        className="h-52 w-52 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center rounded-2xl border border-dashed border-white/20 bg-black/40 text-zinc-400">
                      <QrCode className="h-14 w-14" />
                    </div>
                  )}

                  <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1 text-xs font-semibold text-emerald-200">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    Verificação automática ativa a cada 5s
                  </div>

                  {statusMessage && (
                    <p className="mt-2.5 max-w-md text-xs leading-relaxed text-zinc-300">
                      {statusMessage}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Pix Copia e Cola
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      readOnly
                      value={pixData.qrCode}
                      className="input-glass flex-1 rounded-xl px-3.5 py-2.5 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                        copied ? 'bg-emerald-600 text-white' : 'btn-neon'
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copiar código
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={checking || approved}
                    onClick={() => void handleCheckPayment(false)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.3)] transition hover:-translate-y-0.5 hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {checking ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verificando...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Já paguei • Verificar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGeneratePix()}
                    className="btn-glass flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                    Gerar novo Pix ({formattedPrice})
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
