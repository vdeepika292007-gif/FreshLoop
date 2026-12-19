import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load backend/.env or root .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const DEV_DEFAULT_SECRETS = {
  JWT_SECRET: 'freshloop_super_secret_jwt_key_min_32_chars_long_for_security!',
  COOKIE_SECRET: 'freshloop_cookie_secret_key_random_string_32_chars_min!',
  AI_SERVICE_SECRET: 'freshloop_internal_ai_service_shared_secret_token_12345',
} as const;

const PLACEHOLDER_SECRETS = new Set<string>([
  DEV_DEFAULT_SECRETS.JWT_SECRET,
  DEV_DEFAULT_SECRETS.COOKIE_SECRET,
  DEV_DEFAULT_SECRETS.AI_SERVICE_SECRET,
  'replace_with_a_unique_random_secret',
  'changeme',
  'secret',
]);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/freshloop'),
  JWT_SECRET: z.string().min(16).default(DEV_DEFAULT_SECRETS.JWT_SECRET),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECRET: z.string().min(16).default(DEV_DEFAULT_SECRETS.COOKIE_SECRET),
  AI_SERVICE_URL: z.string().default('http://127.0.0.1:5001'),
  AI_SERVICE_SECRET: z.string().default(DEV_DEFAULT_SECRETS.AI_SERVICE_SECRET),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().default(8000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(900000), // 15 mins
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(30),
  AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(60),
  UPLOAD_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(60),
  REPORT_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(60),
  ENABLE_DEMO: z.enum(['true', 'false']).optional(),
  DEMO_PASSWORD: z.string().optional(),
  UPLOAD_DIR: z.string().default(path.resolve(process.cwd(), 'uploads')),
  ROUTING_PROVIDER: z.enum(['none', 'osrm', 'mapbox']).default('none'),
  MAPBOX_ACCESS_TOKEN: z.string().optional(),
  OSRM_BASE_URL: z.string().optional(),
});

export type EnvConfig = Omit<z.infer<typeof envSchema>, 'ENABLE_DEMO'> & {
  ENABLE_DEMO: boolean;
};

export function parseAndValidateEnv(rawEnv: NodeJS.ProcessEnv): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    throw new Error(`Invalid environment variables: ${JSON.stringify(parsed.error.format())}`);
  }

  const data = parsed.data;

  if (data.NODE_ENV === 'production') {
    const errors: string[] = [];

    for (const key of ['JWT_SECRET', 'COOKIE_SECRET', 'AI_SERVICE_SECRET'] as const) {
      const val = rawEnv[key];
      if (!val || PLACEHOLDER_SECRETS.has(val) || val.length < 32) {
        errors.push(`${key} must be explicitly set to a unique secret of at least 32 characters in production`);
      }
    }

    if (errors.length > 0) {
      throw new Error(`Production secret validation failed:\n- ${errors.join('\n- ')}`);
    }
  }

  const enableDemo =
    data.ENABLE_DEMO !== undefined
      ? data.ENABLE_DEMO === 'true'
      : data.NODE_ENV !== 'production';

  return {
    ...data,
    ENABLE_DEMO: enableDemo,
  };
}

let resolvedEnv: EnvConfig;
try {
  resolvedEnv = parseAndValidateEnv(process.env);
} catch (err: any) {
  console.error(err?.message || err);
  process.exit(1);
}

export const env: EnvConfig = resolvedEnv;
