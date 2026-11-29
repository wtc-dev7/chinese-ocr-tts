const CACHE_NAME = 'mingdu-offline-v20';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './js/layout-analyzer.js',
  './js/s2t.js',
  './js/proofreader.js',
  './js/paddle-ocr.js',
  './js/ocr-engine.js',
  './js/tts-engine.js',
  './js/app.js',
  './vendor/tesseract/tesseract.min.js',
  './vendor/tesseract/worker.min.js',
  './vendor/tesseract/tesseract-core-lstm.wasm.js',
  './vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
  './vendor/tessdata/chi_tra.traineddata.gz',
  './vendor/tessdata/chi_sim.traineddata.gz',
  './vendor/tessdata/eng.traineddata.gz',
  './vendor/paddleocr/ort/ort.min.js',
  './vendor/paddleocr/ort/ort-wasm-simd-threaded.wasm',
  './vendor/paddleocr/ort/ort-wasm-simd-threaded.mjs',
  './vendor/paddleocr/models/ppocr_keys_v1.txt',
  './vendor/paddleocr/models/ppocrv5_dict.txt',
  './vendor/paddleocr/models/ppocrv6_dict.txt',
  './vendor/paddleocr/models/PP-OCRv6_small_det.onnx',
  './vendor/paddleocr/models/PP-OCRv6_small_rec.onnx',
  './vendor/paddleocr/models/ch_PP-OCRv4_det_infer.onnx',
  './vendor/paddleocr/models/ch_PP-OCRv4_rec_infer.onnx',
  './vendor/paddleocr/models/ch_PP-OCRv5_rec_mobile_infer.onnx',
  './vendor/paddleocr/models/ch_PP-OCRv3_det_infer.onnx',
  './vendor/paddleocr/models/ch_PP-OCRv3_rec_infer.onnx'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        PRECACHE_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch (err) {
            console.warn('[SW] Precache skipped:', url, err);
          }
        })
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  // vendor/ 大型離線字庫與 WASM 採用 Cache-First；程式碼與 HTML 採用 Network-First（離線時自動退回快取）
  const isVendor = reqUrl.pathname.includes('/vendor/');

  if (isVendor) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return networkResponse;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline resource unavailable', { status: 503 });
        })
      )
  );
});
