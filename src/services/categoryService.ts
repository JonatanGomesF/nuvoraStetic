import { supabase } from '../lib/supabase';
import type { ServiceCategory } from '../types';
import { slugify } from '../utils/format';

export async function fetchActiveServiceCategories(): Promise<ServiceCategory[]> {
  const { data, error } = await supabase
    .from('service_categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Erro ao carregar tipos de serviço: ${error.message}`);
  }

  return (data ?? []) as ServiceCategory[];
}

export async function fetchAllServiceCategories(): Promise<ServiceCategory[]> {
  const { data, error } = await supabase
    .from('service_categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Erro ao carregar categorias: ${error.message}`);
  }

  return (data ?? []) as ServiceCategory[];
}

export async function createServiceCategory(
  name: string,
  accessToken?: string
): Promise<ServiceCategory> {
  const cleanName = name.trim();
  const slug = slugify(cleanName);

  if (!cleanName || !slug) {
    throw new Error('Informe um nome válido para o tipo de serviço.');
  }

  if (accessToken) {
    try {
      const res = await fetch('/api/admin-categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ name: cleanName, slug }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = (await res.json()) as { category?: ServiceCategory; error?: string };
        if (!res.ok) throw new Error(body.error || 'Erro ao criar tipo de serviço.');
        if (body.category) return body.category;
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const { data, error } = await supabase
    .from('service_categories')
    .insert({ name: cleanName, slug, is_active: true })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Já existe um tipo de serviço com este nome ou slug.');
    }
    throw new Error(error.message);
  }

  return data as ServiceCategory;
}

export async function toggleServiceCategory(
  id: string,
  isActive: boolean,
  accessToken?: string
): Promise<ServiceCategory> {
  if (accessToken) {
    try {
      const res = await fetch('/api/admin-categories', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, is_active: isActive }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = (await res.json()) as { category?: ServiceCategory; error?: string };
        if (!res.ok) throw new Error(body.error || 'Erro ao atualizar status da categoria.');
        if (body.category) return body.category;
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const { data, error } = await supabase
    .from('service_categories')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as ServiceCategory;
}

export async function deleteServiceCategory(id: string, accessToken?: string): Promise<void> {
  if (accessToken) {
    try {
      const res = await fetch(`/api/admin-categories?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) throw new Error(body.error || 'Erro ao excluir categoria.');
        return;
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  const { error } = await supabase.from('service_categories').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Inscreve para mudanças em tempo real na tabela service_categories.
 */
export function subscribeToServiceCategories(onChange: () => void): () => void {
  const channel = supabase
    .channel('service-categories-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'service_categories' },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
