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
  accounts: new IndexedDbRepository(database, 'accounts'),
  categories: new IndexedDbRepository(database, 'categories'),
  transactions: new IndexedDbRepository(database, 'transactions'),
  exchangeRates: new IndexedDbRepository(database, 'exchangeRates'),
  assets: new IndexedDbRepository(database, 'assets'),
  liabilities: new IndexedDbRepository(database, 'liabilities'),
  goals: new IndexedDbRepository(database, 'goals'),
  goalAllocations: new IndexedDbRepository(database, 'goalAllocations'),
  budgets: new IndexedDbRepository(database, 'budgets'),
  coachRecommendations: new IndexedDbRepository(database, 'coachRecommendations'),
  pyramidAssessments: new IndexedDbRepository(database, 'pyramidAssessments'),
  monthlySnapshots: new IndexedDbRepository(database, 'monthlySnapshots'),
  accountEffects: new IndexedDbRepository(database, 'accountEffects'),
  metadata: new MetadataRepository(database)
};
for (const [k, r] of Object.entries(repos)) { r._name = k; }

const db = database;
repos.db = db;

  // merge نه replace — Seed/Base/Contract قبلاً روی HM.Repos نشسته‌اند
  HM.Repos = Object.assign(HM.Repos || {}, { repos, db, newId });
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Repos;
})(typeof window !== 'undefined' ? window : globalThis);
