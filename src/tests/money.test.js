// تست Money و ارز
const { test, assert, assertEqual, assertThrows } = require('./framework.js');
const { Money, sumMoney, majorToMinor } = require('../domain/money.js');
const { convertMinor, toBaseMinor } = require('../domain/currency.js');

test('Money: جمع هم‌ارز', () => {
  const a = new Money(1000, 'IRT');
  const b = new Money(250, 'IRT');
  assertEqual(a.add(b).amountMinor, 1250);
});

test('Money: legacy IRR is normalized to canonical IRT', () => {
  const legacy = new Money(125000, 'IRR');
  assertEqual(legacy.currency, 'IRT');
  assertEqual(legacy.toJSON().currency, 'IRT');
  assertEqual(majorToMinor(125000, 'IRR'), 125000);
});

test('Money: جمع دو ارز متمایز → خطا', () => {
  const a = new Money(1000, 'IRT');
  const b = new Money(5, 'USD');
  const err = assertThrows(() => a.add(b));
  assert(String(err.code ?? '').includes('CURRENCY') || String(err.message).includes('دو ارز'));
});

test('Money: fromMajor دلار → سنت صحیح', () => {
  const m = Money.fromMajor(12.34, 'USD');
  assertEqual(m.amountMinor, 1234);
  const m2 = Money.fromMajor(0.005, 'USD'); // گرد شدن بانکی پایه
  assertEqual(m2.amountMinor, 1); // 0.5 → 1 (round half up روی مثبت)
});

test('Money: اعداد غیر صحیح رد', () => {
  assertThrows(() => new Money(12.5, 'IRT'));
  assertThrows(() => new Money('x', 'IRT'));
});

test('Money: sumMoney لیست خالی → صفر', () => {
  assertEqual(sumMoney([], 'IRT').amountMinor, 0);
});

test('majorToMinor: تومان بدون تغییر، دلار ×۱۰۰', () => {
  assertEqual(majorToMinor(1500, 'IRT'), 1500);
  assertEqual(majorToMinor(10.5, 'USD'), 1050);
});

test('Currency: تبدیل USD→IRT با نرخ (minor=سنت؛ ۱ دلار = X تومان)', () => {
  assertEqual(convertMinor(100, 'USD', 'IRT', 60000), 60000); // ۱۰۰ سنت = ۱ دلار = ۶۰٬۰۰۰ تومان
  assertEqual(convertMinor(250, 'USD', 'IRT', 1000000), 2500000); // ۲.۵ دلار = ۲.۵م تومان
});

test('Currency: legacy IRR conversion alias normalizes to IRT', () => {
  assertEqual(convertMinor(100, 'USD', 'IRR', 60000), 60000);
  assertEqual(convertMinor(60000, 'IRR', 'USD', 60000), 100);
});

test('Currency: نرخ صفر/نامعتبر → null (ارزش‌گذاری‌نشده)', () => {
  assertEqual(convertMinor(100, 'USD', 'IRT', 0), null);
  assertEqual(convertMinor(100, 'USD', 'IRT', null), null);
  assertEqual(convertMinor(100, 'USD', 'IRT', 'abc'), null);
});

test('Currency: IRT→USD گرد شدن', () => {
  assertEqual(convertMinor(300000, 'IRT', 'USD', 60000), 500); // ۳۰۰ه‌ت = ۵ دلار = ۵۰۰ سنت
  assertEqual(convertMinor(299999, 'IRT', 'USD', 60000), 500);
  assertEqual(convertMinor(299000, 'IRT', 'USD', 60000), 498); // ۴.۹۸ دلار
});

test('Currency: ارز ثالث → null', () => {
  assertEqual(convertMinor(100, 'EUR', 'IRT', 60000), null);
});

test('Currency: هم‌ارز بدون نرخ', () => {
  assertEqual(toBaseMinor(5000, 'IRT', 'IRT', null), 5000);
});

test('Currency: نرخ بزرگ (تورمی) بدون خطای شناور', () => {
  assertEqual(convertMinor(250, 'USD', 'IRT', 1000000), 2500000);
});
