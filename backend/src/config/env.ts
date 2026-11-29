import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load root .env or backend/.env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/freshloop'),
  JWT_SECRET: z.string().min(16).default('freshloop_super_secret_jwt_key_min_32_chars_long_for_security!'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECRET: z.string().min(16).default('freshloop_cookie_secret_key_random_string_32_chars_min!'),
  AI_SERVICE_URL: z.string().default('http://127.0.0.1:5001'),
  AI_SERVICE_SECRET: z.string().default('freshloop_internal_ai_service_shared_secret_token_12345'),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().default(8000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(900000), // 15 mins
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
