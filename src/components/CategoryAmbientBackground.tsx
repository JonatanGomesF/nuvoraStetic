import { useEffect, useMemo, useState } from 'react';
import { hexToRgba } from '../utils/format';

export interface AmbientBackgroundImage {
  src: string;
  alt: string;
}

const IMAGE_LIBRARY = {
  unhaManicure: {
    src: '/backgrounds/unha-manicure.jpg',
    alt: 'Unhas em gel em salão de beleza',
  },
  unhaCabineAzul: {
    src: '/backgrounds/unha-cabine-azul.jpg',
    alt: 'Cabine UV LED de luz azul para unhas',
  },
  sobrancelha: {
    src: '/backgrounds/sobrancelha.jpg',
    alt: 'Design de sobrancelhas em estúdio de estética',
  },
  cilios: {
    src: '/backgrounds/cilios.jpg',
    alt: 'Extensão de cílios em estúdio de beleza',
  },
  maquiagem: {
    src: '/backgrounds/maquiagem.jpg',
    alt: 'Bancada de maquiagem profissional',
  },
  cabeloSalao: {
    src: '/backgrounds/cabelo-salao.jpg',
    alt: 'Salão de beleza e cabelos',
  },
  salaoEstetica: {
    src: '/backgrounds/salao-estetica.jpg',
    alt: 'Ambiente de estúdio e salão de estética',
  },
} as const;

function getImagesForSingleSlug(rawSlug: string): AmbientBackgroundImage[] {
  const s = rawSlug
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/(unha|nail|manicur|pedicur|esmal|fibra|gel)/.test(s)) {
    return [
      IMAGE_LIBRARY.unhaManicure,
      IMAGE_LIBRARY.unhaCabineAzul,
      IMAGE_LIBRARY.salaoEstetica,
    ];
  }
  if (/(sobrancelh|brow|henna|micro|design)/.test(s)) {
    return [IMAGE_LIBRARY.sobrancelha, IMAGE_LIBRARY.salaoEstetica];
  }
  if (/(cilio|lash|extens|fio-a-fio|volume)/.test(s)) {
    return [IMAGE_LIBRARY.cilios, IMAGE_LIBRARY.salaoEstetica];
  }
  if (/(maquiag|make|glam|penteado|noiva)/.test(s)) {
    return [IMAGE_LIBRARY.maquiagem, IMAGE_LIBRARY.salaoEstetica];
  }
  if (/(cabelo|hair|loiro|tintur|mecha|escova|progressiv|corte)/.test(s)) {
    return [IMAGE_LIBRARY.cabeloSalao, IMAGE_LIBRARY.salaoEstetica];
  }

  return [IMAGE_LIBRARY.salaoEstetica];
}

/**
 * Resolve exclusivamente as imagens correspondentes aos tipos de serviço escolhidos pela cliente.
 * Exemplo: se escolheu apenas "unha", retorna apenas unhas, cabine de luz azul e salão.
 * Se escolheu "unha", "sobrancelha" e "cilios", intercala todas as relacionadas.
 */
export function resolveBackgroundImages(
  categorySlugs: string[],
  activeCategorySlug?: string | null
): AmbientBackgroundImage[] {
  const slugsToUse =
    activeCategorySlug && activeCategorySlug !== 'all'
      ? [activeCategorySlug]
      : categorySlugs.filter(Boolean);

  if (slugsToUse.length === 0) {
    return [IMAGE_LIBRARY.salaoEstetica];
  }

  // Intercala imagens primárias de cada categoria primeiro para máxima variedade
  const buckets = slugsToUse.map((slug) => getImagesForSingleSlug(slug));
  const seen = new Set<string>();
  const result: AmbientBackgroundImage[] = [];

  const maxLen = Math.max(...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const img = bucket[i];
      if (!img || seen.has(img.src)) continue;
      // Quando há múltiplas categorias específicas, coloca o salão genérico por último
      if (slugsToUse.length > 1 && img.src === IMAGE_LIBRARY.salaoEstetica.src) continue;
      seen.add(img.src);
      result.push(img);
    }
  }

  // Se escolheu apenas 1 categoria ou sobrou só genérica, garante o salão como complemento
  if (result.length === 0) {
    return [IMAGE_LIBRARY.salaoEstetica];
  }

  return result;
}

interface CategoryAmbientBackgroundProps {
  categorySlugs: string[];
  activeCategorySlug?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  variant?: 'admin' | 'showcase';
}

export function CategoryAmbientBackground({
  categorySlugs,
  activeCategorySlug = null,
  primaryColor = '#ff2e88',
  accentColor = '#fb7185',
  variant = 'admin',
}: CategoryAmbientBackgroundProps) {
  const primary = primaryColor?.trim() || '#ff2e88';
  const accent = accentColor?.trim() || '#fb7185';

  const images = useMemo(
    () => resolveBackgroundImages(categorySlugs, activeCategorySlug),
    [categorySlugs, activeCategorySlug]
  );

  const [activeIndex, setActiveIndex] = useState(0);

  // Reseta índice quando a lista de imagens muda (ex.: cliente troca filtro ou categoria)
  useEffect(() => {
    setActiveIndex(0);
  }, [images]);

  // Transição suave automática entre as fotos das categorias da cliente
  useEffect(() => {
    if (images.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % images.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [images.length]);

  const photoOpacity = variant === 'showcase' ? 'opacity-80' : 'opacity-65';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07060a]"
    >
      {/* Camada de fotos editoriais dinâmicas por categoria */}
      {images.map((img, idx) => {
        const isCurrent = idx === activeIndex;
        return (
          <img
            key={img.src}
            src={img.src}
            alt=""
            loading={idx === 0 ? 'eager' : 'lazy'}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[1600ms] ease-in-out ${
              isCurrent ? `${photoOpacity} scale-105` : 'opacity-0 scale-100'
            }`}
          />
        );
      })}

      {/* Véu cinematográfico equilibrado: imagens bem visíveis ao fundo com leitura nítida */}
      <div
        className="absolute inset-0"
        style={{
          background:
            variant === 'showcase'
              ? 'linear-gradient(180deg, rgba(7,6,10,0.34) 0%, rgba(7,6,10,0.48) 55%, rgba(7,6,10,0.76) 100%)'
              : 'linear-gradient(180deg, rgba(7,6,10,0.46) 0%, rgba(7,6,10,0.56) 50%, rgba(7,6,10,0.78) 100%)',
        }}
      />

      {/* Aura Neon sincronizada com a paleta pessoal da cliente */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle at 14% 12%, ${hexToRgba(primary, 0.2)}, transparent 44%), radial-gradient(circle at 86% 18%, ${hexToRgba(accent, 0.16)}, transparent 42%), radial-gradient(circle at 50% 95%, ${hexToRgba(primary, 0.12)}, transparent 48%)`,
        }}
      />
    </div>
  );
}
