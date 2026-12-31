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
import { InstallAppButton } from './InstallAppButton';

interface AuthScreenProps {
  onAuthComplete: () => Promise<void>;
}

const PRESENTATION_SLIDES = [
  {
    src: '/backgrounds/hero-nuvora.jpg',
    label: 'Estúdio Luxo',
    tagline: 'Experiência editorial para seu estúdio de beleza',
  },
  {
    src: '/backgrounds/sobrancelha.jpg',
    label: 'Sobrancelhas',
    tagline: 'Design estratégico, henna & brow lamination',
  },
  {
    src: '/backgrounds/unha-manicure.jpg',
    label: 'Unhas em Gel',
    tagline: 'Alongamentos, esmaltação em gel e nail art',
  },
  {
    src: '/backgrounds/unha-cabine-azul.jpg',
    label: 'Cabine UV/LED',
    tagline: 'Estrutura moderna para nail designers',
  },
  {
    src: '/backgrounds/cilios.jpg',
    label: 'Cílios',
    tagline: 'Extensão fio a fio e volume brasileiro',
  },
  {
    src: '/backgrounds/maquiagem.jpg',
    label: 'Maquiagem',
    tagline: 'Produções sociais, glam e noivas',
  },
  {
    src: '/backgrounds/cabelo-salao.jpg',
    label: 'Cabelos & Salão',
    tagline: 'Loiros iluminados, mechas e tratamentos',
  },
];

