import express, { Express } from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { organizationRouter } from './modules/organizations/organization.routes.js';
import { ingredientRouter } from './modules/ingredients/ingredient.routes.js';
import { batchRouter } from './modules/batches/batch.routes.js';
import { stockMovementRouter } from './modules/stock-movements/movement.routes.js';
import { wasteRouter } from './modules/waste-events/waste.routes.js';
import { alertsRouter } from './modules/alerts/alerts.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { insightsRouter } from './modules/insights/insights.routes.js';
import { branchRouter } from './modules/branches/branch.routes.js';
import { supplierRouter } from './modules/suppliers/supplier.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { recipeRouter } from './modules/recipes/recipe.routes.js';

export function createApp(): Express {
  const app = express();

  // Disable ETag caching on dynamic API JSON so inventory/dashboard never serves stale 304 responses
  app.set('etag', false);

  // Security headers
  app.use(helmet());

  // CORS configuration supporting env.FRONTEND_URL and local dev origins (5173, 5174, etc.)
  const allowedOrigins = [env.FRONTEND_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'];
  const localOriginRegex = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

  app.use(
    cors({
      origin: (requestOrigin, callback) => {
        if (!requestOrigin || allowedOrigins.includes(requestOrigin) || localOriginRegex.test(requestOrigin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Organization-Id'],
    })
  );

  // Parsers & logging
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(requestId);

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(':method :url :status :res[content-length] - :response-time ms [req-id: :req[x-request-id]]'));
  }

  // Health and metrics routes
  app.use('/api', healthRouter);

  // Prevent browser caching of dynamic authenticated API responses
  app.use('/api/v1', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // API v1 routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/organizations', organizationRouter);
  app.use('/api/v1/ingredients', ingredientRouter);
  app.use('/api/v1/batches', batchRouter);
  app.use('/api/v1/stock-movements', stockMovementRouter);
  app.use('/api/v1/waste-events', wasteRouter);
  app.use('/api/v1/alerts', alertsRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/insights', insightsRouter);
  app.use('/api/v1/branches', branchRouter);
  app.use('/api/v1/suppliers', supplierRouter);
  app.use('/api/v1/audit', auditRouter);
  app.use('/api/v1/recipes', recipeRouter);

  // Serve built frontend bundle on localhost:4000 for unified single-server usage
  if (env.NODE_ENV !== 'test') {
    const frontendDist = path.resolve(process.cwd(), '../frontend/dist');
    const fallbackDist = path.resolve(process.cwd(), 'frontend/dist');
    const distDir = fs.existsSync(path.join(frontendDist, 'index.html'))
      ? frontendDist
      : fs.existsSync(path.join(fallbackDist, 'index.html'))
      ? fallbackDist
      : null;

    if (distDir) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Central error handler
  app.use(errorHandler);

  return app;
}
