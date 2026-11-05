import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './server/db.ts';
import { connectMongoDB } from './server/mongodb.ts';
import { authRouter } from './server/routes/auth.ts';
import { departmentsRouter } from './server/routes/departments.ts';
import { patientsRouter } from './server/routes/patients.ts';
import { queueRouter } from './server/routes/queue.ts';
import { consultationsRouter } from './server/routes/consultations.ts';
import { resourcesRouter } from './server/routes/resources.ts';
import { triageRouter } from './server/routes/triage.ts';
import { auditRouter } from './server/routes/audit.ts';
import { statsRouter } from './server/routes/stats.ts';
import { dbStatusRouter } from './server/routes/db-status.ts';
import { staffRouter } from './server/routes/staff.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Initialize SQLite database and seed initial hospital data
initDatabase();

// Connect to external MongoDB cluster if MONGODB_URI environment variable is provided
connectMongoDB();

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/queue', queueRouter);
app.use('/api/consultations', consultationsRouter);
app.use('/api/resources', resourcesRouter);
app.use('/api/triage', triageRouter);
app.use('/api/audit', auditRouter);
app.use('/api/stats', statsRouter);
app.use('/api/db', dbStatusRouter);
app.use('/api/staff', staffRouter);

// Auto-retry MongoDB connection periodically if initially disconnected and not permanently auth-rejected
import { isMongoConnected } from './server/mongodb.ts';

setInterval(() => {
  if (!isMongoConnected()) {
    // Only retry quietly
    connectMongoDB();
  }
}, 60000);

// Frontend integration: Vite middleware in development, static in production
async function setupFrontend() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }
}

setupFrontend().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MEDFLOW Clinical Server running on http://0.0.0.0:${PORT}`);
  });
}).catch((err) => {
  console.error('Failed to start MEDFLOW application server:', err);
});
