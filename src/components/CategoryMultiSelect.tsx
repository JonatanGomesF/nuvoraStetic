import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import type { ServiceCategory } from '../types';

interface CategoryMultiSelectProps {
  categories: ServiceCategory[];
  selectedSlugs: string[];
  onChange: (slugs: string[]) => void;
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
        <label className="mb-1.5 block text-sm font-semibold text-slate-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2 text-left text-sm transition focus:outline-none focus:ring-2 ${
          error
            ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
            : open
              ? 'border-rose-400 ring-2 ring-rose-100'
              : 'border-slate-300 hover:border-slate-400 focus:border-rose-400 focus:ring-rose-100'
        }`}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {loading ? (
            <span className="text-slate-400">Carregando categorias...</span>
          ) : selectedItems.length === 0 ? (
            <span className="text-slate-400">{placeholder}</span>
          ) : (
            selectedItems.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200"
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
                  className="rounded-full p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-800"
                  aria-label={`Remover ${cat.name}`}
                >
                  <X className="h-3 w-3" />
                </span>
              </span>
            ))
          )}
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70">
          <div className="border-b border-slate-100 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar tipo de serviço..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5">
            {loading ? (
              <div className="px-3 py-6 text-center text-sm text-slate-500">
                Carregando tipos de serviço...
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-slate-500">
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
                        ? 'bg-rose-50 font-semibold text-rose-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                          isSelected
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span>{cat.name}</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">/{cat.slug}</span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-rose-500" />
              {selectedSlugs.length} selecionado(s)
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-rose-600 hover:text-rose-700"
            >
              Concluir
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
