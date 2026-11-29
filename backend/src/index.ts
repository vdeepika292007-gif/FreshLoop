import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';

async function bootstrap() {
  try {
    console.log(`[FreshLoop API] Starting in ${env.NODE_ENV} mode...`);
    
    // Connect to database
    await connectDatabase();

    const app = createApp();

    const server = app.listen(env.PORT, () => {
      console.log(`[FreshLoop API] Listening on http://localhost:${env.PORT}`);
      console.log(`[FreshLoop API] Health check available at http://localhost:${env.PORT}/api/health`);
    });

    const shutdown = async () => {
      console.log('[FreshLoop API] Shutting down gracefully...');
      server.close(() => {
        console.log('[FreshLoop API] HTTP server closed');
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('[FreshLoop API] Startup fatal error:', error);
    process.exit(1);
  }
}

bootstrap();
