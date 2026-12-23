import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// The repository stores static files under /asset while HTML pages reference /assets.
const assetsDir = path.join(__dirname, 'asset');
app.use('/assets', express.static(assetsDir));
app.use('/asset', express.static(assetsDir));

// Explicit routes for the public pages, admin panel, and browser config.
app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get(['/about', '/about.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'about.html'));
});

app.get(['/admin', '/admin.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/config.js', (_req, res) => {
  res.type('application/javascript');
  res.sendFile(path.join(__dirname, 'config.js'));
});

app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`ub Studio server running at http://${HOST}:${PORT}`);
});
