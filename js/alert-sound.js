/**
 * alert-sound.js — v119: جرس التذكير جوه البرنامج (لما يكون مفتوح)
 *
 * المشكلة: المتصفحات (Chrome على أندرويد/شاومي، Safari على آيفون) بتمنع أي صوت من الصفحة
 * لحد ما المستخدم يلمس الشاشة. الجرس القديم كان بيعمل AudioContext جديد وقت التذكير نفسه
 * (من غير لمسة) فكان بيتولد «واقف» ومابيطلعش صوت، والاهتزاز كمان بيتمنع بنفس السبب.
 * الحل:
 *  - AudioContext واحد بيتعمل ويتفتح مع أول لمسة/زرار في الصفحة (armAlertSound)، ويفضل جاهز.
 *  - لما الصفحة ترجع من الخلفية بنرجّعه شغال (أندرويد بيوقفه).
 *  - playReminderSound بترجع true لو الصوت اشتغل فعلًا، عشان اللي بينادي يقدر يطلّع
 *    إشعار الموبايل (بصوت الموبايل نفسه) لو الصفحة لسه ماتلمستش.
 */

let ctx = null;
let armed = false;
const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'];

const AudioCtor = () => window.AudioContext || window.webkitAudioContext || null;
const hasActivation = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;

function getCtx() {
    if (ctx && ctx.state !== 'closed') return ctx;
    const C = AudioCtor();
    if (!C) return null;
    try { ctx = new C(); } catch (e) { ctx = null; }
    return ctx;
}

/** بيتنادى جوه لمسة المستخدم: يفتح الصوت ويشغّل لحظة صامتة (آيفون محتاجها عشان يفتح الصوت) */
function unlock() {
    const c = getCtx();
    if (!c) return;
    try {
        if (c.state !== 'running') Promise.resolve(c.resume()).catch(() => { /* تجاهل */ });
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource();
        s.buffer = b; s.connect(c.destination); s.start(0);
    } catch (e) { /* تجاهل */ }
    if (c.state === 'running') UNLOCK_EVENTS.forEach((ev) => document.removeEventListener(ev, unlock, true));
}

/** يتنادى مرة واحدة بدري في كل صفحة */
export function armAlertSound() {
    if (armed || !AudioCtor()) return;
    armed = true;
    UNLOCK_EVENTS.forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));
    // أندرويد بيوقف الصوت في الخلفية، وآيفون بيحطه «interrupted» بعد مكالمة أو قفل الشاشة
    const wake = () => {
        if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && hasActivation()) {
            try { Promise.resolve(ctx.resume()).catch(() => { /* تجاهل */ }); } catch (e) { /* تجاهل */ }
        }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);   // رجوع للصفحة من الكاش (زرار الرجوع)
}

function vibrate(pattern) {
    try { if (navigator.vibrate && hasActivation()) navigator.vibrate(pattern); } catch (e) { /* تجاهل */ }
}

function chime(c) {
    const notes = [880, 1175, 1568];
    const start = c.currentTime + 0.05;
    notes.forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t0 = start + i * 0.22;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.connect(g); g.connect(c.destination);
        o.start(t0); o.stop(t0 + 0.42);
    });
}

/** جرس قصير (3 نغمات) + اهتزاز. بترجع true لو الصوت اشتغل فعلًا */
export async function playReminderSound() {
    vibrate([180, 90, 180]);
    const c = getCtx();
    if (!c) return false;
    try {
        if (c.state !== 'running') {
            // من غير لمسة سابقة المتصفح بيرفض: مانستناش للأبد
            await Promise.race([Promise.resolve(c.resume()).catch(() => { /* تجاهل */ }), new Promise((r) => setTimeout(r, 600))]);
        }
        if (c.state !== 'running') return false;
        chime(c);
        return true;
    } catch (e) { return false; }
}
