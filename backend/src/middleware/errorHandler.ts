import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly errors?: unknown;

  constructor(message: string, statusCode = 500, errors?: unknown, code?: string) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code || this.name.replace(/Error$/, '').toUpperCase() || 'INTERNAL_ERROR';
    this.isOperational = true;
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad Request', errors?: unknown) {
    super(message, 400, errors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden: Access denied for your role or organization') {
    super(message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict: Resource already exists') {
    super(message, 409);
  }
}

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const requestId = req.headers['x-request-id'] || 'unknown';

  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({
      success: false,
      message: 'One or more fields failed validation',
      error: {
        code: 'VALIDATION_ERROR',
        message: 'One or more fields failed validation',
        details: err.flatten().fieldErrors,
        fieldErrors,
        requestId,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        message: err.message,
        ...(err.errors ? { details: err.errors } : {}),
        requestId,
      },
    });
    return;
  }

  // Handle Mongoose Duplicate Key Error (E11000)
  if ((err as { code?: number }).code === 11000) {
    res.status(409).json({
      success: false,
      message: 'A resource with duplicate unique key already exists',
      error: {
        code: 'DUPLICATE_KEY',
        message: 'A resource with duplicate unique key already exists',
        requestId,
      },
    });
    return;
  }

  // Handle Mongoose CastError (e.g. invalid ObjectId)
  if (err.name === 'CastError') {
    res.status(400).json({
      success: false,
      message: 'Invalid ID format',
      error: {
        code: 'INVALID_ID',
        message: 'Invalid ID format',
        requestId,
      },
    });
    return;
  }

  console.error(`[Unhandled Error] [ReqID: ${requestId}]`, err);

  res.status(500).json({
    success: false,
    message: 'An unexpected internal server error occurred',
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal server error occurred',
      requestId,
    },
  });
}
