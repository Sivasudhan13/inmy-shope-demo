import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';

import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { logger } from './utils/logger.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import businessRoutes from './routes/business.routes.js';
import productRoutes from './routes/product.routes.js';
import customerRoutes from './routes/customer.routes.js';
import orderRoutes from './routes/order.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import metaCatalogRoutes from './routes/metaCatalog.routes.js';
import whatsappWebhookRoutes from './webhooks/whatsapp.webhook.js';
import razorpayWebhookRoutes from './webhooks/razorpay.webhook.js';

const app = express();
const httpServer = http.createServer(app);

// Socket.IO setup (used for real-time conversations & order updates in later phases)
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: env.corsOrigins,
    credentials: true,
  },
});

io.on('connection', (socket) => {
  logger.debug('Socket connected', { socketId: socket.id });
  socket.on('disconnect', () => {
    logger.debug('Socket disconnected', { socketId: socket.id });
  });
});

// Security & Core Middleware
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      const isVercelPreview =
        origin && /^https:\/\/inmy-shope-demo[a-z0-9-]*\.vercel\.app$/i.test(origin);
      if (!origin || env.corsOrigins.includes(origin) || isVercelPreview) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  })
);

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// API Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/products', productRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/meta-catalog', metaCatalogRoutes);
app.use('/api/webhooks/whatsapp', whatsappWebhookRoutes);
app.use('/api/webhooks/razorpay', razorpayWebhookRoutes);

// 404 & Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
  } catch (err) {
    if (env.NODE_ENV === 'production') {
      logger.error('Exiting due to MongoDB connection failure in production');
      process.exit(1);
    }
    logger.warn(
      'Backend starting without active MongoDB connection. Configure MONGODB_URI in backend/.env to enable database operations.'
    );
  }

  httpServer.listen(env.PORT, () => {
    logger.info(`${env.APP_NAME} backend running on http://localhost:${env.PORT}`);
  });
};

startServer();

export default app;
