import { describe, it, expect, vi, afterEach } from 'vitest';
import axios from 'axios';
import {
  MapboxRoutingProvider,
  getPublicMapboxToken,
  getRoutingProvider,
} from '../src/modules/community/routingProvider.js';

describe('Mapbox Routing & Public Token Integration', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('getPublicMapboxToken returns only pk.* public tokens and blocks sk.* secret tokens', () => {
    delete process.env.MAPBOX_ACCESS_TOKEN;
    expect(getPublicMapboxToken()).toBeNull();

    process.env.MAPBOX_ACCESS_TOKEN = 'sk.secret_token_should_not_be_exposed';
    expect(getPublicMapboxToken()).toBeNull();

    process.env.MAPBOX_ACCESS_TOKEN = '  pk.test_public_token_123  ';
    expect(getPublicMapboxToken()).toBe('pk.test_public_token_123');
  });

  it('getRoutingProvider selects MapboxRoutingProvider when configured and falls back to none otherwise', () => {
    process.env.ROUTING_PROVIDER = 'none';
    delete process.env.MAPBOX_ACCESS_TOKEN;
    expect(getRoutingProvider().name).toBe('none');

    process.env.ROUTING_PROVIDER = 'mapbox';
    process.env.MAPBOX_ACCESS_TOKEN = 'pk.test_mapbox_token';
    expect(getRoutingProvider().name).toBe('mapbox');
  });

  it('MapboxRoutingProvider calls Mapbox Directions API and converts GeoJSON polyline to [lat, lng]', async () => {
    const getSpy = vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: {
        routes: [
          {
            distance: 4250,
            duration: 630,
            geometry: {
              coordinates: [
                [77.6408, 12.9784],
                [77.641, 12.975],
                [77.6412, 12.9716],
              ],
            },
          },
        ],
      },
    });

    const provider = new MapboxRoutingProvider('pk.test_token');
    const result = await provider.estimateRoute(
      { lat: 12.9784, lng: 77.6408 },
      { lat: 12.9716, lng: 77.6412 }
    );

    expect(getSpy).toHaveBeenCalledTimes(1);
    const calledUrl = getSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain('https://api.mapbox.com/directions/v5/mapbox/driving/77.6408,12.9784;77.6412,12.9716');
    expect(calledUrl).toContain('geometries=geojson');
    expect(calledUrl).toContain('access_token=pk.test_token');

    expect(result.available).toBe(true);
    expect(result.provider).toBe('mapbox');
    expect(result.distanceKm).toBe(4.25);
    expect(result.estimatedMinutes).toBe(11);
    expect(result.polyline).toEqual([
      [12.9784, 77.6408],
      [12.975, 77.641],
      [12.9716, 77.6412],
    ]);
  });

  it('MapboxRoutingProvider falls back gracefully to straight-line distance when API fails', async () => {
    vi.spyOn(axios, 'get').mockRejectedValueOnce(new Error('Network error'));

    const provider = new MapboxRoutingProvider('pk.test_token');
    const result = await provider.estimateRoute(
      { lat: 12.9784, lng: 77.6408 },
      { lat: 12.9716, lng: 77.6412 }
    );

    expect(result.available).toBe(false);
    expect(result.provider).toBe('mapbox');
    expect(result.estimatedMinutes).toBeNull();
    expect(typeof result.distanceKm).toBe('number');
    expect(result.unavailableReason).toContain('Mapbox Directions API');
  });
});
