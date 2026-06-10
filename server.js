import dotenv from 'dotenv';
import express from 'express';

dotenv.config({ path: '.env.local' });
dotenv.config();
import path from 'path';
import { fileURLToPath } from 'url';
import saveLead from './api/save-lead.js';
import getLeads from './api/get-leads.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json({ limit: '2mb' }));

app.post('/api/save-lead', (req, res) => saveLead(req, res));
app.post('/api/get-leads', (req, res) => getLeads(req, res));

app.use(express.static(path.join(__dirname, 'dist')));

app.get(/^(?!\/api\/).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`server listening on http://localhost:${PORT}`);
});
