import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

// Captura global do beforeinstallprompt para nunca perder o evento entre trocas de tela
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    promptListeners.forEach((fn) => fn());
  });
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

interface InstallAppButtonProps {
  variant?: 'glass' | 'neon';
  className?: string;
}

export function InstallAppButton({ variant = 'glass', className = '' }: InstallAppButtonProps) {
  const [canPromptNative, setCanPromptNative] = useState(Boolean(deferredInstallPrompt));
  const [installed, setInstalled] = useState(isRunningStandalone);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanPromptNative(Boolean(deferredInstallPrompt));
      setInstalled(isRunningStandalone());
    };
    promptListeners.add(sync);
    sync();
    return () => {
      promptListeners.delete(sync);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          deferredInstallPrompt = null;
          setCanPromptNative(false);
          setInstalled(true);
        }
        return;
      } catch {
        // fallback para modal com instruções
      }
    }
    setGuideOpen(true);
  };

  if (installed) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 ${className}`}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
        App instalado
      </span>
    );
  }

  const ios = isIosDevice();

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className={`${
          variant === 'neon' ? 'btn-neon' : 'btn-glass'
        } inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold ${className}`}
      >
        <Smartphone className="h-3.5 w-3.5 text-rose-400" />
        <span>Instalar aplicativo no celular</span>
        {canPromptNative && <Download className="h-3.5 w-3.5" />}
      </button>

      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="btn-neon flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Instalar aplicativo no celular
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Acesse o NUVORA Stetic como app nativo e receba notificações na barra!
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setGuideOpen(false)}>
                <X className="h-5 w-5 text-zinc-400 hover:text-white" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs leading-relaxed text-zinc-200">
              <div
                className={`rounded-2xl border p-4 ${
                  !ios
                    ? 'border-rose-400/45 bg-rose-500/15'
                    : 'border-white/10 bg-black/40'
                }`}
              >
                <p className="font-bold text-white">Android (Google Chrome)</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-zinc-300">
                  <li>
                    Toque no menu <strong>⋮</strong> no canto superior direito do Chrome.
                  </li>
                  <li>
                    Toque em <strong>&quot;Instalar aplicativo&quot;</strong> ou{' '}
                    <strong>&quot;Adicionar à tela inicial&quot;</strong>.
                  </li>
                  <li>
                    Confirme em <strong>Instalar</strong> — o ícone NUVORA aparecerá no seu celular.
                  </li>
                </ol>
              </div>

              <div
                className={`rounded-2xl border p-4 ${
                  ios
                    ? 'border-rose-400/45 bg-rose-500/15'
                    : 'border-white/10 bg-black/40'
                }`}
              >
                <p className="flex items-center gap-1.5 font-bold text-white">
                  <Share className="h-3.5 w-3.5 text-rose-400" />
                  iPhone / iPad (Safari)
                </p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-zinc-300">
                  <li>
                    Abra este site no <strong>Safari</strong> e toque no botão{' '}
                    <strong>Compartilhar (↑)</strong> na barra inferior.
                  </li>
                  <li>
                    Role e toque em <strong>&quot;Adicionar à Tela de Início&quot;</strong>.
                  </li>
                  <li>
                    Abra o app pela Tela de Início e toque em{' '}
                    <strong>&quot;Ativar notificações&quot;</strong> para receber alertas na barra.
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="btn-neon mt-5 w-full rounded-xl py-2.5 text-xs font-bold"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
