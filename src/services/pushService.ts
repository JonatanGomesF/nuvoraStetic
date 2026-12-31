import { supabase } from '../lib/supabase';

const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ||
  'BBfjSA-mX2calMa9qbCkl7vdsMhArEpxnDwQi2WSIrieieK0QCyqqPSu2MKvx6C_FKOkgQsM7NlJ40oZ2W4_Sl0';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch (err) {
    console.warn('Falha ao registrar Service Worker:', err);
    return null;
  }
}

export async function getCurrentPushStatus(): Promise<{
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
}> {
  if (!isPushSupported()) {
    return { supported: false, permission: 'unsupported', subscribed: false };
  }

  const permission = Notification.permission;
  if (permission !== 'granted') {
    return { supported: true, permission, subscribed: false };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return { supported: true, permission, subscribed: Boolean(sub) };
  } catch {
    return { supported: true, permission, subscribed: false };
  }
}

/**
 * Solicita permissão e inscreve o celular/navegador da usuária para receber
 * notificações na barra de notificações a cada novo agendamento.
 */
export async function enablePushNotificationsForUser(userId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      message:
        'Este navegador não suporta Web Push. No iPhone, instale o app na Tela de Início primeiro (Compartilhar → Adicionar à Tela de Início) e abra o app instalado.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        'Permissão de notificações negada. Ative as notificações nas configurações do navegador para receber alertas no celular.',
    };
  }

  const reg = (await registerAppServiceWorker()) ?? (await navigator.serviceWorker.ready);
  if (!reg) {
    return { ok: false, message: 'Service Worker não disponível neste navegador.' };
  }

  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  const subJson = subscription.toJSON();
  const endpoint = subJson.endpoint;
  const p256dh = subJson.keys?.p256dh;
  const auth = subJson.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    return { ok: false, message: 'Não foi possível ler as chaves de notificação deste aparelho.' };
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth,
      user_agent: navigator.userAgent.slice(0, 250),
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    return {
      ok: false,
      message: `Erro ao salvar dispositivo no Supabase (rode a tabela push_subscriptions do schema.sql): ${error.message}`,
    };
  }

  return {
    ok: true,
    message: 'Notificações ativadas! Todos os novos agendamentos aparecerão na barra do seu celular.',
  };
}

/**
 * Re-sincroniza silenciosamente caso a usuária já tenha concedido permissão antes.
 */
export async function syncPushSubscriptionIfPermitted(userId: string): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = (await registerAppServiceWorker()) ?? (await navigator.serviceWorker.ready);
    if (!reg) return false;
    await navigator.serviceWorker.ready;

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return false;
    }

    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: subJson.endpoint,
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
        user_agent: navigator.userAgent.slice(0, 250),
      },
      { onConflict: 'endpoint' }
    );

    return !error;
  } catch {
    return false;
  }
}

export async function sendTestPushNotification(accessToken: string): Promise<{
  ok: boolean;
  sent: number;
  message?: string;
}> {
  const res = await fetch('/api/notify-appointment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ action: 'test' }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    sent?: number;
    error?: string;
    reason?: string;
    message?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || 'Erro ao disparar notificação de teste.');
  }

  return {
    ok: Boolean(data.ok),
    sent: Number(data.sent ?? 0),
    message: data.reason || data.message,
  };
}

/**
 * Dispara notificação push para o celular da empreendedora logo após um agendamento público.
 */
export async function triggerAppointmentPushNotification(appointmentId: string): Promise<void> {
  try {
    await fetch('/api/notify-appointment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'appointment',
        appointmentId,
      }),
    });
  } catch {
    // Nunca impede o fluxo do agendamento caso o push falhe
  }
}

/**
 * Exibe notificação nativa local via Service Worker quando o Painel Admin já está aberto.
 */
export async function showLocalAppointmentNotification(title: string, body: string): Promise<void> {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `nuvora-live-${Date.now()}`,
    });
  } catch {
    // Ignora silenciosamente
  }
}
