/* eslint-disable */
// services/asset-service.js — classic script (بدون ES Module)؛ namespace: HM.Services.Asset
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../repositories/index.js');
    require('../infrastructure/errors.js');
    require('../utils/validators.js');
    require('./account-service.js');
    require('../domain/calculations.js');
    require('../app/app-state.js');
  }
  const { repos, newId } = HM.Repos;
  const { ValidationError, DomainConflictError } = HM.Infra.Errors;
  const { validateRequiredName, validateAmount } = HM.Utils.Validators;
  const { applyAccountEffect, reverseAccountEffect } = HM.Services.Account;
  const { allocationSummaryForSource } = HM.Domain.Calcs;
  const { bumpData } = HM.AppState;

// سرویس دارایی‌ها (فاز ۷) — خرید/فروش/واگذاری/از دست رفتن + اصلاح معکوس






const ASSET_TYPES = [
  { value: 'cash', label: 'وجه نقد (فیزیکی)', icon: 'banknote', liquidity: 'high' },
  { value: 'gold', label: 'طلا و جواهر', icon: 'gem', liquidity: 'high' },
  { value: 'currency', label: 'ارز (اسکناس)', icon: 'banknote', liquidity: 'high' },
  { value: 'investment', label: 'سرمایه‌گذاری (صندوق/سهام/کریپتو)', icon: 'trending-up', liquidity: 'high' },
  { value: 'digital', label: 'دارایی دیجیتال', icon: 'laptop', liquidity: 'medium' },
  { value: 'realestate', label: 'ملک و خانه', icon: 'building-2', liquidity: 'low' },
  { value: 'vehicle', label: 'خودرو', icon: 'car', liquidity: 'low' },
  { value: 'receivable', label: 'طلب از دیگران', icon: 'hand-coins', liquidity: 'medium' },
  { value: 'valuable', label: 'کالای ارزشمند', icon: 'gem', liquidity: 'low' },
  { value: 'other', label: 'سایر', icon: 'tag', liquidity: 'low' }
];

const BASE_CURRENCIES = ['IRR', 'USD'];

