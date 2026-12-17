import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Brain,
  Camera,
  CheckCircle2,
  Compass,
  Flame,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  ThumbsUp,
  Upload,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { MapLibreMap } from '../components/MapLibreMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import {
  CATEGORY_META,
  type DuplicateCandidate,
  type IssueCategory,
  type SeverityLevel,
} from '../../shared/types';

interface AiPrediction {
  predictedCategory: IssueCategory;
  confidence: number;
  suggestedSeverity: SeverityLevel;
  suggestedTitle: string;
  observations: string[];
  disclaimer: string;
  engine: string;
  perceptualHash: string;
}

interface GeoResult {
  address: string;
  city: string;
  area: string;
  postalCode: string | null;
  latitude: number;
  longitude: number;
}

export const ReportIssuePage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshNotifications } = useAuth();

  // Image & AI Analysis state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiPrediction, setAiPrediction] = useState<AiPrediction | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('pothole');
  const [severity, setSeverity] = useState<SeverityLevel>('HIGH');

  // GPS & Location Intelligence state
  const [lat, setLat] = useState(12.9756);
  const [lng, setLng] = useState(77.6066);
  const [address, setAddress] = useState('MG Road & Brigade Junction, Bengaluru');
  const [city, setCity] = useState('Bengaluru');
  const [area, setArea] = useState('MG Road');
  const [postalCode, setPostalCode] = useState('560001');
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoResult[]>([]);
  const [searchingGeo, setSearchingGeo] = useState(false);

  // Duplicate & Recurrence Check state
  const [checkingDupes, setCheckingDupes] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [recurrencePreview, setRecurrencePreview] = useState<{
    previousFixtraceId: string;
    recurrenceCount: number;
    distanceMeters: number;
  } | null>(null);
  const [dupeChecked, setDupeChecked] = useState(false);
  const [supportingId, setSupportingId] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reverseLookup = async (newLat: number, newLng: number) => {
    try {
      const res = await apiFetch<{ location: GeoResult }>(
        `/api/geo/reverse?lat=${newLat}&lng=${newLng}`
      );
      setAddress(res.location.address);
      setCity(res.location.city);
      setArea(res.location.area);
      setPostalCode(res.location.postalCode || '');
    } catch {
      setAddress(`Coordinates ${newLat.toFixed(5)}, ${newLng.toFixed(5)}`);
    }
  };

  const handleDetectGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Browser GPS is unavailable. Search an address or drag the map pin manually.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setAccuracy(Math.round(pos.coords.accuracy));
        setLocationConfirmed(false);
        await reverseLookup(nextLat, nextLng);
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission denied. No problem — use address search or drag the map pin to set your location manually.'
            : 'Unable to lock GPS signal right now. Please search or click on the map.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearchingGeo(true);
    try {
      const res = await apiFetch<{ results: GeoResult[] }>(
        `/api/geo/search?q=${encodeURIComponent(searchQuery.trim())}`
      );
      setSearchResults(res.results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearchingGeo(false);
    }
  };

  const selectGeoResult = (r: GeoResult) => {
    setLat(Number(r.latitude.toFixed(6)));
    setLng(Number(r.longitude.toFixed(6)));
    setAddress(r.address);
    setCity(r.city);
    setArea(r.area);
    setPostalCode(r.postalCode || '');
    setSearchResults([]);
    setLocationConfirmed(true);
    setDupeChecked(false);
  };

  const handleMapLocationChange = async (newLat: number, newLng: number) => {
    setLat(newLat);
    setLng(newLng);
    setLocationConfirmed(false);
    setDupeChecked(false);
    await reverseLookup(newLat, newLng);
  };

  const runAiAnalysis = async (file: File | null, descText: string) => {
    setAnalyzingAi(true);
    try {
      const fd = new FormData();
      if (file) fd.append('image', file);
      fd.append('description', descText);
      const res = await apiFetch<{ prediction: AiPrediction }>('/api/issues/analyze-image', {
        method: 'POST',
        body: fd,
      });
      setAiPrediction(res.prediction);
      setCategory(res.prediction.predictedCategory);
      setSeverity(res.prediction.suggestedSeverity);
      if (!title.trim()) {
        setTitle(res.prediction.suggestedTitle);
      }
    } catch {
      // Non-fatal
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result));
    reader.readAsDataURL(file);
    await runAiAnalysis(file, description);
  };

  const handleCheckDuplicates = async () => {
    setError(null);
    setCheckingDupes(true);
    try {
      const res = await apiFetch<{
        hasDuplicates: boolean;
        duplicates: DuplicateCandidate[];
        recurrencePreview: {
          previousFixtraceId: string;
          recurrenceCount: number;
          distanceMeters: number;
        } | null;
      }>('/api/issues/check-duplicates', {
        method: 'POST',
        body: JSON.stringify({
          latitude: lat,
          longitude: lng,
          category,
          title,
          description,
          perceptualHash: aiPrediction?.perceptualHash || null,
        }),
      });
      setDuplicates(res.duplicates);
      setRecurrencePreview(res.recurrencePreview);
      setDupeChecked(true);
      return res.duplicates.length;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate scan failed.');
      return 0;
    } finally {
      setCheckingDupes(false);
    }
  };

  const handleSupportDuplicate = async (issueId: number, fixtraceId: string) => {
    setSupportingId(issueId);
    try {
      await apiFetch(`/api/issues/${issueId}/support`, {
        method: 'POST',
        body: JSON.stringify({
          note: description.trim() || 'Corroborated via FIXTRACE duplicate intelligence.',
        }),
      });
      await refreshNotifications();
      navigate(`/issues/${fixtraceId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to support issue.');
    } finally {
      setSupportingId(null);
    }
  };

  const handleFinalSubmit = async (forceCreate = false) => {
    setError(null);
    if (title.trim().length < 5) {
      setError('Please enter an issue title (at least 5 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please describe the civic problem (at least 10 characters).');
      return;
    }

    if (!dupeChecked && !forceCreate) {
      const found = await handleCheckDuplicates();
      if (found > 0) return; // Pause so user can inspect/support existing report
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      fd.append('category', category);
      fd.append('severity', severity);
      if (aiPrediction) {
        fd.append('aiPredictedCategory', aiPrediction.predictedCategory);
        fd.append('aiConfidence', String(aiPrediction.confidence));
        fd.append('aiNotes', aiPrediction.observations.join(' '));
      }
      fd.append('latitude', String(lat));
      fd.append('longitude', String(lng));
      fd.append('address', address.trim());
      fd.append('city', city.trim() || 'Metro City');
      fd.append('area', area.trim() || 'Urban Zone');
      if (postalCode.trim()) fd.append('postalCode', postalCode.trim());
      if (accuracy != null) fd.append('locationAccuracy', String(accuracy));
      fd.append('locationTimestamp', new Date().toISOString());
      if (imageFile) fd.append('image', imageFile);

      const res = await apiFetch<{ issue: { fixtraceId: string } }>('/api/issues', {
        method: 'POST',
        body: fd,
      });
      await refreshNotifications();
      navigate(`/issues/${res.issue.fixtraceId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit civic issue.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="mb-6">
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
          AI-Powered Civic Triage &amp; GPS Intelligence
        </span>
        <h1 className="mt-1 text-2xl font-bold text-white">Report an Infrastructure Issue</h1>
        <p className="mt-1 text-xs text-slate-400">
          Upload a photograph, confirm the GPS location on MapLibre, and FIXTRACE will check for active duplicates and historical recurrences before assigning a permanent FX-2026 memory ID.
        </p>
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Photo + AI + Details */}
        <div className="space-y-6 lg:col-span-6">
          {/* Step 1: Photo Capture & AI Analysis */}
          <div className="ft-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Camera className="h-4 w-4 text-[#38BDF8]" />
                1. Evidence Photograph &amp; AI Classification
              </h2>
              {analyzingAi && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#38BDF8]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analyzing image…
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0B1020]/70 p-4 text-center transition hover:border-[#38BDF8]/50">
                <Upload className="h-5 w-5 text-[#38BDF8]" />
                <span className="mt-2 text-xs font-semibold text-slate-200">Upload Photo</span>
                <span className="mt-0.5 text-[11px] text-slate-500">JPG, PNG, WebP (max 8MB)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0] || null)}
                />
              </label>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0B1020]/70 p-4 text-center transition hover:border-[#F59E0B]/50">
                <Camera className="h-5 w-5 text-[#F59E0B]" />
                <span className="mt-2 text-xs font-semibold text-slate-200">Capture with Camera</span>
                <span className="mt-0.5 text-[11px] text-slate-500">Mobile rear camera ready</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {imagePreview && (
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B1020]">
                <img
                  src={imagePreview}
                  alt="Uploaded issue preview"
                  className="max-h-56 w-full object-cover"
                />
              </div>
            )}

            {aiPrediction && (
              <div className="mt-4 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/8 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#38BDF8]">
                    <Brain className="h-4 w-4" />
                    AI Suggested Category: {CATEGORY_META[aiPrediction.predictedCategory].label}
                  </div>
                  <span className="rounded bg-[#0B1020] px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                    {Math.round(aiPrediction.confidence * 100)}% Confidence
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
                  {aiPrediction.observations.map((obs, idx) => (
                    <li key={idx}>• {obs}</li>
                  ))}
                </ul>
                <p className="mt-2.5 border-t border-[#38BDF8]/20 pt-2 text-[11px] text-slate-400">
                  <strong className="text-slate-200">Human Review Required:</strong>{' '}
                  {aiPrediction.disclaimer}
                </p>
              </div>
            )}
          </div>

          {/* Step 2: Issue Details & Category Override */}
          <div className="ft-card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-[#F59E0B]" />
              2. Issue Classification &amp; Description
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Issue Category {aiPrediction ? '(Edit to override AI)' : ''}
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as IssueCategory);
                    setDupeChecked(false);
                  }}
                  className="ft-input"
                >
                  {(Object.keys(CATEGORY_META) as IssueCategory[]).map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0B1020]">
                      {CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Assessed Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="ft-input"
                >
                  <option value="CRITICAL" className="bg-[#0B1020]">Critical — Immediate public safety risk</option>
                  <option value="HIGH" className="bg-[#0B1020]">High — Major traffic or utility disruption</option>
                  <option value="MEDIUM" className="bg-[#0B1020]">Medium — Standard civic defect</option>
                  <option value="LOW" className="bg-[#0B1020]">Low — Minor wear / maintenance</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Issue Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep crater pothole near Indiranagar 12th Main signal"
                className="ft-input"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">Detailed Description</label>
                <button
                  type="button"
                  onClick={() => void runAiAnalysis(imageFile, description)}
                  className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
                >
                  Re-run AI Suggestion
                </button>
              </div>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe safety hazards, nearby landmarks (school/hospital/bus stop), duration, or whether this was repaired before..."
                className="ft-input resize-none"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: GPS + MapLibre Picker + Duplicate Check */}
        <div className="space-y-6 lg:col-span-6">
          <div className="ft-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <MapPin className="h-4 w-4 text-[#38BDF8]" />
                3. GPS &amp; Live Location Intelligence
              </h2>
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/20"
              >
                {gpsLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Navigation className="h-3.5 w-3.5" />
                )}
                Detect My GPS
              </button>
            </div>

            {gpsError && (
              <div className="mt-3 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                {gpsError}
              </div>
            )}

            {/* Search city, area, street, postal code */}
            <form onSubmit={handleSearchAddress} className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city, street, area, or postal code..."
                  className="ft-input pl-8 py-2 text-xs"
                />
              </div>
              <button type="submit" disabled={searchingGeo} className="ft-btn-secondary px-3.5 py-2 text-xs">
                {searchingGeo ? '…' : 'Search'}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="mt-2 max-h-40 divide-y divide-slate-800 overflow-y-auto rounded-xl border border-slate-700 bg-[#0B1020]">
                {searchResults.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => selectGeoResult(r)}
                    className="block w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800"
                  >
                    <div className="font-medium">{r.address}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {r.area}, {r.city} {r.postalCode || ''} · {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Interactive MapLibre Draggable Pin */}
            <div className="mt-3">
              <MapLibreMap
                center={[lng, lat]}
                zoom={14}
                heightClass="h-[270px]"
                pickerMode
                onLocationChange={(newLat, newLng) => void handleMapLocationChange(newLat, newLng)}
              />
            </div>

            {/* Editable Address Preview & Coordinates */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Detected / Confirmed Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="ft-input py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">Area / Locality</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="ft-input py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="ft-input py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">Postal Code</label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="ft-input py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B1020]/70 px-3 py-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-mono text-slate-300">
                <Compass className="h-3.5 w-3.5 text-[#38BDF8]" />
                {lat.toFixed(5)}°N, {lng.toFixed(5)}°E {accuracy ? `(±${accuracy}m)` : ''}
              </span>
              <button
                type="button"
                onClick={() => setLocationConfirmed(true)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                  locationConfirmed
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {locationConfirmed ? 'Location Confirmed' : 'Confirm Location'}
              </button>
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              Privacy protection: exact GPS coordinates are visible only to you and verified municipal authorities. Public maps show an approximate ~40m privacy-fuzzed location.
            </p>
          </div>

          {/* Recurrence Memory Preview if historical resolved issue matched */}
          {recurrencePreview && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Flame className="h-4 w-4" />
                PERSISTENT MEMORY MATCH — RECURRING PROBLEM DETECTED
              </div>
              <p className="mt-1 text-xs text-amber-100/90">
                A similar issue (<span className="font-mono font-bold">{recurrencePreview.previousFixtraceId}</span>) was
                previously marked repaired just <strong>{recurrencePreview.distanceMeters}m</strong> away. Submitting this
                report will link it as <strong>Occurrence #{recurrencePreview.recurrenceCount}</strong> and generate an automatic
                Recurrence Alert!
              </p>
            </div>
          )}

          {/* Duplicate Detection Alert Panel */}
          {duplicates.length > 0 && (
            <div className="rounded-2xl border border-[#F59E0B]/45 bg-[#172033] p-5 shadow-xl">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    An issue has already been reported near this location.
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Support an existing report to boost its Priority Score instead of creating a duplicate, or continue if your issue is genuinely distinct.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {duplicates.map((cand) => (
                  <div
                    key={cand.issue.id}
                    className="rounded-xl border border-slate-700/80 bg-[#0B1020]/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#38BDF8]">
                          {cand.issue.fixtraceId}
                        </span>
                        <StatusBadge status={cand.issue.status} />
                        <PriorityBadge level={cand.issue.priorityLevel} score={cand.issue.priorityScore} />
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-amber-300">
                        {Math.round(cand.overallScore * 100)}% Match · {cand.distanceMeters}m away
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-white">{cand.issue.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {cand.reasons.map((r, i) => (
                        <span
                          key={i}
                          className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link
                        to={`/issues/${cand.issue.fixtraceId}`}
                        className="ft-btn-secondary px-3 py-1.5 text-[11px]"
                      >
                        View Existing Report
                      </Link>
                      <button
                        type="button"
                        disabled={supportingId === cand.issue.id}
                        onClick={() => void handleSupportDuplicate(cand.issue.id, cand.issue.fixtraceId)}
                        className="ft-btn-primary px-3 py-1.5 text-[11px]"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        {supportingId === cand.issue.id ? 'Supporting…' : 'Support Existing Report'}
                      </button>
                      <Link
                        to={`/issues/${cand.issue.fixtraceId}#add-evidence`}
                        className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
                      >
                        Submit Additional Evidence
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit(true)}
                className="mt-4 w-full rounded-xl border border-slate-600 bg-slate-800/80 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-white hover:text-white"
              >
                {submitting ? 'Creating New FIXTRACE Record…' : 'My Issue Is Distinct — Continue with New Report'}
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={checkingDupes}
              onClick={() => void handleCheckDuplicates()}
              className="ft-btn-secondary flex-1 py-3 text-xs sm:text-sm"
            >
              {checkingDupes ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking Nearby Memory…
                </>
              ) : (
                'Check Nearby Duplicates'
              )}
            </button>
            <button
              type="button"
              disabled={submitting || checkingDupes}
              onClick={() => void handleFinalSubmit(false)}
              className="ft-btn-primary flex-1 py-3 text-xs sm:text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Recording in FIXTRACE Memory…
                </>
              ) : (
                'Submit Infrastructure Report'
              )}
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
