import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  CopyCheck,
  Flame,
  History,
  MapPin,
  Shield,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface PublicStats {
  isDemoDatasetIncluded: boolean;
  stats: {
    totalIssues: number;
    verifiedRepairs: number;
    activeInProgress: number;
    awaitingVerification: number;
    recurringDetected: number;
    criticalOpen: number;
    verifiedCitizens: number;
    trackedTimelineEvents: number;
  };
}

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [publicStats, setPublicStats] = useState<PublicStats | null>(null);

  useEffect(() => {
    apiFetch<PublicStats>('/api/issues/stats/public')
      .then(setPublicStats)
      .catch(() => {});
  }, []);

  const s = publicStats?.stats;

  return (
    <div className="min-h-screen bg-[#0B1020] text-[#F8FAFC]">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/75 bg-[#0B1020]/85 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/">
            <BrandLogo size="sm" showTagline />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
            <a href="#how-it-works" className="transition hover:text-[#38BDF8]">
              How It Works
            </a>
            <a href="#features" className="transition hover:text-[#38BDF8]">
              Features
            </a>
            <a href="#why-fixtrace" className="transition hover:text-[#38BDF8]">
              Why FIXTRACE
            </a>
            <Link to="/map" className="transition hover:text-[#38BDF8]">
              Live City Map
            </Link>
            <Link to="/recurring" className="transition hover:text-[#38BDF8]">
              Recurring Hotspots
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link to="/dashboard" className="ft-btn-primary text-xs sm:text-sm">
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="ft-btn-secondary px-4 py-2 text-xs sm:text-sm">
                  Login
                </Link>
                <Link to="/signup" className="ft-btn-primary px-4 py-2 text-xs sm:text-sm">
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70 ft-grid-bg">
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(245,158,11,0.12) 52%, transparent 72%)',
          }}
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#38BDF8]">
              <Sparkles className="h-3.5 w-3.5" />
              AI-POWERED CIVIC INFRASTRUCTURE INTELLIGENCE
            </div>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              FIX<span className="text-[#38BDF8]">TRACE</span>
              <span className="mt-2 block text-2xl font-bold tracking-[0.06em] text-slate-200 sm:text-3xl">
                THE CITY THAT NEVER FORGETS.
              </span>
            </h1>

            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">
              &ldquo;Every issue reported. Every action tracked. Every repair remembered.&rdquo;
            </p>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
              FIXTRACE pairs AI visual triage, GPS spatial intelligence, before-and-after repair
              verification, and <strong className="text-slate-200">Persistent Infrastructure Memory</strong>{' '}
              so recurring potholes, dark streets, and broken drains can never be quietly closed and forgotten.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={user ? '/report' : '/signup'}
                className="ft-btn-primary px-6 py-3 text-sm font-semibold"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/map" className="ft-btn-secondary px-6 py-3 text-sm font-semibold">
                <MapPin className="h-4 w-4 text-[#38BDF8]" />
                Explore City Map
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-6 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Verified OTP Citizen Accounts
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Immutable FX-2026 Memory IDs
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Zero Silent Closures
              </span>
            </div>
          </div>

          {/* Interactive Smart-City Telemetry Preview Card */}
          <div className="lg:col-span-5">
            <div className="ft-card relative overflow-hidden p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  <span className="font-mono text-xs font-semibold text-[#38BDF8]">
                    FX-2026-00003 · LIVE MEMORY TRACE
                  </span>
                </div>
                <span className="rounded bg-red-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-red-400">
                  PRIORITY 93 · CRITICAL
                </span>
              </div>

              <div className="mt-4">
                <div className="text-sm font-semibold text-white">
                  Indiranagar 100 Feet Road — Recurring Pothole Hotspot
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                  12th Main Junction · 12.9785°N, 77.6407°E
                </div>
              </div>

              {/* Recurrence Alert Pill */}
              <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Flame className="h-4 w-4 shrink-0" />
                  RECURRENCE ALERT — 3RD OCCURRENCE IN 112 DAYS
                </div>
                <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                  Linked automatically to prior repairs <span className="font-mono">FX-2026-00001</span>{' '}
                  &amp; <span className="font-mono">FX-2026-00002</span>. Escalated from surface patch to
                  structural sub-base rebuild.
                </p>
              </div>

              {/* Mini Chronological Memory */}
              <div className="mt-4 space-y-2.5 border-l border-slate-700/80 pl-4 text-xs">
                <div className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <div className="font-medium text-slate-200">Occ. #1 · Verified Cold-Mix Patch</div>
                  <div className="text-[11px] text-slate-400">Failed after 58 days · Roads &amp; Highways</div>
                </div>
                <div className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <div className="font-medium text-slate-200">Occ. #2 · Hot-Mix Resurfacing</div>
                  <div className="text-[11px] text-slate-400">Failed after 49 days · Monsoon erosion</div>
                </div>
                <div className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#38BDF8] ring-4 ring-[#38BDF8]/20" />
                  <div className="font-semibold text-[#38BDF8]">Occ. #3 · Structural Rebuild In Progress</div>
                  <div className="text-[11px] text-slate-400">3 citizen supporters · AI confidence 93%</div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="text-[11px] text-slate-400">Inspect full public memory record</span>
                <Link
                  to="/issues/FX-2026-00003"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:underline"
                >
                  Open Timeline <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Public Transparency Statistics */}
      <section className="border-b border-slate-800/70 bg-[#0E1528]/65 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-[#38BDF8]">
                Live Public Transparency Telemetry
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Real-time metrics queried directly from the FIXTRACE database (includes seeded demonstration city records + live submissions).
              </p>
            </div>
            <Link to="/map" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              Inspect All Records on Map →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="ft-card p-5">
              <div className="text-xs font-medium text-slate-400">Tracked Issues in Memory</div>
              <div className="mt-2 font-mono text-3xl font-bold text-white">
                {s ? s.totalIssues : '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#38BDF8]">
                {s ? `${s.trackedTimelineEvents} immutable timeline logs` : 'Loading live DB…'}
              </div>
            </div>

            <div className="ft-card p-5">
              <div className="text-xs font-medium text-slate-400">Citizen-Verified Repairs</div>
              <div className="mt-2 font-mono text-3xl font-bold text-emerald-400">
                {s ? s.verifiedRepairs : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {s ? `${s.awaitingVerification} awaiting verification` : 'Proof required'}
              </div>
            </div>

            <div className="ft-card p-5">
              <div className="text-xs font-medium text-slate-400">Recurring Failures Caught</div>
              <div className="mt-2 font-mono text-3xl font-bold text-[#F59E0B]">
                {s ? s.recurringDetected : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Linked to historical repairs</div>
            </div>

            <div className="ft-card p-5">
              <div className="text-xs font-medium text-slate-400">Active Critical Hazards</div>
              <div className="mt-2 font-mono text-3xl font-bold text-red-400">
                {s ? s.criticalOpen : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {s ? `${s.activeInProgress} actively underway` : 'Smart Priority Engine'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
              End-to-End Accountability Loop
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">How FIXTRACE Works</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              From the second a citizen snaps a photo to months after a repair crew leaves, FIXTRACE
              preserves every piece of evidence.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'AI + GPS Reporting',
                desc: 'Capture or upload a photo. AI predicts category & severity with calibrated confidence while MapLibre locks exact GPS coordinates.',
                icon: Brain,
              },
              {
                step: '02',
                title: 'Duplicate & Memory Check',
                desc: 'Before creating noise, FIXTRACE checks spatial proximity, image fingerprint, and history—linking supporters or flagging recurrences.',
                icon: CopyCheck,
              },
              {
                step: '03',
                title: 'Transparent Authority Action',
                desc: 'Departments accept, assign, or reject (with mandatory explanation). Every transition appends to the permanent FX-2026 timeline.',
                icon: Clock,
              },
              {
                step: '04',
                title: 'Repair Verification & Recall',
                desc: 'Authorities upload after-repair photos for AI-assisted before/after comparison. Citizens confirm or dispute—and future recurrences trigger alerts.',
                icon: History,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="ft-card ft-card-hover p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#38BDF8]/12 text-[#38BDF8]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-500">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="border-y border-slate-800/70 bg-[#0D1426]/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#F59E0B]">
              Built for Civic Scale
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              Core Intelligence Modules
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: History,
                title: 'Persistent Infrastructure Memory',
                desc: 'Unique FX-2026-XXXXX IDs preserve original reports, citizen evidence, authority decisions, repair proof, and multi-month recurrence chains forever.',
              },
              {
                icon: Flame,
                title: 'Recurring Problem Intelligence',
                desc: 'Automatically links returning defects near previously resolved locations, measures repair lifespan, and maps chronic civic hotspots.',
              },
              {
                icon: TrendingUp,
                title: 'Explainable Smart Priority Engine',
                desc: 'Transparent 0–100 scoring across public safety risk, severity, citizen supporters, recurrence count, SLA aging, and hospital/school zones.',
              },
              {
                icon: MapPin,
                title: 'Live MapLibre + Privacy Fuzzing',
                desc: 'Interactive OpenStreetMap dark cartography with draggable GPS pins, address search, radius filtering, and privacy-preserving public offsets.',
              },
              {
                icon: Shield,
                title: 'Strict RBAC & OTP Verification',
                desc: '6-digit expiring single-use email OTPs, scrypt password hashing, backend-enforced Citizen/Authority/Admin roles, and admin invite flows.',
              },
              {
                icon: AlertTriangle,
                title: 'Evidence-Gated Repair Verification',
                desc: 'Authorities cannot silently close complaints. After-repair photos trigger AI visual diff assistance and await citizen confirmation or reopening.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="ft-card ft-card-hover p-6">
                  <Icon className="h-5 w-5 text-[#38BDF8]" />
                  <h3 className="mt-4 text-base font-semibold text-white">{f.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why FIXTRACE Comparison */}
      <section id="why-fixtrace" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight text-white">Why FIXTRACE?</h2>
          <p className="mt-2 text-sm text-slate-400">
            Legacy complaint portals act like black holes. FIXTRACE acts like institutional memory.
          </p>

          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-800 bg-[#111827]/90">
            <div className="grid grid-cols-1 divide-y divide-slate-800 md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="p-6 sm:p-8">
                <div className="font-mono text-xs font-bold uppercase tracking-widest text-slate-400">
                  Legacy Civic Complaint Portals
                </div>
                <ul className="mt-5 space-y-3.5 text-sm text-slate-400">
                  <li>• Duplicate reports flood queues and dilute urgency.</li>
                  <li>• Tickets marked &ldquo;Resolved&rdquo; with zero photographic proof.</li>
                  <li>• Citizens never learn why requests were rejected.</li>
                  <li>• Same pothole patched poorly 4 times a year with no history.</li>
                  <li>• Opaque prioritization with no audit trail.</li>
                </ul>
              </div>
              <div className="bg-[#172033]/55 p-6 sm:p-8">
                <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#38BDF8]">
                  FIXTRACE Civic Intelligence
                </div>
                <ul className="mt-5 space-y-3.5 text-sm text-slate-100">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    Duplicate detection converts redundant tickets into corroborating citizen support.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    Before/after photo proof + citizen confirmation required before VERIFIED status.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    Mandatory rejection reasons &amp; one-click reconsideration with new evidence.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    Recurring Problem Intelligence flags failing repairs and chronic city hotspots.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    Explainable 0–100 priority breakdown &amp; immutable security audit logs.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Original Brand Identity Variations Strip */}
          <div className="mt-14 rounded-2xl border border-slate-800/80 bg-[#0D1426] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Original Vector Brand Identity System
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Geometric location pin + integrated F + telemetry tracking path + amber tracking beacon.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#38BDF8]">
                <a href="/brand/fixtrace-logo-horizontal.svg" target="_blank" rel="noreferrer" className="hover:underline">Horizontal SVG</a>
                <span>·</span>
                <a href="/brand/fixtrace-icon-square.svg" target="_blank" rel="noreferrer" className="hover:underline">App Icon SVG</a>
                <span>·</span>
                <a href="/brand/fixtrace-logo-light.svg" target="_blank" rel="noreferrer" className="hover:underline">Light SVG</a>
                <span>·</span>
                <a href="/brand/fixtrace-logo-mono.svg" target="_blank" rel="noreferrer" className="hover:underline">Mono SVG</a>
              </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="flex items-center justify-center rounded-xl border border-slate-800 bg-[#0B1020] p-5">
                <BrandLogo variant="horizontal" size="sm" showTagline />
              </div>
              <div className="flex items-center justify-center rounded-xl border border-slate-300 bg-[#F8FAFC] p-5">
                <BrandLogo variant="light" size="sm" showTagline />
              </div>
              <div className="flex items-center justify-center rounded-xl border border-slate-800 bg-[#111827] p-5">
                <BrandLogo variant="mono" size="sm" showTagline />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#080C18] py-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
          <div>
            <BrandLogo size="sm" showTagline />
            <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-400">
              Every issue reported. Every action tracked. Every repair remembered. Designed for
              transparent urban governance and resilient civic infrastructure.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-3">
            <div>
              <div className="font-semibold text-white">Platform</div>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li><Link to="/map" className="hover:text-[#38BDF8]">City Issue Map</Link></li>
                <li><Link to="/recurring" className="hover:text-[#38BDF8]">Recurring Hotspots</Link></li>
                <li><Link to="/report" className="hover:text-[#38BDF8]">Report an Issue</Link></li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-white">Access</div>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li><Link to="/login" className="hover:text-[#38BDF8]">Citizen &amp; Staff Login</Link></li>
                <li><Link to="/signup" className="hover:text-[#38BDF8]">Create Citizen Account</Link></li>
                <li><Link to="/forgot-password" className="hover:text-[#38BDF8]">Password Recovery</Link></li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-white">Contact &amp; Project</div>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>civic-ops@fixtrace.city</li>
                <li>Open Civic Telemetry Standard</li>
                <li className="text-slate-500">© {new Date().getFullYear()} FIXTRACE</li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
