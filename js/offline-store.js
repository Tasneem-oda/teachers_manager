/**
 * offline-store.js — v124 (Offline المرحلة 1): تخزين دايم على الجهاز (IndexedDB) مشترك بين الصفحة والـ Service Worker
 *
 *  data   : آخر رد لكل طلب قراءة يومي (الرئيسية، الطلاب، الجدول…) ← الصفحة بتتفتح منه فورًا وتتحدّث في الخلفية
 *  outbox : نسخة من طابور «هيتبعت لما النت يرجع» (المصدر الأساسي لسه localStorage في js/api.js) عشان sw.js يبعته في الخلفية
 *  meta   : آخر توكن صالح + رابط n8n (sw.js محتاجهم يبعت الطابور والبرنامج مقفول) + الحاجات اللي sw.js بعتها
 *
 * نفس اسم قاعدة البيانات والجداول مكتوب في sw.js (TM_DB) — لو اتغيّر هنا لازم يتغيّر هناك.
 * أي فشل في التخزين (متصفح قديم/وضع خاص/المساحة مليانة) بيرجّع undefined بهدوء: البرنامج بيكمّل بالطريقة القديمة.
 */
const DB_NAME = 'tm-offline';
const DB_VER = 1;
const MAX_AGE = 7 * 24 * 3600 * 1000;   // البيانات الأقدم من أسبوع بتتمسح
const MAX_BYTES = 2 * 1024 * 1024;      // رد أكبر من 2 ميجا مابيتخزنش

let dbp = null;
function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
        try {
            if (typeof indexedDB === 'undefined') return resolve(null);
            const req = indexedDB.open(DB_NAME, DB_VER);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains('data')) d.createObjectStore('data');
                if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox');
                if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
            };
            req.onsuccess = () => { const d = req.result; d.onversionchange = () => { try { d.close(); } catch (e) { /* تجاهل */ } dbp = null; }; resolve(d); };
            req.onerror = () => resolve(null);
            req.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
    });
    return dbp;
}

function tx(store, mode, fn) {
    return db().then((d) => new Promise((resolve) => {
        if (!d) return resolve(undefined);
        try {
            const t = d.transaction(store, mode);
            const s = t.objectStore(store);
            let out;
            const r = fn(s);
            if (r) r.onsuccess = () => { out = r.result; };
            t.oncomplete = () => resolve(out);
            t.onerror = () => resolve(undefined);
            t.onabort = () => resolve(undefined);
        } catch (e) { resolve(undefined); }
    }));
}
// مهلة: التخزين عمره ما يأخّر الصفحة أكتر من كده
const withTimeout = (p, ms = 400) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), ms))]);

/** تاريخ الجهاز النهارده (YYYY-MM-DD) — بيانات «النهارده» مابتتعرضش من يوم تاني والنت شغال */
export function localDay(t = Date.now()) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const OfflineStore = {
    /** @returns {Promise<{at:number, day:string, ver:string|null, data:any}|undefined>} */
    async get(uid, key) {
        if (!uid) return undefined;
        const e = await withTimeout(tx('data', 'readonly', (s) => s.get(uid + '|' + key)));
        if (!e || Date.now() - e.at > MAX_AGE) return undefined;
        return e;
    },
    async put(uid, key, data, ver) {
        if (!uid) return;
        try { if (JSON.stringify(data).length > MAX_BYTES) return; } catch (e) { return; }
        await tx('data', 'readwrite', (s) => s.put({ at: Date.now(), day: localDay(), ver: ver || null, data }, uid + '|' + key));
    },
    /** بيمسح بيانات القراءة كلها (تسجيل الخروج) */
    async clear() {
        await tx('data', 'readwrite', (s) => s.clear());
        await tx('meta', 'readwrite', (s) => s.delete('auth'));
    },
    /** تنضيف دوري: الأقدم من أسبوع */
    async prune() {
        const d = await db();
        if (!d) return;
        try {
            const t = d.transaction('data', 'readwrite');
            const c = t.objectStore('data').openCursor();
            c.onsuccess = () => { const cur = c.result; if (!cur) return; if (!cur.value || Date.now() - cur.value.at > MAX_AGE) cur.delete(); cur.continue(); };
        } catch (e) { /* تجاهل */ }
    },

    // ------------------------------------------------------------- الطابور (نسخة لـ sw.js)
    setOutbox(list) { return tx('outbox', 'readwrite', (s) => s.put(Array.isArray(list) ? list : [], 'list')); },
    /** الحاجات اللي sw.js بعتها في الخلفية (الصفحة بتشيلها من طابورها) */
    async takeSentBySW() {
        const ids = (await withTimeout(tx('meta', 'readonly', (s) => s.get('sw_sent')), 800)) || [];
        if (ids.length) await tx('meta', 'readwrite', (s) => s.put([], 'sw_sent'));
        return ids;
    },
    /** آخر توكن صالح + رابط n8n — sw.js بيستخدمه بس لو التوكن لسه صالح (عمره مابيجدده) */
    setAuth(a) { return tx('meta', 'readwrite', (s) => s.put(a, 'auth')); }
};

/** نطلب من المتصفح مايمسحش بيانات البرنامج لما المساحة تقل أو مع «تنضيف» موفّر البطارية/التخزين */
export function requestPersistentStorage() {
    try {
        if (localStorage.getItem('tm_persist_asked_v1')) return;
        localStorage.setItem('tm_persist_asked_v1', '1');
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { /* تجاهل */ });
    } catch (e) { /* تجاهل */ }
}
