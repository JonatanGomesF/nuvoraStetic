import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { Loader2, Sparkles } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AuthScreen } from './components/AuthScreen';
import { EntrepreneurDashboard } from './components/EntrepreneurDashboard';
import { PaywallPixScreen } from './components/PaywallPixScreen';
import { PublicShowcase } from './components/PublicShowcase';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchMyProfile, provisionEntrepreneurAccount } from './services/studioService';
import {
  ensureInitialTrialSubscription,
  evaluateSubscription,
  fetchMySubscription,
  isMasterEmail,
} from './services/subscriptionService';
import type { SteticProfile, SubscriptionRecord } from './types';

function WorkspaceApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [profile, setProfile] = useState<SteticProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [manualPaywallOpen, setManualPaywallOpen] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const hydrateUserWorkspace = useCallback(async (activeSession: Session | null) => {
    setBootError(null);

    if (!activeSession?.user) {
      setProfile(null);
      setSubscription(null);
      setManualPaywallOpen(false);
      setInitializing(false);
      return;
    }

    const user = activeSession.user;
    const email = user.email ?? '';

    // Conta Master exclusiva: não precisa de stetic_profiles nem paywall
    if (isMasterEmail(email)) {
      setProfile(null);
      setSubscription(null);
      setInitializing(false);
      return;
    }

    try {
      let userProfile = await fetchMyProfile(user.id);

      // Se a conta veio de confirmação de e-mail, provisiona perfil + trial automaticamente
      if (!userProfile) {
        const meta = user.user_metadata ?? {};
        const metaStudioName =
          typeof meta.studio_name === 'string' && meta.studio_name.trim()
            ? meta.studio_name.trim()
            : `Estúdio ${(email.split('@')[0] || 'Nuvora').replace(/[^a-zA-Z0-9 ]/g, ' ')}`;
        const metaOwnerName =
          typeof meta.owner_name === 'string' ? meta.owner_name : null;
        const metaCategories = Array.isArray(meta.service_categories)
          ? (meta.service_categories as string[])
          : [];

        userProfile = await provisionEntrepreneurAccount({
          userId: user.id,
          email,
          ownerName: metaOwnerName,
          studioName: metaStudioName,
          serviceCategories: metaCategories,
        });
      }

      let userSub = await fetchMySubscription(user.id);
      if (!userSub) {
        userSub = await ensureInitialTrialSubscription(user.id, email);
      }

      setProfile(userProfile);
      setSubscription(userSub);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Erro ao carregar sua conta.');
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setInitializing(false);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      void hydrateUserWorkspace(data.session);
    });

    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void hydrateUserWorkspace(nextSession);
    });

    return () => {
      mounted = false;
      authSub.unsubscribe();
    };
  }, [hydrateUserWorkspace]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setSubscription(null);
    setManualPaywallOpen(false);
  };

  const handleRefreshWorkspace = async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await hydrateUserWorkspace(data.session);
    setManualPaywallOpen(false);
  };

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-slate-900">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-700 text-white shadow-sm">
          <Sparkles className="h-6 w-6" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
          Carregando NUVORA Stetic...
        </div>
      </div>
    );
  }

  if (!session?.user) {
    return <AuthScreen onAuthComplete={handleRefreshWorkspace} />;
  }

  const userEmail = session.user.email ?? '';

  if (isMasterEmail(userEmail)) {
    return (
      <AdminView
        userEmail={userEmail}
        accessToken={session.access_token}
        onSignOut={handleSignOut}
      />
    );
  }

  if (bootError || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Não foi possível carregar seu painel</h2>
          <p className="mt-2 text-sm text-slate-600">
            {bootError ||
              'Verifique se o script supabase/schema.sql foi executado no seu banco Supabase.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshWorkspace()}
              className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  const evaluated = evaluateSubscription(subscription, userEmail);

  if (!evaluated.hasAccess || manualPaywallOpen) {
    return (
      <PaywallPixScreen
        userEmail={userEmail}
        studioName={profile.studio_name}
        accessToken={session.access_token}
        subscription={subscription}
        canReturnToPanel={evaluated.hasAccess}
        onReturnToPanel={() => setManualPaywallOpen(false)}
        onPaymentApproved={handleRefreshWorkspace}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <EntrepreneurDashboard
      profile={profile}
      subscription={subscription}
      onProfileUpdated={(updated) => setProfile(updated)}
      onOpenPaywall={() => setManualPaywallOpen(true)}
      onSignOut={handleSignOut}
    />
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/v/:slug" element={<PublicShowcase />} />
        <Route path="*" element={<WorkspaceApp />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
