import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  authenticateRequest,
  getSupabaseAdmin,
  isMasterEmail,
  setCorsHeaders,
  slugifyText,
} from './_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const auth = await authenticateRequest(req);
  if (!auth.user) {
    return res.status(auth.status ?? 401).json({ error: auth.error });
  }

  if (!isMasterEmail(auth.user.email)) {
    return res.status(403).json({
      error: 'Acesso negado. Apenas o Master pode gerenciar tipos de serviço.',
    });
  }

  const supabase = getSupabaseAdmin();

  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('service_categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ categories: data ?? [] });
    }

    if (req.method === 'POST') {
      const name = String(req.body?.name ?? '').trim();
      if (!name) {
        return res.status(400).json({ error: 'Informe o nome do tipo de serviço.' });
      }

      const rawSlug = String(req.body?.slug ?? '').trim();
      const slug = slugifyText(rawSlug || name);
      if (!slug) {
        return res.status(400).json({ error: 'Não foi possível gerar um slug válido.' });
      }

      const { data, error } = await supabase
        .from('service_categories')
        .insert({
          name,
          slug,
          is_active: true,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          return res.status(409).json({ error: 'Já existe uma categoria com este nome ou slug.' });
        }
        return res.status(500).json({ error: error.message });
      }

      return res.status(201).json({ category: data });
    }

    if (req.method === 'PATCH') {
      const id = String(req.body?.id ?? '').trim();
      if (!id) {
        return res.status(400).json({ error: 'ID da categoria é obrigatório.' });
      }

      const updates: Record<string, unknown> = {};
      if (typeof req.body?.is_active === 'boolean') {
        updates.is_active = req.body.is_active;
      }
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        updates.name = req.body.name.trim();
      }
      if (typeof req.body?.slug === 'string' && req.body.slug.trim()) {
        updates.slug = slugifyText(req.body.slug);
      }

      const { data, error } = await supabase
        .from('service_categories')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ category: data });
    }

    if (req.method === 'DELETE') {
      const id = String(req.query.id ?? req.body?.id ?? '').trim();
      if (!id) {
        return res.status(400).json({ error: 'ID da categoria é obrigatório.' });
      }

      const { error } = await supabase.from('service_categories').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ ok: true, id });
    }

    return res.status(405).json({ error: 'Método não permitido.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao gerenciar categorias.';
    return res.status(500).json({ error: message });
  }
}
