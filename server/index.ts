import 'dotenv/config';
import { app } from './app.js';
import { env } from './config/env.js';

app.listen(env.port, () => {
  console.log(`Wedding Book server listening on http://localhost:${env.port}`);
});
