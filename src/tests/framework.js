// چارچوب تست سبک — بدون وابستگی، سازگار Node و مرورگر
const tests = [];
let only = null;

function test(name, fn) { tests.push({ name, fn }); }
function onlyTest(name, fn) { only = { name, fn }; }

function assert(cond, message = 'شرط برقرار نیست') {
  if (!cond) throw new Error(message);
}
function assertEqual(actual, expected, message = '') {
  if (actual !== expected) {
    throw new Error(`${message ? message + ' — ' : ''}انتظار: ${JSON.stringify(expected)}، واقعی: ${JSON.stringify(actual)}`);
  }
}
function assertDeepEqual(actual, expected, message = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message ? message + ' — ' : ''}انتظار: ${e}، واقعی: ${a}`);
}
function assertThrows(fn, messageIncludes = '') {
  let thrown = null;
  try { fn(); } catch (err) { thrown = err; }
  if (!thrown) throw new Error('انتظار خطا بود اما خطایی پرتاب نشد.');
  if (messageIncludes && !String(thrown.message).includes(messageIncludes)) {
    throw new Error(`پیام خطا «${thrown.message}» شامل «${messageIncludes}» نیست.`);
  }
  return thrown;
}

async function runAll() {
  const list = only ? [only] : tests;
  let pass = 0, fail = 0;
  const failures = [];
  for (const t of list) {
    try {
      await t.fn();
      pass += 1;
      console.log(`  ✓ ${t.name}`);
    } catch (err) {
      fail += 1;
      failures.push({ name: t.name, err });
      console.error(`  ✗ ${t.name}\n      ${err.message}`);
    }
  }
  console.log(`\n${pass} پاس، ${fail} خطا از ${list.length} تست`);
  if (fail > 0) process.exitCode = 1;
  return { pass, fail };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { test, onlyTest, assert, assertEqual, assertDeepEqual, assertThrows, runAll };
}
