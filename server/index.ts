import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.ts';
import { getDb } from './db/database.ts';
import { seedDatabaseIfEmpty } from './db/seed.ts';
import { attachSession } from './middleware/auth.ts';
import { authRouter } from './routes/authRoutes.ts';
import { issueRouter } from './routes/issueRoutes.ts';
import { geoRouter } from './routes/geoRoutes.ts';
import { notificationRouter } from './routes/notificationRoutes.ts';
import { adminRouter } from './routes/adminRoutes.ts';

// Initialize DB & seed realistic civic demonstration data if empty
getDb();
seedDatabaseIfEmpty();

const app = express();

app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: config.appUrl,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));
app.use(attachSession);

// Serve uploaded issue & repair verification images
app.use('/uploads', express.static(config.uploadsDir));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'FIXTRACE API', timestamp: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRouter);
app.use('/api/issues', issueRouter);
app.use('/api/geo', geoRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/admin', adminRouter);

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    res.status(400).json({ error: err.message || 'Unexpected server error' });
  }
);

app.listen(config.port, () => {
  console.log(`FIXTRACE API server listening on http://localhost:${config.port}`);
});
