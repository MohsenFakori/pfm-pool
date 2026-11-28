const { test, assertEqual } = require('./framework.js');

require('../domain/jalali.js');
require('../utils/formatters.js');
require('../components/icons.js');
require('../components/ui.js');
require('../components/shell.js');
require('../app/router.js');
require('../services/auth-service.js');

const AuthPage = require('../pages/auth.js');

test('Auth UI: login and registration page module loads without a framework', () => {
  assertEqual(typeof AuthPage.mount, 'function');
});
