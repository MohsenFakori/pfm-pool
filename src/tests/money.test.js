// تست Money و ارز
const { test, assert, assertEqual, assertThrows } = require('./framework.js');
const { Money, sumMoney, majorToMinor } = require('../domain/money.js');
const { convertMinor, toBaseMinor } = require('../domain/currency.js');

test('Money: جمع هم‌ارز', () => {
  const a = new Money(1000, 'IRR');
  const b = new Money(250, 'IRR');
  assertEqual(a.add(b).amountMinor, 1250);
});

test('Money: جمع دو ارز متمایز → خطا', () => {
  const a = new Money(1000, 'IRR');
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
  assertThrows(() => new Money(12.5, 'IRR'));
  assertThrows(() => new Money('x', 'IRR'));
});

test('Money: sumMoney لیست خالی → صفر', () => {
  assertEqual(sumMoney([], 'IRR').amountMinor, 0);
});

test('majorToMinor: تومان بدون تغییر، دلار ×۱۰۰', () => {
  assertEqual(majorToMinor(1500, 'IRR'), 1500);
  assertEqual(majorToMinor(10.5, 'USD'), 1050);
});

test('Currency: تبدیل USD→IRR با نرخ (minor=سنت؛ ۱ دلار = X تومان)', () => {
  assertEqual(convertMinor(100, 'USD', 'IRR', 60000), 60000); // ۱۰۰ سنت = ۱ دلار = ۶۰٬۰۰۰ تومان
  assertEqual(convertMinor(250, 'USD', 'IRR', 1000000), 2500000); // ۲.۵ دلار = ۲.۵م تومان
});

test('Currency: نرخ صفر/نامعتبر → null (ارزش‌گذاری‌نشده)', () => {
  assertEqual(convertMinor(100, 'USD', 'IRR', 0), null);
  assertEqual(convertMinor(100, 'USD', 'IRR', null), null);
  assertEqual(convertMinor(100, 'USD', 'IRR', 'abc'), null);
});

test('Currency: IRR→USD گرد شدن', () => {
  assertEqual(convertMinor(300000, 'IRR', 'USD', 60000), 500); // ۳۰۰ه‌ت = ۵ دلار = ۵۰۰ سنت
  assertEqual(convertMinor(299999, 'IRR', 'USD', 60000), 500);
  assertEqual(convertMinor(299000, 'IRR', 'USD', 60000), 498); // ۴.۹۸ دلار
});

test('Currency: ارز ثالث → null', () => {
  assertEqual(convertMinor(100, 'EUR', 'IRR', 60000), null);
});

test('Currency: هم‌ارز بدون نرخ', () => {
  assertEqual(toBaseMinor(5000, 'IRR', 'IRR', null), 5000);
});

test('Currency: نرخ بزرگ (تورمی) بدون خطای شناور', () => {
  assertEqual(convertMinor(250, 'USD', 'IRR', 1000000), 2500000);
});
