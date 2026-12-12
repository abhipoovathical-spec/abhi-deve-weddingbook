const path = require('node:path');

let cachedApp = null;

module.exports = async function handler(req, res) {
  try {
    if (!cachedApp) {
      const mod = require(path.join(process.cwd(), 'dist-server', 'app.js'));
      cachedApp = mod.app || mod.default;
    }
    return cachedApp(req, res);
  } catch (err) {
    console.error('Vercel API handler error:', err);
    res.status(500).json({
      error: err && err.message ? err.message : 'Server initialization failed',
      code: err && err.code ? err.code : undefined,
    });
  }
};
