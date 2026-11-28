/* eslint-disable */
// services/category-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Category
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError } = HM.Infra.Errors;
  const { validateRequiredName } = HM.Utils.Validators;

// سرویس دسته‌ها (فاز ۶) — دسته استفاده‌شده فقط آرشیو می‌شود



async function listCategories({ type = null, activeOnly = false } = {}) {
  const all = await repos.categories.list();
  return all
    .filter((c) => (type ? c.type === type : true) && (activeOnly ? c.isActive : true))
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

async function createCategory({ name, type, icon = 'tag' }) {
  const clean = validateRequiredName(name, { label: 'نام دسته', field: 'name', max: 40 });
  if (!['income', 'expense'].includes(type)) throw new ValidationError('نوع دسته باید درآمد یا هزینه باشد.', 'type');
  const existing = await repos.categories.list();
  if (existing.some((c) => c.isActive && c.type === type && c.name.trim() === clean)) {
    throw new ValidationError('دسته‌ای با همین نام و نوع وجود دارد.', 'name');
  }
  const now = new Date().toISOString();
  const cat = { id: newId('cat'), name: clean, type, icon, isDefault: false, isActive: true, createdAt: now, updatedAt: now };
  await repos.categories.create(cat);
  return cat;
}

async function updateCategory(id, patch) {
  return repos.categories.update(id, (rec) => {
    if (patch.name != null) rec.name = validateRequiredName(patch.name, { label: 'نام دسته', field: 'name', max: 40 });
    if (patch.icon != null) rec.icon = patch.icon;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/** آرشیو (نه حذف فیزیکی) — دسته استفاده‌شده در سوابق باقی می‌ماند */
async function archiveCategory(id) {
  return repos.categories.update(id, (rec) => {
    rec.isActive = false;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

async function restoreCategory(id) {
  return repos.categories.update(id, (rec) => {
    rec.isActive = true;
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/** آیا دسته استفاده شده؟ (تراکنش یا هدف/دارایی) */
async function categoryInUse(id) {
  const txs = await repos.transactions.findByIndex('categoryId', id);
  return txs.length > 0;
}

  HM.Services = HM.Services || {};
  HM.Services.Category = HM.Services.Category || {};
  HM.Services.Category = { listCategories, createCategory, updateCategory, archiveCategory, restoreCategory, categoryInUse };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Category;
})(typeof window !== 'undefined' ? window : globalThis);
