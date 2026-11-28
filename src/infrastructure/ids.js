/* eslint-disable */
// infrastructure/ids.js — classic script (بدون ES Module)؛ namespace: HM.Infra.Ids
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است

// شناسه یکتا و مرتب‌زمانی (ULID-like) — بدون وابستگی، سازگار با مرورگر و Node
const ALPHABET = '0123456789abcdefghjkmnpqrstuvwxyz';

function randomChars(count) {
  const bytes = new Uint8Array(count);
  (globalThis.crypto || { getRandomValues: (b) => { for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); } }).getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % 32];
  return out;
}

/** شناسه یکتا با پیشوند موجودیت: `tx_0j2k4...` */
function newId(prefix) {
  const time = Date.now().toString(36).padStart(8, '0');
  return `${prefix}_${time}${randomChars(10)}`;
}

const ID_PREFIXES = {
  profile: 'p', account: 'acc', category: 'cat', transaction: 'tx', exchangeRate: 'fx',
  asset: 'as', liability: 'li', goal: 'gl', allocation: 'ga', budget: 'bd',
  recommendation: 'cr', assessment: 'pa', snapshot: 'ms', effect: 'ae', metadata: 'md'
};

  HM.Infra = HM.Infra || {};
  HM.Infra.Ids = HM.Infra.Ids || {};
  HM.Infra.Ids = { newId, ID_PREFIXES };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Infra.Ids;
})(typeof window !== 'undefined' ? window : globalThis);
