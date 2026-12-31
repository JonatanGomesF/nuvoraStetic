import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  fetchActiveServiceCategories,
  subscribeToServiceCategories,
} from '../services/categoryService';
import { provisionEntrepreneurAccount } from '../services/studioService';
import { ACCESS_PRICE_BRL, TRIAL_DAYS } from '../services/subscriptionService';
import type { ServiceCategory } from '../types';
import { formatCurrencyBrl } from '../utils/format';
import { CategoryMultiSelect } from './CategoryMultiSelect';

interface AuthScreenProps {
  onAuthComplete: () => Promise<void>;
}

export function AuthScreen({ onAuthComplete }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studioName, setStudioName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const loadCategories = async () => {
    if (!isSupabaseConfigured) {
      setLoadingCategories(false);
      return;
    }
    try {
      const data = await fetchActiveServiceCategories();
      setCategories(data);
      // Remove slugs que eventualmente foram desativados pelo Master
      setSelectedCategories((prev) => prev.filter((slug) => data.some((c) => c.slug === slug)));
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    void loadCategories();
    if (!isSupabaseConfigured) return;
    return subscribeToServiceCategories(() => {
      void loadCategories();
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCategoryError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setError(
        'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env antes de entrar ou cadastrar.'
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Preencha seu e-mail e senha.');
      return;
    }

    if (mode === 'signup') {
      if (!studioName.trim()) {
        setError('Informe o nome do seu estúdio.');
        return;
      }
      if (password.length < 6) {
        setError('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (selectedCategories.length === 0) {
        setCategoryError('Selecione pelo menos um tipo de serviço que você presta.');
        return;
      }
    }

    setSubmitting(true);

    try {
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          throw new Error(
            signInErr.message === 'Invalid login credentials'
              ? 'E-mail ou senha incorretos.'
              : signInErr.message
          );
        }
        await onAuthComplete();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              studio_name: studioName.trim(),
              owner_name: ownerName.trim() || null,
              service_categories: selectedCategories,
            },
          },
        });

        if (signUpErr) {
          throw new Error(signUpErr.message);
        }

        if (data.user && data.session) {
          await provisionEntrepreneurAccount({
            userId: data.user.id,
            email: cleanEmail,
            ownerName: ownerName.trim() || null,
            studioName: studioName.trim(),
            serviceCategories: selectedCategories,
          });
          await onAuthComplete();
        } else {
          // Caso o Supabase esteja com confirmação de e-mail ativada
          setInfoMessage(
            'Cadastro criado! Verifique seu e-mail para confirmar a conta e depois faça login. Seu estúdio e teste gratuito de 3 dias serão ativados automaticamente no primeiro acesso.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocorreu um erro inesperado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50/80 via-white to-amber-50/60 px-4 py-10 text-slate-900">
      <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-12">
        {/* Coluna Editorial / Marca */}
        <div className="space-y-6 lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 shadow-xs">
            <Sparkles className="h-3.5 w-3.5" />
            Plataforma SaaS para Estética & Beleza
          </div>

          <div className="space-y-3">
            <h1 className="font-serif-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              NUVORA <span className="text-rose-700">Stetic</span>
            </h1>
            <p className="text-base leading-relaxed text-slate-600">
              Sua vitrine pública personalizada e agenda inteligente em um só lugar. Encante suas
              clientes com agendamentos diretos e confirmação instantânea no WhatsApp.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {TRIAL_DAYS} dias grátis para testar tudo
                </p>
                <p className="text-xs text-slate-500">
                  Depois apenas {formatCurrencyBrl(ACCESS_PRICE_BRL)}/mês via Pix instantâneo.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Vitrine exclusiva com a identidade do seu estúdio
                </p>
                <p className="text-xs text-slate-500">
                  Escolha logo, paleta de cores e estilo Clássico, Minimalista ou Sofisticado.
                </p>
              </div>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-semibold">Ambiente aguardando credenciais do Supabase</p>
              <p className="mt-1 leading-relaxed text-amber-800">
                Copie <code className="rounded bg-amber-100 px-1 py-0.5">.env.example</code> para{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">.env</code>, preencha sua URL e
                Anon Key do Supabase e rode o arquivo{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">supabase/schema.sql</code>.
              </p>
            </div>
          )}
        </div>

        {/* Coluna Formulário Light-Mode */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
            {/* Alternância Entrar / Cadastre-se */}
            <div className="mb-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setCategoryError(null);
                }}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setInfoMessage(null);
                  void loadCategories();
                }}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cadastre-se
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                {mode === 'login' ? 'Acesse seu painel' : 'Crie sua conta grátis'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {mode === 'login'
                  ? 'Entre com seu e-mail e senha para gerenciar sua vitrine e agendamentos.'
                  : 'Configure seu estúdio em segundos e ganhe 3 dias de teste gratuito.'}
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Nome do Estúdio <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={studioName}
                          onChange={(e) => setStudioName(e.target.value)}
                          placeholder="Ex.: Studio Bela Flor"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Seu Nome
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="Ex.: Camila Souza"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        />
                      </div>
                    </div>
                  </div>

                  <CategoryMultiSelect
                    categories={categories}
                    selectedSlugs={selectedCategories}
                    onChange={(slugs) => {
                      setSelectedCategories(slugs);
                      if (slugs.length > 0) setCategoryError(null);
                    }}
                    loading={loadingCategories}
                    required
                    error={categoryError}
                  />
                </>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  E-mail <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@seuestudio.com"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Senha <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'login' ? 'Entrando...' : 'Criando seu estúdio...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Entrar no Painel' : 'Criar Estúdio e Iniciar Teste Grátis'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
