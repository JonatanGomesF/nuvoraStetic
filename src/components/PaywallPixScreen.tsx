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

  // Polling automático a cada 5 segundos enquanto houver um Pix gerado aguardando aprovação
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
    <div className="min-h-screen bg-gradient-to-br from-rose-50/70 via-white to-amber-50/60 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-2xl">
        {/* Topo */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-700 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif-display text-2xl font-bold leading-none text-slate-900">
                NUVORA <span className="text-rose-700">Stetic</span>
              </p>
              <p className="text-xs text-slate-500">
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar ao painel
              </button>
            )}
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

        {/* Card Principal */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
          <div className="border-b border-slate-100 bg-gradient-to-r from-rose-50 via-white to-amber-50/70 px-6 py-6 sm:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Assinatura Mensal • Liberação Imediata via Pix
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              {canReturnToPanel
                ? 'Ative sua assinatura NUVORA Stetic'
                : 'Seu período de acesso expirou'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Mantenha sua vitrine pública ativa, gerencie serviços ilimitados e receba agendamentos
              com confirmação direta no WhatsApp.
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            {/* Card de Preço Dinâmico */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Plano Profissional NUVORA Stetic
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  30 dias de acesso completo ao Painel Admin e Vitrine Pública
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-3xl font-extrabold tracking-tight text-slate-900">
                  {formatCurrencyBrl(displayedAmount)}
                </p>
                <p className="text-xs font-medium text-slate-500">por 30 dias • pagamento único Pix</p>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {approved && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span>Pagamento confirmado! Seu acesso ao NUVORA Stetic foi liberado.</span>
              </div>
            )}

            {!pixData ? (
              <div className="space-y-4">
                <ul className="grid gap-2.5 text-sm text-slate-700 sm:grid-cols-2">
                  <li className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-600" />
                    Vitrine pública exclusiva (/v/seu-estudio)
                  </li>
                  <li className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-600" />
                    Logo, paleta de cores e 3 designs
                  </li>
                  <li className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-600" />
                    Gestão completa de serviços e agenda
                  </li>
                  <li className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <Check className="h-4 w-4 shrink-0 text-rose-600" />
                    Confirmação de horários via WhatsApp
                  </li>
                </ul>

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGeneratePix()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-700 px-6 py-4 text-base font-bold text-white shadow-md shadow-rose-200 transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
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
                {/* Área do QR Code */}
                <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center">
                  {pixData.qrCodeBase64 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                      <img
                        src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                        alt="QR Code Pix NUVORA Stetic"
                        className="h-52 w-52 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-slate-400">
                      <QrCode className="h-14 w-14" />
                    </div>
                  )}

                  <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    Verificação automática ativa a cada 5s
                  </div>

                  {statusMessage && (
                    <p className="mt-2.5 max-w-md text-xs leading-relaxed text-slate-600">
                      {statusMessage}
                    </p>
                  )}
                </div>

                {/* Pix Copia e Cola */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Pix Copia e Cola
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      readOnly
                      value={pixData.qrCode}
                      className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                        copied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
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

                {/* Botões Verificar e Gerar Novo */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={checking || approved}
                    onClick={() => void handleCheckPayment(false)}
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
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
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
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
