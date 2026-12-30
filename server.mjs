import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.join(__dirname, 'dist');
const indexPath = path.join(distPath, 'index.html');

const app = express();
const port = Number(process.env.PORT) || 8080;

app.get('/healthz', (_req, res) => {
  res.status(200).send('ok');
});

app.use(express.static(distPath));

app.get('*', (_req, res) => {
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(503).send('Application build not found. Run npm run build first.');
  }
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Spark 3 ERP server listening on http://0.0.0.0:${port}`);
});
