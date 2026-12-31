// Service Worker NUVORA Stetic — PWA + Notificações Push na Barra do Celular

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Necessário para critérios de instalação PWA no Android/Chrome
self.addEventListener('fetch', () => {
  // Rede padrão (mantém dados sempre frescos do Supabase e /api)
});

// Recebe notificações Web Push em segundo plano e exibe na barra de notificações do celular
self.addEventListener('push', (event) => {
  let payload = {
    title: 'NUVORA Stetic — Novo Agendamento',
    body: 'Você recebeu um novo agendamento na sua vitrine!',
    url: '/',
    tag: 'nuvora-appointment',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [200, 100, 200],
    tag: payload.tag || 'nuvora-appointment',
    renotify: true,
    requireInteraction: false,
    data: {
      url: payload.url || '/',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Ao tocar na notificação na barra do celular, abre ou foca o Painel Admin
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl);
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
