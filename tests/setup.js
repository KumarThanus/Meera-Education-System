process.env.NODE_ENV = 'test';
require('dotenv').config(); // DB_HOST / DB_USER / DB_PASSWORD come from .env
// Tests use their own database (name must end in _test - it is wiped on every run)
process.env.DB_NAME = process.env.TEST_DB_NAME || 'oem_test';
process.env.JWT_SECRET = 'test-secret';
