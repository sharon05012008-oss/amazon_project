import { Router } from 'express';
import { reverseGeocode, searchLocations } from '../services/geoService.ts';

export const geoRouter = Router();

geoRouter.get('/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Valid numeric lat and lng query parameters are required.' });
    return;
  }
  const location = await reverseGeocode(lat, lng);
  res.json({ location });
});

geoRouter.get('/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    res.json({ results: [] });
    return;
  }
  const results = await searchLocations(q);
  res.json({ results });
});
