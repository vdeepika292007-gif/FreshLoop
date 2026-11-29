import { Router, Request, Response } from 'express';
import { isDatabaseConnected } from '../config/database.js';

export const healthRouter = Router();

healthRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    service: 'freshloop-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
    foodSafetyNotice: 'Advisory system only. Never replaces qualified human food-safety review.'
  });
});

healthRouter.get('/health/ready', (req: Request, res: Response) => {
  const dbOk = isDatabaseConnected();
  if (!dbOk) {
    res.status(503).json({
      status: 'unready',
      database: 'disconnected',
      message: 'Database connection not ready'
    });
    return;
  }

  res.json({
    status: 'ready',
    service: 'freshloop-api',
    database: 'connected'
  });
});
