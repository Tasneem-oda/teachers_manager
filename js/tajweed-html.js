/**
 * tajweed-html.js — v104: أدوات HTML مشتركة لمحتوى كتب التجويد (إنجليزي وفرنساوي)
 *  Arabic examples get the Quran font + RTL so they read correctly inside left-to-right text.
 */
export const A = (s) => `<span class="tj-ar" lang="ar" dir="rtl">${s}</span>`;
const ex = (ar, note) => `<li>${A(ar)}<span class="tj-exn">${note}</span></li>`;
/** Examples list: exs(['عربي', 'note'], …) */
export const exs = (...rows) => `<ul class="tj-ex">${rows.map((r) => ex(r[0], r[1])).join('')}</ul>`;
/** A row of letter tiles + optional memory note */
export const letters = (s, note = '') => `<div class="tj-letters" lang="ar" dir="rtl">${s.split(' ').map((l) => `<span>${l}</span>`).join('')}</div>${note ? `<p class="tj-note">${note}</p>` : ''}`;
export const tip = (s) => `<div class="tj-tip">💡 ${s}</div>`;
/** Stopping signs list: signs([['مـ', 'meaning'], …]) */
export const signs = (rows) => `<ul class="tj-signs">${rows.map(([ar, t]) => `<li>${A(ar)} <span>${t}</span></li>`).join('')}</ul>`;
