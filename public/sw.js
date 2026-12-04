// Domus PWA Service Worker
const CACHE_NAME = 'domus-cache-v4';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png'
];

// Permitir que a pÃ¡gina principal force a atualizaÃ§Ã£o imediata do SW
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// InstalaÃ§Ã£o do Service Worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch((err) => {
        console.warn('[SW] Falha ao prÃ©-carregar alguns assets core:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// AtivaÃ§Ã£o e limpeza de caches antigos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Removendo cache antigo:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// InterceptaÃ§Ã£o de requisiÃ§Ãµes
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Ignorar requisiÃ§Ãµes que nÃ£o sejam GET
  if (request.method !== 'GET') {
    return;
  }

  // Ignorar chamadas para o Supabase, Asaas ou APIs externas de dados
  if (
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('asaas.com') ||
    url.pathname.startsWith('/rest/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/functions/')
  ) {
    return;
  }

  // RequisiÃ§Ãµes de NavegaÃ§Ã£o (HTML): Network-First com fallback para cache
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(request);
          if (cachedResponse) {
            return cachedResponse;
          }
          // Fallback para index.html (SPA routing offline)
          return caches.match('/index.html');
        })
    );
    return;
  }

  // Assets de cÃ³digo (.js, .css, /assets/): Network-First para garantir que novas versÃµes nunca fiquem presas em cache antigo
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const ct = response.headers.get('content-type') || '';
          // Se o servidor respondeu com text/html para um .js (ex: 404 reescrito para index.html), NÃƒO salva no cache
          if (response.status === 200 && !ct.includes('text/html')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            return response;
          }
          // Se nÃ£o for 200 OK (ex: 404 durante deploy), tenta cache; se nÃ£o houver, retorna 503 explÃ­cito
          // para nÃ£o enviar HTML como JS (que falha silenciosamente e deixa tela em branco)
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            return new Response('Asset temporariamente indisponÃ­vel', { status: 503, statusText: 'Service Unavailable' });
          });
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response('Asset indisponÃ­vel offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  // MÃ­dia e Fontes (.woff2, .png, .svg, .webp): Cache-First com fallback para rede
  if (
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webp')
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        return (
          cachedResponse ||
          fetch(request).then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
        );
      })
    );
  }
});
