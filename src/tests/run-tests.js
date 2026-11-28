// اجرای تست‌های دامنه — Node (CJS): `npm test`
const { runAll } = require('./framework.js');
require('./money.test.js');
require('./api-client.test.js');
require('./auth-page.test.js');
require('./sync-outbox.test.js');
require('./currency-migration.test.js');
require('./jalali.test.js');
require('./calculations.test.js');
require('./pyramid.test.js');
require('./domain.test.js');

console.log('تست‌های دامنه «همراه مالی»\n———————————————');
runAll().then(({ pass, fail }) => {
  if (fail > 0) {
    console.error('\n✖ تست‌های دامنه پاس نشدند — طبق قاعده فاز ۱۲.۱-۶، امکان تحویل به فاز بعد وجود ندارد.');
    process.exit(1);
  } else {
    console.log('\n✔ همه تست‌های دامنه پاس شدند.');
  }
});
