import { Router } from 'express';
import { getDBStatus } from '../config/db.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    service: env.APP_NAME,
    environment: env.NODE_ENV,
    database: getDBStatus(),
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export default router;
