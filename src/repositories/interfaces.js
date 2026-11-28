// قرارداد Repositoryها (PRD §7.2-3، §7.4) — UI هیچ‌وقت مستقیماً IndexedDB را صدا نمی‌زند.
// هر ریپازیتوری این قرارداد را پیاده می‌کند؛ آداپتور فعلی IndexedDB است و در آینده
// می‌تواند با API آینده (فاز ۱۳) جایگزین شود.

const RepositoryContract = {
  /** create(record): رکورد با id جدید ذخیره و برگردانده می‌شود */
  create: 'function',
  /** getById(id): رکورد یا NotFoundError */
  getById: 'function',
  /** list(): همه رکوردها */
  list: 'function',
  /** update(id, mutator): خواندن→تغییر→نوشتن اتمیک؛ mutator(record) clone را تغییر می‌دهد */
  update: 'function',
  /** put(record): نوشتن کامل (برای Restore) */
  put: 'function',
  /** archive/delete(id): آرشیو نرم یا حذف فیزیکی طبق قاعده موجودیت */
  remove: 'function',
  /** findByIndex(indexName, key) */
  findByIndex: 'function'
};

/* قراردادهای اختصاصی (Queryهای موردنیاز سرویس‌ها):
   - Transactions: byDateRange(from, to), byMonth(monthKey), byTypeMonth(type, monthKey)
   - Accounts: active()
   - Assets: active(), byType(type)
   - Liabilities: byStatus(status)
   - Goals: active(), byStatus(status)
   - GoalAllocations: byGoal(goalId), bySource(sourceType, sourceId), active()
   - Budgets: byPeriod(periodKey)
   - CoachRecommendations: byStatus(status), byRuleStatus(ruleId, status)
   - PyramidAssessments: history(limit)
   - MonthlySnapshots: byMonth(monthKey), all()
   - AccountEffects: byRef(refId), byAccount(accountId)
   - AppMetadata: get(key), set(key, value) — key-value store
*/

(function (global) {
  'use strict';
  const HM = global.HM = global.HM || {};
  HM.Repos = HM.Repos || {};
  HM.Repos.Contract = { RepositoryContract };
  if (typeof module !== 'undefined' && module.exports) module.exports = HM.Repos.Contract;
})(typeof window !== 'undefined' ? window : globalThis);