export function AuthScreen({ onAuthComplete }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [activeSlide, setActiveSlide] = useState(0);
  const [autoPlayPaused, setAutoPlayPaused] = useState(false);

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

  // Carrossel suave de apresentação exibindo todos os serviços ao fundo
  useEffect(() => {
    if (autoPlayPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % PRESENTATION_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoPlayPaused]);

  const loadCategories = async () => {
    if (!isSupabaseConfigured) {
      setLoadingCategories(false);
      return;
    }
    try {
      const data = await fetchActiveServiceCategories();
      setCategories(data);
      setSelectedCategories((prev) => prev.filter((slug) => data.some((c) => c.slug === slug)));
      setCategoryError(null);
    } catch (err) {
      console.error(err);
      setCategoryError(
        err instanceof Error ? err.message : 'Erro ao carregar tipos de serviço do Supabase.'
      );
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

  const currentSlide = PRESENTATION_SLIDES[activeSlide] ?? PRESENTATION_SLIDES[0];

  return (
    <div className="relative flex min-h-screen items-center overflow-hidden px-4 py-10 text-zinc-100">
      {/* Fundo Editorial Vibrante em Tela Cheia com Todos os Serviços */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-[#07060a]">
        {PRESENTATION_SLIDES.map((slide, idx) => {
          const isCurrent = idx === activeSlide;
          return (
            <img
              key={slide.src}
              src={slide.src}
              alt=""
              loading={idx === 0 ? 'eager' : 'lazy'}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[1400ms] ease-in-out ${
                isCurrent ? 'scale-105 opacity-85' : 'scale-100 opacity-0'
              }`}
            />
          );
        })}

        {/* Gradiente leve para realçar as imagens ao fundo sem perder leitura */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(115deg, rgba(7,6,10,0.72) 0%, rgba(7,6,10,0.38) 48%, rgba(7,6,10,0.68) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 12% 16%, rgba(255,46,136,0.22), transparent 42%), radial-gradient(circle at 86% 84%, rgba(251,113,133,0.18), transparent 44%)',
          }}
        />
      </div>

      {/* Conteúdo Principal */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-12">
        {/* Coluna Apresentação + Galeria Visual + Demos Gratuitas */}
        <div className="space-y-6 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/50 bg-black/55 px-4 py-1.5 text-xs font-semibold text-rose-100 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-rose-400" />
              Plataforma SaaS para Estética & Beleza
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
              {currentSlide.label}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-serif-display text-5xl font-bold tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)] sm:text-6xl">
              NUVORA <span className="neon-text">Stetic</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-zinc-100 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
              Sua vitrine pública personalizada e agenda inteligente em um só lugar. Encante suas
              clientes com agendamentos diretos e confirmação instantânea no WhatsApp.
            </p>
          </div>

          {/* Galeria Interativa de Especialidades (clique/hover muda o fundo em tempo real!) */}
          <div
            className="glass-panel rounded-3xl p-4"
            onMouseEnter={() => setAutoPlayPaused(true)}
            onMouseLeave={() => setAutoPlayPaused(false)}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Feito para cada especialidade de beleza
              </p>
              <span className="truncate text-[11px] text-zinc-300">{currentSlide.tagline}</span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {PRESENTATION_SLIDES.map((slide, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    onMouseEnter={() => setActiveSlide(idx)}
                    className={`group relative h-16 overflow-hidden rounded-xl border transition-all duration-300 ${
                      isActive
                        ? 'scale-[1.04] border-rose-400 shadow-[0_0_18px_rgba(255,46,136,0.55)]'
                        : 'border-white/20 opacity-80 hover:scale-[1.03] hover:border-rose-300/70 hover:opacity-100'
                    }`}
                    title={slide.label}
                  >
                    <img
                      src={slide.src}
                      alt={slide.label}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-1 py-1 text-center text-[9px] font-bold leading-tight text-white">
                      {slide.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Botões de Navegação Gratuita (Demo Interativa) */}
          <div className="glass-panel space-y-3 rounded-3xl p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
              Experimente agora gratuitamente
            </p>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <Link
                to="/demo/admin"
                className="btn-glass group flex items-center justify-between gap-2.5 rounded-2xl px-4 py-3.5 text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/45 bg-rose-500/20 text-rose-200 shadow-[0_0_16px_rgba(255,46,136,0.28)] transition group-hover:shadow-[0_0_24px_rgba(255,46,136,0.55)]">
                    <LayoutDashboard className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-xs font-bold text-white sm:text-sm">
                      Veja como fica seu painel ADM
                    </span>
                    <span className="block text-[11px] text-zinc-300">
                      Agenda, serviços e paleta
                    </span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-rose-400 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/demo/vitrine"
                className="btn-glass group flex items-center justify-between gap-2.5 rounded-2xl px-4 py-3.5 text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pink-400/45 bg-pink-500/20 text-pink-200 shadow-[0_0_16px_rgba(236,72,153,0.28)] transition group-hover:shadow-[0_0_24px_rgba(236,72,153,0.55)]">
                    <Eye className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-xs font-bold text-white sm:text-sm">
                      Veja como fica sua vitrine pública
                    </span>
                    <span className="block text-[11px] text-zinc-300">
                      Visão da sua cliente final
                    </span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-rose-400 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
            <div className="pt-1">
              <InstallAppButton className="w-full py-2.5" />
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/15 p-4 text-xs text-amber-200 backdrop-blur-md">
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
        <div className="lg:col-span-6">
          <div className="glass-panel rounded-3xl p-6 sm:p-8">
            <div className="mb-6 grid grid-cols-2 rounded-2xl border border-white/15 bg-black/50 p-1">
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
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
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
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                Cadastre-se
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-bold text-white">
                {mode === 'login' ? 'Acesse seu painel' : 'Crie a conta do seu estúdio'}
              </h2>
              <p className="mt-1 text-sm text-zinc-300">
                {mode === 'login'
                  ? 'Entre com seu e-mail e senha para gerenciar sua vitrine e agendamentos.'
                  : 'Personalize sua paleta, envie sua logo e comece a receber agendamentos.'}
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-500/45 bg-red-500/20 px-4 py-3 text-sm text-red-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-500/45 bg-emerald-500/20 px-4 py-3 text-sm text-emerald-100">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-zinc-100">
                        Nome do Estúdio <span className="neon-text">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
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
                      <label className="mb-1.5 block text-sm font-semibold text-zinc-100">
                        Seu Nome
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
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
                    onOpen={() => {
                      if (categories.length === 0) {
                        setLoadingCategories(true);
                        void loadCategories();
                      }
                    }}
                    loading={loadingCategories}
                    required
                    error={categoryError}
                  />
                </>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-100">
                  E-mail <span className="neon-text">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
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
                <label className="mb-1.5 block text-sm font-semibold text-zinc-100">
                  Senha <span className="neon-text">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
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
