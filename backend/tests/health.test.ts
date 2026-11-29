import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Health and Readiness Endpoints', () => {
  const app = createApp();

  it('GET /api/health returns 200 with service information and safety disclaimer', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.service).toBe('freshloop-api');
    expect(res.body.foodSafetyNotice).toBeDefined();
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('GET /api/health/ready returns 503 when database is not connected', async () => {
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('unready');
  });

  describe('CORS validation', () => {
    it('allows requests from http://localhost:5174 with credentials', async () => {
      const res = await request(app)
        .options('/api/v1/auth/signup')
        .set('Origin', 'http://localhost:5174')
        .set('Access-Control-Request-Method', 'POST');
      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5174');
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('allows requests from http://localhost:5173', async () => {
      const res = await request(app)
        .options('/api/v1/auth/signup')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST');
      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    });

    it('rejects unauthorized external origin from receiving CORS headers', async () => {
      const res = await request(app)
        .options('/api/v1/auth/signup')
        .set('Origin', 'https://malicious-site.example.com')
        .set('Access-Control-Request-Method', 'POST');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
