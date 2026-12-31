import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  LayoutDashboard,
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
import type { ServiceCategory } from '../types';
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
          setInfoMessage(
            'Cadastro criado! Verifique seu e-mail para confirmar a conta e depois faça login.'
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
    <div className="relative flex min-h-screen items-center px-4 py-10 text-zinc-100">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-12">
        {/* Coluna Marca + Demonstrações Gratuitas */}
        <div className="space-y-7 lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/10 px-4 py-1.5 text-xs font-semibold text-rose-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-rose-400" />
            Plataforma SaaS para Estética & Beleza
          </div>

          <div className="space-y-3">
            <h1 className="font-serif-display text-5xl font-bold tracking-tight text-white sm:text-6xl">
              NUVORA <span className="neon-text">Stetic</span>
            </h1>
            <p className="text-base leading-relaxed text-zinc-300">
              Sua vitrine pública personalizada e agenda inteligente em um só lugar. Encante suas
              clientes com agendamentos diretos e confirmação instantânea no WhatsApp.
            </p>
          </div>

          {/* Botões de Navegação Gratuita (Demo Interativa) */}
          <div className="glass-panel space-y-3 rounded-3xl p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
              Experimente agora gratuitamente
            </p>

            <Link
              to="/demo/admin"
              className="btn-glass group flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300 shadow-[0_0_16px_rgba(255,46,136,0.25)] transition group-hover:shadow-[0_0_24px_rgba(255,46,136,0.5)]">
                  <LayoutDashboard className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">
                    Veja como fica seu painel ADM
                  </span>
                  <span className="block text-xs text-zinc-400">
                    Navegue por um painel fictício com agenda, serviços e cores
                  </span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-rose-400 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              to="/demo/vitrine"
              className="btn-glass group flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pink-400/40 bg-pink-500/15 text-pink-300 shadow-[0_0_16px_rgba(236,72,153,0.25)] transition group-hover:shadow-[0_0_24px_rgba(236,72,153,0.5)]">
                  <Eye className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">
                    Veja como fica sua vitrine pública
                  </span>
                  <span className="block text-xs text-zinc-400">
                    Simule a experiência completa da sua cliente ao agendar
                  </span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-rose-400 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
              <p className="font-semibold">Ambiente aguardando credenciais do Supabase</p>
              <p className="mt-1 leading-relaxed text-amber-100/80">
                Preencha <code className="rounded bg-black/40 px-1 py-0.5">.env</code> com sua URL e
                chave do Supabase e execute{' '}
                <code className="rounded bg-black/40 px-1 py-0.5">supabase/schema.sql</code>.
              </p>
            </div>
          )}
        </div>

        {/* Coluna Formulário Vitrificado Obsidian + Rose Neon */}
        <div className="lg:col-span-7">
          <div className="glass-panel rounded-3xl p-6 sm:p-8">
            {/* Alternância Entrar / Cadastre-se */}
            <div className="mb-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setCategoryError(null);
                }}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'btn-neon'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-white'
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
                    ? 'btn-neon'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                Cadastre-se
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-bold text-white">
                {mode === 'login' ? 'Acesse seu painel' : 'Crie a conta do seu estúdio'}
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                {mode === 'login'
                  ? 'Entre com seu e-mail e senha para gerenciar sua vitrine e agendamentos.'
                  : 'Personalize sua paleta, envie sua logo e comece a receber agendamentos.'}
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-sm text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                        Nome do Estúdio <span className="neon-text">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          required
                          value={studioName}
                          onChange={(e) => setStudioName(e.target.value)}
                          placeholder="Ex.: Studio Bela Flor"
                          className="input-glass w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                        Seu Nome
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="Ex.: Camila Souza"
                          className="input-glass w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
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
                <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                  E-mail <span className="neon-text">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@seuestudio.com"
                    className="input-glass w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
                  Senha <span className="neon-text">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="input-glass w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-neon mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'login' ? 'Entrando...' : 'Criando seu estúdio...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Entrar no Painel' : 'Criar Meu Estúdio'}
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
