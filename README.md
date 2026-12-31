# NUVORA Stetic

Plataforma SaaS multi-tenant de agendamento e vitrine pública para profissionais de estética e beleza, construída com **React, TypeScript, Tailwind CSS, Supabase e Mercado Pago Pix** (pronta para deploy na **Vercel**).

## Estrutura do Projeto

- `supabase/schema.sql` — Tabelas (`service_categories`, `stetic_profiles`, `stetic_services`, `stetic_appointments`, `subscriptions`), políticas RLS e bucket `studio-logos`.
- `api/` — Serverless Functions da Vercel:
  - `api/create-pix.ts` — Gera pagamento Pix no Mercado Pago usando `subscriptions.custom_price_brl` no servidor (fallback `R$ 51,00`).
  - `api/check-pix.ts` — Verifica pagamento no Mercado Pago e ativa assinatura por 30 dias.
  - `api/mp-webhook.ts` — Webhook assíncrono do Mercado Pago.
  - `api/admin-subscriptions.ts` — API exclusiva do Master (`jonatan.jc1919@gmail.com`) para listar clientes e executar `grant_trial`, `activate`, `revoke`, `update_price` e `delete`.
  - `api/admin-categories.ts` — API exclusiva do Master para gerenciar `service_categories`.
- `src/components/AdminView.tsx` — Painel Master (`jonatan.jc1919@gmail.com`).
- `src/components/EntrepreneurDashboard.tsx` — Painel Admin da empreendedora (Agendamentos, Serviços CRUD, Personalização da Vitrine).
- `src/components/PublicShowcase.tsx` — Vitrine pública `/v/:slug` (sem login, com agendamento e confirmação via WhatsApp).
- `src/components/PaywallPixScreen.tsx` — Tela de pagamento Pix NUVORA Stetic com valor dinâmico e polling a cada 5s.
- `src/services/subscriptionService.ts` — Regras de assinatura, trial, preço customizado e integração Pix.

## Configuração Rápida

### 1. Banco de Dados no Supabase
1. Crie um projeto no [Supabase](https://supabase.com).
2. Abra o **SQL Editor** e execute todo o conteúdo de `supabase/schema.sql`.
3. Em **Authentication → Providers → Email**, recomendamos desativar *Confirm email* se quiser que o cadastro já entre direto no teste de 3 dias (caso deixe ativado, a conta provisiona automaticamente no primeiro login).
4. Opcional (para atualização instantânea de categorias no cadastro): em **Database → Replication**, habilite Realtime na tabela `service_categories`.

### 2. Variáveis de Ambiente
Copie `.env.example` para `.env` (local) e configure as mesmas variáveis na **Vercel**:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MERCADOPAGO_ACCESS_TOKEN`
- `APP_BASE_URL` *(opcional, ex.: `https://nuvora-stetic.vercel.app` para webhook Pix)*

### 3. Executar Localmente
```bash
npm install
npm run dev
```
Para testar também as Serverless Functions (`/api/*`) localmente, use:
```bash
npx vercel dev
```

### 4. Acesso ao Painel Master
Cadastre ou crie no Supabase Auth uma conta com o e-mail `jonatan.jc1919@gmail.com`. Ao fazer login, o sistema direciona automaticamente para o **Painel Master**.
