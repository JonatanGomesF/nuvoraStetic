import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import type { ServiceCategory } from '../types';

interface CategoryMultiSelectProps {
  categories: ServiceCategory[];
  selectedSlugs: string[];
  onChange: (slugs: string[]) => void;
  onOpen?: () => void;
  loading?: boolean;
  label?: string;
  placeholder?: string;
  required?: boolean;
  error?: string | null;
}

export function CategoryMultiSelect({
  categories,
  selectedSlugs,
  onChange,
  onOpen,
  loading = false,
  label = 'Tipos de Serviço que você presta',
  placeholder = 'Selecione um ou mais tipos de serviço...',
  required = true,
  error = null,
}: CategoryMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) => cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q)
    );
  }, [categories, query]);

  const selectedItems = useMemo(
    () => categories.filter((c) => selectedSlugs.includes(c.slug)),
    [categories, selectedSlugs]
  );

  const toggleSlug = (slug: string) => {
    if (selectedSlugs.includes(slug)) {
      onChange(selectedSlugs.filter((item) => item !== slug));
    } else {
      onChange([...selectedSlugs, slug]);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
          {label} {required && <span className="neon-text">*</span>}
        </label>
      )}

      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next && onOpen) onOpen();
            return next;
          });
        }}
        className={`input-glass flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-sm ${
          error ? 'border-red-400/70' : open ? 'border-rose-400/75 ring-2 ring-rose-500/20' : ''
        }`}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {loading ? (
            <span className="text-zinc-400">Carregando categorias...</span>
          ) : selectedItems.length === 0 ? (
            <span className="text-zinc-400">{placeholder}</span>
          ) : (
            selectedItems.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-100"
              >
                {cat.name}
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSlug(cat.slug);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleSlug(cat.slug);
                    }
                  }}
                  className="rounded-full p-0.5 text-rose-200 hover:bg-rose-500/30 hover:text-white"
                  aria-label={`Remover ${cat.name}`}
                >
                  <X className="h-3 w-3" />
                </span>
              </span>
            ))
          )}
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-white/15 bg-[#110e19]/95 shadow-2xl shadow-black/70 backdrop-blur-xl">
          <div className="border-b border-white/10 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar tipo de serviço..."
                className="input-glass w-full rounded-xl py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5">
            {loading ? (
              <div className="px-3 py-6 text-center text-sm text-zinc-400">
                Carregando tipos de serviço...
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-zinc-400">
                {categories.length === 0
                  ? 'Nenhuma categoria ativa cadastrada no Supabase.'
                  : 'Nenhuma categoria encontrada para essa busca.'}
              </div>
            ) : (
              filtered.map((cat) => {
                const isSelected = selectedSlugs.includes(cat.slug);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleSlug(cat.slug)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${
                      isSelected
                        ? 'bg-rose-500/20 font-semibold text-white'
                        : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                          isSelected
                            ? 'border-rose-400 bg-rose-500 text-white shadow-[0_0_12px_rgba(255,46,136,0.5)]'
                            : 'border-white/25 bg-black/40'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span>{cat.name}</span>
                    </span>
                    <span className="text-[11px] font-medium text-zinc-500">/{cat.slug}</span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-white/10 bg-black/30 px-3 py-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-rose-400" />
              {selectedSlugs.length} selecionado(s)
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-rose-400 hover:text-rose-300"
            >
              Concluir
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-1.5 text-xs font-medium text-red-400">{error}</p>}
    </div>
  );
}
