/* eslint-disable */
// repositories/indexeddb/seed.js — classic script (بدون ES Module)؛ namespace: HM.Repos.Seed
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../../infrastructure/ids.js');
  }
  const { newId } = HM.Infra.Ids;

// Seed دسته‌های پیش‌فرض (PRD §12 فاز ۲-۹) — یک‌بار در اولین اجرا

const EXPENSE = [
  { name: 'خوراک', icon: 'utensils' },
  { name: 'حمل‌ونقل', icon: 'bus' },
  { name: 'مسکن', icon: 'home' },
  { name: 'قبض‌ها', icon: 'receipt' },
  { name: 'سلامت', icon: 'heart-pulse' },
  { name: 'پوشاک', icon: 'shirt' },
  { name: 'تفریح', icon: 'star' },
  { name: 'آموزش', icon: 'graduation-cap' },
  { name: 'هدیه', icon: 'gift' },
  { name: 'سایر هزینه', icon: 'tag' }
];

const INCOME = [
  { name: 'حقوق', icon: 'banknote' },
  { name: 'دستمزد', icon: 'wrench' },
  { name: 'درآمد کسب‌وکار', icon: 'briefcase' },
  { name: 'اجاره', icon: 'building-2' },
  { name: 'سود سرمایه‌گذاری', icon: 'trending-up' },
  { name: 'سایر درآمد', icon: 'tag' }
];

function buildDefaultCategories(nowIso) {
  const cats = [];
  for (const c of EXPENSE) {
    cats.push({
      id: newId('cat'), name: c.name, type: 'expense', icon: c.icon,
      isDefault: true, isActive: true, createdAt: nowIso, updatedAt: nowIso
    });
  }
  for (const c of INCOME) {
    cats.push({
      id: newId('cat'), name: c.name, type: 'income', icon: c.icon,
      isDefault: true, isActive: true, createdAt: nowIso, updatedAt: nowIso
    });
  }
  return cats;
}

  HM.Repos = HM.Repos || {};
  HM.Repos.Seed = HM.Repos.Seed || {};
  HM.Repos.Seed = { buildDefaultCategories };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Repos.Seed;
})(typeof window !== 'undefined' ? window : globalThis);
