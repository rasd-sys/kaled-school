/* ═══════════════════════════════════════════════════════════
   RASD Shell Service Worker v2.0 — مدرسة خالد بن الوليد
   يدمج أفضل ما في الملف الأصلي (offline.html + مهلة الشبكة)
   مع إصلاحات المراجعة — يعمل حصرياً على أصول الـ Shell نفسه
   ═══════════════════════════════════════════════════════════ */
const CACHE_NAME = 'khaled-school-shell-v2.0'; /* ← مختلف عن القديم عمداً: يضمن تنظيف الكاش السابق */
const OFFLINE_URL = './offline.html';
const NETWORK_TIMEOUT_MS = 4500;
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './offline.html',
  './icon-192.png',
  './icon-512.png'
];

/* ═══ التثبيت: كل أصل على حدة — فشل أيقونة لا يُسقط التثبيت كله ═══ */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(CORE_ASSETS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

/* ═══ التفعيل: تنظيف النسخ القديمة ثم السيطرة على كل التبويبات فوراً ═══ */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ردّ قابل للتخزين: محلي + ناجح + غير مُعاد توجيهه (cache.put يرفض الـ redirected) */
function isCacheable(res) {
  return res && res.ok && res.type === 'basic' && !res.redirected;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  /* [الإصلاح الأهم] فحص الأصل بدل includes النصي:
     Apps Script + Google Fonts + cdnjs + chrome-extension
     تمر للمتصفح مباشرة — بلا تدخل ولا مهلة تكسرها */
  if (new URL(req.url).origin !== self.location.origin) return;

  /* ═══ الصفحات: الشبكة أولاً بمهلة 4.5s → الكاش → offline.html ═══
     هذا ما يضمن أن زر «إعادة تحميل الموقع» يجلب النسخة الجديدة فوراً */
  if (req.mode === 'navigate') {
    const fetchPromise = fetch(req);

    /* تحديث الكاش في الخلفية بمفتاح موحّد — بلا تضخّم من Query Strings */
    const updatePromise = fetchPromise.then((res) => {
      if (isCacheable(res)) {
        return caches.open(CACHE_NAME).then((c) => c.put('./index.html', res.clone()));
      }
    }).catch(() => {});
    event.waitUntil(updatePromise); /* إبقاء العامل حياً حتى يكتمل التحديث */

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), NETWORK_TIMEOUT_MS)
    );

    event.respondWith(
      Promise.race([fetchPromise, timeoutPromise])
        .catch(() =>
          caches.match('./index.html')
            .then((cached) => cached || caches.match(OFFLINE_URL))
        )
    );
    return;
  }

  /* ═══ الأصول الثابتة (أيقونات/manifest): الكاش أولاً + تحديث خلفي صامت ═══ */
  const networkPromise = fetch(req).then((res) => {
    if (isCacheable(res)) {
      return caches.open(CACHE_NAME).then((c) => c.put(req, res.clone())).then(() => res);
    }
    return res;
  });
  event.waitUntil(networkPromise.then(() => {}, () => {}));

  event.respondWith(
    caches.match(req).then((cached) =>
      cached || networkPromise.catch(() => cached || Response.error())
    )
  );
});
