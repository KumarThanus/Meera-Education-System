require('dotenv').config();
const app = require('./src/app');

const PORT = process.env.PORT || 3000;

app.ready
  .then(() => {
    app.listen(PORT, () => console.log(`Online Education Management running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Could not connect to MySQL:', err.message);
    console.error('Check DB_HOST, DB_USER, DB_PASSWORD and DB_NAME in your .env file and that MySQL is running.');
    process.exit(1);
  });
