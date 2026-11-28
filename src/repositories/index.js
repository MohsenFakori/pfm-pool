/* eslint-disable */
// repositories/index.js — classic script (بدون ES Module)؛ namespace: HM.Repos
(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  // در Node (برای تست‌ها) وابستگی‌ها خودکار require می‌شوند؛ در مرورگر ترتیب <script> تضمین است
  if (typeof require === 'function' && typeof window === 'undefined') {
    require('../infrastructure/database.js');
    require('../infrastructure/ids.js');
    require('./indexeddb/repositories.js');
    require('./indexeddb/seed.js');
  }
  const { database } = HM.Infra.Database;
  const { newId } = HM.Infra.Ids;
  const { IndexedDbRepository, MetadataRepository } = HM.Repos.Base;
  const { buildDefaultCategories } = HM.Repos.Seed;

// Composition Root ریپازیتوری‌ها — همه سرویس‌ها از این‌جا ریپازیتوری می‌گیرند




const repos = {
  profiles: new IndexedDbRepository(database, 'profiles'),
  accounts: new IndexedDbRepository(database, 'accounts', 'account'),
  categories: new IndexedDbRepository(database, 'categories', 'category'),
  transactions: new IndexedDbRepository(database, 'transactions', 'transaction'),
  exchangeRates: new IndexedDbRepository(database, 'exchangeRates', 'exchange_rate'),
  assets: new IndexedDbRepository(database, 'assets', 'asset'),
  liabilities: new IndexedDbRepository(database, 'liabilities', 'liability'),
  goals: new IndexedDbRepository(database, 'goals', 'goal'),
  goalAllocations: new IndexedDbRepository(database, 'goalAllocations', 'goal_allocation'),
  budgets: new IndexedDbRepository(database, 'budgets', 'budget'),
  coachRecommendations: new IndexedDbRepository(database, 'coachRecommendations'),
  pyramidAssessments: new IndexedDbRepository(database, 'pyramidAssessments'),
  monthlySnapshots: new IndexedDbRepository(database, 'monthlySnapshots'),
  accountEffects: new IndexedDbRepository(database, 'accountEffects', 'account_effect'),
  metadata: new MetadataRepository(database)
};
for (const [k, r] of Object.entries(repos)) { r._name = k; }

const db = database;
repos.db = db;

  // merge نه replace — Seed/Base/Contract قبلاً روی HM.Repos نشسته‌اند
  HM.Repos = Object.assign(HM.Repos || {}, { repos, db, newId });
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Repos;
})(typeof window !== 'undefined' ? window : globalThis);
