const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const paymentRoutes = require('./routes/paymentRoutes');
const { AppError, notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers via Helmet
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict CORS allowlist based on FRONTEND_URL
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server calls (e.g., Razorpay webhooks, health checks) without Origin header
        if (!origin) {
          return callback(null, true);
        }
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (env.allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        return callback(new AppError('Origin not permitted by CORS policy.', 403, 'CORS_FORBIDDEN'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'X-Idempotency-Key',
        'X-Registration-Token',
        'x-razorpay-signature',
      ],
      maxAge: 600,
    })
  );

  // Mount raw body parser strictly on Razorpay webhook endpoint BEFORE express.json()
  app.use(
    '/api/payment/webhook',
    express.raw({
      type: 'application/json',
      limit: '1mb',
    })
  );

  // Strict JSON body parser for all other API routes
  const jsonParser = express.json({ limit: '16kb' });
  app.use((req, res, next) => {
    if (req.path === '/api/payment/webhook' || req.path === '/api/payment/webhook/') {
      return next();
    }
    return jsonParser(req, res, next);
  });

  // Safe operational request logger (never logs secrets, headers, or PII)
  app.use((req, res, next) => {
    const startTime = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startTime;
      console.log(`[HTTP] ${req.method} ${req.path} ${res.statusCode} (${durationMs}ms)`);
    });
    next();
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      currency: env.paymentCurrency,
      registrationFeeInr: env.registrationFeeInr,
      timestamp: new Date().toISOString(),
    });
  });

  // Payment & Lead Registration API routes
  app.use('/api/payment', paymentRoutes);

  // 404 and centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer() {
  try {
    env.validateEnv();
    await connectDatabase();

    const app = createApp();
    const server = app.listen(env.port, () => {
      console.log(`[Server] Backend listening on http://localhost:${env.port} (${env.nodeEnv})`);
      console.log(`[Server] Allowed CORS origins: ${env.allowedOrigins.join(', ')}`);
    });

    const shutdown = async (signal) => {
      console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('[Startup Error]', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