async function listAssets({ activeOnly = false, type = null } = {}) {
  const all = await repos.assets.list();
  return all
    .filter((a) => (activeOnly ? a.isActive && !a.archivedAt : true) && (type ? a.assetType === type : true))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function createAsset(input) {
  const {
    name, assetType, currency, valuationMode = 'total',
    currentValueMinor = null, quantity = null, unitPriceMinor = null,
    purchasePriceMinor = null, purchaseDate = null, note = null,
    liquidity = null, payAccountId = null, paidMinor = null
  } = input;

  const cleanName = validateRequiredName(name, { label: 'نام دارایی', field: 'name', max: 80 });
  if (!ASSET_TYPES.some((t) => t.value === assetType)) throw new ValidationError('نوع دارایی نامعتبر است.', 'assetType');
  if (!BASE_CURRENCIES.includes(currency)) {
    throw new ValidationError('ارز دارایی در MVP فقط تومان یا دلار است؛ ارز ثالث پشتیبانی نمی‌شود.', 'currency');
  }
  let value = currentValueMinor;
  if (valuationMode === 'quantity_unit') {
    validateAmount(quantity, { label: 'مقدار', allowZero: false, currency: 'IRR' });
    validateAmount(unitPriceMinor / (currency === 'USD' ? 100 : 1), { label: 'قیمت واحد', currency, allowZero: true });
    value = Math.round(quantity * unitPriceMinor);
  } else {
    validateAmount(value / (currency === 'USD' ? 100 : 1), { label: 'ارزش فعلی', currency, allowZero: true });
  }
  if (purchasePriceMinor != null) {
    validateAmount(purchasePriceMinor / (currency === 'USD' ? 100 : 1), { label: 'قیمت خرید', currency, allowZero: true });
  }

  const now = new Date().toISOString();
  const asset = {
    id: newId('as'),
    name: cleanName,
    categoryId: null,
    assetType,
    valuationMode,
    currency,
    currentValueMinor: valuationMode === 'quantity_unit' ? value : value,
    quantity: valuationMode === 'quantity_unit' ? quantity : null,
    unitPriceMinor: valuationMode === 'quantity_unit' ? unitPriceMinor : null,
    purchasePriceMinor: purchasePriceMinor ?? null,
    purchaseDate: purchaseDate ?? null,
    accountId: null,
    liquidity: liquidity || (ASSET_TYPES.find((t) => t.value === assetType)?.liquidity || 'low'),
    isActive: true,
    archivedReason: null,
    note: note ?? null,
    createdAt: now,
    updatedAt: now,
    archivedAt: null
  };
  await repos.assets.create(asset);

  // خرید همراه پرداخت: کاهش حساب + ایجاد دارایی؛ هزینه مصرفی نیست (PRD §9.8)
  if (payAccountId && paidMinor != null && paidMinor > 0) {
    await applyAccountEffect({
      accountId: payAccountId,
      refId: `asset_buy:${asset.id}`,
      refType: 'asset_buy',
      deltaMinor: -paidMinor,
      note: `خرید دارایی «${cleanName}»`
    });
  }
  bumpData('asset:create');
  return asset;
}

/** به‌روزرسانی ارزش (ارزش‌گذاری دستی) */
async function updateAsset(id, patch) {
  return repos.assets.update(id, (rec) => {
    if (patch.name != null) rec.name = validateRequiredName(patch.name, { label: 'نام دارایی', field: 'name', max: 80 });
    if (patch.note !== undefined) rec.note = patch.note;
    if (patch.liquidity != null) rec.liquidity = patch.liquidity;
    if (patch.currentValueMinor !== undefined && patch.currentValueMinor !== null) {
      validateAmount(patch.currentValueMinor / (rec.currency === 'USD' ? 100 : 1), { label: 'ارزش فعلی', currency: rec.currency, allowZero: true });
      rec.currentValueMinor = patch.currentValueMinor;
    }
    if (patch.quantity != null && patch.unitPriceMinor != null) {
      rec.quantity = patch.quantity;
      rec.unitPriceMinor = patch.unitPriceMinor;
      rec.currentValueMinor = Math.round(patch.quantity * patch.unitPriceMinor);
    }
    rec.updatedAt = new Date().toISOString();
    return rec;
  });
}

/** فروش: خروج دارایی + افزایش وجه دریافتی (اختیاری) — درآمد نیست (PRD §9.8) */
async function sellAsset(id, { receivedMinor, toAccountId = null } = {}) {
  const asset = await repos.assets.getById(id);
  const now = new Date().toISOString();
  if (receivedMinor != null && receivedMinor > 0) {
    validateAmount(receivedMinor / (asset.currency === 'USD' ? 100 : 1), { label: 'وجه دریافتی', currency: asset.currency, allowZero: true });
  }
  if (toAccountId && (receivedMinor == null || receivedMinor <= 0)) {
    throw new ValidationError('برای واریز به حساب، مبلغ دریافتی را مشخص کنید.', 'receivedMinor');
  }
  await guardAssetAllocations(id, 'فروش');
  await repos.assets.update(id, (rec) => {
    rec.isActive = false;
    rec.archivedReason = 'sold';
    rec.archivedAt = now;
    rec.updatedAt = now;
    return rec;
  });
  if (toAccountId && receivedMinor > 0) {
    await applyAccountEffect({
      accountId: toAccountId,
      refId: `asset_sell:${id}`,
      refType: 'asset_sell',
      deltaMinor: receivedMinor,
      note: `فروش دارایی «${asset.name}»`
    });
  }
  bumpData('asset:sell');
  return { ok: true };
}

/** واگذاری: خروج بدون جریان وجه (تغییر مالکیت) */
async function transferAsset(id) {
  await guardAssetAllocations(id, 'واگذاری');
  const now = new Date().toISOString();
  await repos.assets.update(id, (rec) => {
    rec.isActive = false;
    rec.archivedReason = 'transferred';
    rec.archivedAt = now;
    rec.updatedAt = now;
    return rec;
  });
  bumpData('asset:transfer');
}

/** از دست رفتن: خروج بدون وجه دریافتی */
async function loseAsset(id) {
  await guardAssetAllocations(id, 'حذف');
  const now = new Date().toISOString();
  await repos.assets.update(id, (rec) => {
    rec.isActive = false;
    rec.archivedReason = 'lost';
    rec.archivedAt = now;
    rec.updatedAt = now;
    return rec;
  });
  bumpData('asset:lose');
}

/** بایگانی ساده (سایر دلایل) */
async function archiveAsset(id, note = null) {
  await guardAssetAllocations(id, 'بایگانی');
  const now = new Date().toISOString();
  await repos.assets.update(id, (rec) => {
    rec.isActive = false;
    rec.archivedReason = 'other';
    rec.archivedAt = now;
    rec.updatedAt = now;
    if (note) rec.note = note;
    return rec;
  });
  bumpData('asset:archive');
}

/** بازگردانی دارایی بایگانی‌شده + اصلاح معکوس اثر فروش/خرید (PRD §9.8 مسیر برگشت) */
async function restoreAsset(id) {
  const asset = await repos.assets.getById(id);
  if (asset.isActive) return asset;
  if (asset.archivedReason === 'sold') {
    await reverseAccountEffect(`asset_sell:${id}`, { note: 'بازگردانی دارایی فروخته‌شده' });
  }
  if (asset.archivedReason === 'other' || asset.archivedReason === 'transferred' || asset.archivedReason === 'lost' || asset.archivedReason === 'sold') {
    const now = new Date().toISOString();
    return repos.assets.update(id, (rec) => {
      rec.isActive = true;
      rec.archivedReason = null;
      rec.archivedAt = null;
      rec.updatedAt = now;
      return rec;
    }).then((rec) => { bumpData('asset:restore'); return rec; });
  }
  return asset;
}

/** حذف فیزیکی فقط بدون اثر و تخصیص (برای رکورد اشتباه) */
async function deleteAsset(id) {
  await guardAssetAllocations(id, 'حذف');
  const effects = await repos.accountEffects.list();
  const related = effects.filter((e) => (e.refId === `asset_buy:${id}` || e.refId === `asset_sell:${id}`) && !e.reversedAt);
  if (related.length > 0) {
    throw new DomainConflictError('این دارایی اثر مالی (پرداخت/دریافت) دارد؛ از «بازگردانی» یا فروش معکوس استفاده کنید.');
  }
  await repos.assets.remove(id);
  bumpData('asset:delete');
}

async function guardAssetAllocations(assetId, actionLabel) {
  const allocations = await repos.goalAllocations.findByIndex('by-source', ['asset', assetId]);
  const active = allocations.filter((a) => a.isActive !== false);
  if (active.length > 0) {
    throw new DomainConflictError(`این دارایی به هدف‌ها تخصیص دارد؛ اول تخصیص را آزاد کنید تا ${actionLabel} ممکن شود.`);
  }
}

async function assetAllocationState(asset) {
  const allocations = await repos.goalAllocations.findByIndex('by-source', ['asset', asset.id]);
  return allocationSummaryForSource(allocations, { sourceType: 'asset', sourceId: asset.id, valueMinor: asset.currentValueMinor });
}

/** راهنمای کشف دارایی (PRD §10.6) */
const ASSET_DISCOVERY_GUIDE = [
  { icon: 'banknote', title: 'وجه نقد فیزیکی', text: 'پول نقد در خانه یا گاوصندوق؛ کیف پول و کشوی میز را هم یادتان باشد.' },
  { icon: 'landmark', title: 'موجودی حساب‌های بانکی', text: 'کارت به کارت همه حساب‌ها را ببینید و موجودی هر حساب را در بخش «حساب‌ها» ثبت کنید (فقط موجودی، بدون شماره کارت).' },
  { icon: 'gem', title: 'طلا و جواهرات', text: 'سکه، شمش، طلای زیورآلات؛ با وزن و قیمت روز تقریبی ارزش‌گذاری کنید.' },
  { icon: 'banknote', title: 'ارز نگهداری‌شده', text: 'دلار/یورو/درهم نقد در خانه؛ برای دلار از نرخ تنظیمات استفاده می‌شود.' },
  { icon: 'trending-up', title: 'سرمایه‌گذاری‌ها', text: 'صندوق‌های سرمایه‌گذاری، سهام، اوراق، کریپتو، صندوق بازنشستگی.' },
  { icon: 'car', title: 'خودرو', text: 'با قیمت تقریبی بازار؛ نقدشوندگی پایین است و به‌طور خودکار منبع ضربه‌گیر نیست.' },
  { icon: 'building-2', title: 'ملک و زمین', text: 'خانه، آپارتمان، زمین؛ با قیمت تقریبی. ملک هم نقدشونده نیست.' },
  { icon: 'hand-coins', title: 'طلب‌ها', text: 'پولی که به دیگران قرض داده‌اید و انتظار برگشتش را دارید.' },
  { icon: 'laptop', title: 'کالای ارزشمند دیجیتال/فیزیکی', text: 'لپ‌تاپ، موبایل، تجهیزات، کلکسیون — فقط موارد با ارزش قابل توجه.' },
  { icon: 'piggy-bank', title: 'سپرده بلندمدت/قرض‌الحسنه', text: 'سپرده‌هایی که به‌راحتی قابل برداشت نیستند را با نقدشوندگی متوسط ثبت کنید.' }
];

  HM.Services = HM.Services || {};
  HM.Services.Asset = HM.Services.Asset || {};
  HM.Services.Asset = { ASSET_TYPES, listAssets, createAsset, updateAsset, sellAsset, transferAsset, loseAsset, archiveAsset, restoreAsset, deleteAsset, assetAllocationState, ASSET_DISCOVERY_GUIDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Services.Asset;
})(typeof window !== 'undefined' ? window : globalThis);
