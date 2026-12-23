/// <reference lib="webworker" />
import { Serwist, type PrecacheEntry, type SerwistGlobalConfig } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

// Cache strategy: every build asset is precached and served cache-first. Nothing else is
// cached at runtime yet (map tiles are considered in Step 3).
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    cleanupOutdatedCaches: true,
    // Next adds ?_rsc=... to route payload requests; the files are the same.
    ignoreURLParametersMatching: [/.*/],
  },
  // A new version waits until the user accepts it, so it never reloads mid-task.
  skipWaiting: false,
  clientsClaim: true,
  fallbacks: {
    entries: [{ url: '/offline/index.html', matcher: ({ request }) => request.destination === 'document' }],
  },
  runtimeCaching: [{ matcher: ({ request }) => request.destination === 'document', handler: { handle: ({ request }) => fetch(request) } }],
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Next's router sends HEAD before prefetching a route. Answer it from the precache offline.
serwist.registerCapture(
  ({ sameOrigin }) => sameOrigin,
  async ({ request, url }) => {
    try {
      return await fetch(request);
    } catch (error) {
      const path = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
      const cached = await serwist.matchPrecache(path);
      if (!cached) throw error;
      return new Response(null, { status: cached.status, headers: cached.headers });
    }
  },
  'HEAD',
);

serwist.addEventListeners();
