import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createRateLimitHandler(code: string, message: string) {
  return {
    success: false,
    error: {
      code,
      message,
    },
  };
}

export const globalApiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX_REQUESTS,
  message: createRateLimitHandler('RATE_LIMIT_EXCEEDED', 'Too many API requests. Please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  message: createRateLimitHandler('AUTH_RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const aiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AI_RATE_LIMIT_MAX_REQUESTS,
  message: createRateLimitHandler('AI_RATE_LIMIT_EXCEEDED', 'Too many AI intelligence requests. Please try again shortly.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const uploadLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.UPLOAD_RATE_LIMIT_MAX_REQUESTS,
  message: createRateLimitHandler('UPLOAD_RATE_LIMIT_EXCEEDED', 'Too many upload requests. Please try again shortly.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const reportLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.REPORT_RATE_LIMIT_MAX_REQUESTS,
  message: createRateLimitHandler('REPORT_RATE_LIMIT_EXCEEDED', 'Too many report requests. Please try again shortly.'),
  standardHeaders: true,
  legacyHeaders: false,
});
