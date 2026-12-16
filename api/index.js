let app;
module.exports = function handler(req, res) {
  if (!app) {
    const missing = [];
    if (!process.env.MONGO_URI) missing.push('MONGO_URI');
    if (!(process.env.JWT_SECRET?.length >= 32)) missing.push('JWT_SECRET');
    if (missing.length) {
      console.error('Invalid server configuration', missing);
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ status: 'unavailable', configuration: missing }));
    }
    app = require('../backend/server').app;
  }
  return app(req, res);
}
