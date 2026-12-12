import 'dotenv/config';
import { app } from './app.js';
import { env } from './config/env.js';
import { ensureDatabaseReady } from './db/database.js';

ensureDatabaseReady()
  .then(() => {
    app.listen(env.port, () => {
      console.log(`Wedding Book server listening on http://localhost:${env.port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
