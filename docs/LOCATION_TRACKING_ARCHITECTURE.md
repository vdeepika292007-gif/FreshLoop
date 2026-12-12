# FreshLoop — Location Tracking Research & Architecture (Phase 7)

**Date:** 2026-12-12  
**Status:** Implemented (Zero-Cost Privacy-First Architecture)

---

## 1. Mapping & Routing Provider Comparison

| Option | Advantages | Limitations | Cost & API Key | Suitability for FreshLoop |
|---|---|---|---|---|
| **OpenStreetMap + Leaflet + Public OSM Tiles** | Open-source, familiar pan/zoom UI. | Public `tile.openstreetmap.org` and OSRM demo servers **prohibit commercial production traffic** without dedicated tile/routing hosting. | Free only in dev; production needs MapTiler/Carto/self-hosted tiles (\$0–\$50+/mo). | Moderate if paired with paid tile host; unnecessary weight for pickup coordination. |
| **Google Maps Platform (Maps JS + Routes + Geocoding)** | High accuracy in India, live traffic road ETAs, turn-by-turn routing. | Requires Google Cloud billing account, API keys, and attribution. | Maps JS ~\$7/1k loads, Routes ~\$5–\$10/1k, Geocoding ~\$5/1k beyond free tier. | Deferred until commercial scale-up when live traffic ETA justifies recurring billing. |
| **Mapbox** | Smooth vector maps, Directions API. | Requires API key, billing setup for overages, larger client bundle. | Free up to 50k loads/mo, then usage-based billing. | Deferred for future scale-up. |
| **Selected: Zero-Dependency SVG Vector Plot + Haversine Distance + OSM Deep-Link** | **Zero recurring cost, zero API keys, zero public tile-server abuse, works offline/sandboxed, never fabricates road routes or ETAs.** | Shows straight-line distance (`~X.X km (straight-line)`) rather than road driving distance; users open external OpenStreetMap app for turn-by-turn navigation. | **\$0 / month** (no API keys required). | **Best fit for early-stage Indian pilot & commercial readiness without unapproved billing.** |

---

## 2. Privacy, Consent & Retention Policy

1. **Explicit Per-Pickup Consent:** Location sharing starts only when an authorised, verified NGO user explicitly clicks **Start Location Sharing** after viewing the consent explanation.
2. **Latest-Only Storage:** `CommunityRequest.tracking.latestLocation` stores **only the latest coordinate** (`lat`, `lng`, `accuracyMeters`, `updatedAt`)—no breadcrumb history array is retained.
3. **Audit Trail Without Coordinates:** `AuditEventModel` records `LOCATION_SHARING_STARTED` and `LOCATION_SHARING_STOPPED` consent events without storing coordinate history.
4. **Automatic Stop & Stale Expiry:**
   - Sharing stops automatically when a collection is `collected`, `partially_collected`, `completed`, `cancelled`, or `rejected`.
   - Sharing sessions with no update for **> 30 minutes** are automatically expired (`isLocationSharingActive: false`, `stopReason: 'Location session expired due to inactivity'`).
   - Updates older than **10 minutes** are clearly labelled `Stale`.
5. **Participant-Only Access:** `GET /api/v1/community/collections/:id` enforces authentication, organisation membership, `community:view` / `ngo:browse` permissions, and `restaurantOrgId` / `ngoOrgId` ownership. No public location endpoints exist.
6. **Throttling & Sanity Checks:** Rejects `(0, 0)` null-island and `accuracyMeters > 5000` fixes, and throttles duplicate DB writes within **5 seconds** when movement is `< 10m`.
