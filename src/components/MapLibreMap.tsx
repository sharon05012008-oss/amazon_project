import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { CATEGORY_META, STATUS_META, type IssueSummary } from '../../shared/types';

export interface MapMarkerItem {
  id: number | string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  fixtraceId?: string;
  color?: string;
  priorityLevel?: string;
  recurrenceCount?: number;
  status?: string;
  category?: string;
}

interface MapLibreMapProps {
  center: [number, number]; // [lng, lat]
  zoom?: number;
  heightClass?: string;
  markers?: MapMarkerItem[];
  issues?: IssueSummary[];
  pickerMode?: boolean;
  onLocationChange?: (lat: number, lng: number) => void;
  onSelectIssue?: (fixtraceId: string) => void;
}

const DARK_OSM_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'carto-dark': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'carto-dark-layer',
      type: 'raster',
      source: 'carto-dark',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

function priorityColor(level?: string, recurrenceCount?: number): string {
  if (recurrenceCount && recurrenceCount > 1) return '#F59E0B';
  if (level === 'CRITICAL') return '#EF4444';
  if (level === 'HIGH') return '#F59E0B';
  if (level === 'MEDIUM') return '#38BDF8';
  return '#10B981';
}

export const MapLibreMap: React.FC<MapLibreMapProps> = ({
  center,
  zoom = 12.5,
  heightClass = 'h-[420px]',
  markers,
  issues,
  pickerMode = false,
  onLocationChange,
  onSelectIssue,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pickerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const itemMarkersRef = useRef<maplibregl.Marker[]>([]);

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_OSM_STYLE,
      center,
      zoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    if (pickerMode) {
      const pinEl = document.createElement('div');
      pinEl.className = 'ft-picker-pin';
      pinEl.innerHTML = `
        <div style="position:relative;width:36px;height:42px;cursor:grab;display:flex;align-items:center;justify-content:center;">
          <svg width="36" height="42" viewBox="0 0 76 80" fill="none">
            <path d="M38 7L62 20.5V44L38 70L14 44V20.5L38 7Z" fill="#0B1020" stroke="#38BDF8" stroke-width="4" stroke-linejoin="round"/>
            <path d="M27.5 23.5H50.5V29.8H34.5V36.5H46.8V42.4H34.5V54H27.5V23.5Z" fill="#F8FAFC"/>
            <circle cx="54.2" cy="39.5" r="5" fill="#F59E0B"/>
          </svg>
        </div>
      `;

      const marker = new maplibregl.Marker({ element: pinEl, draggable: true, anchor: 'bottom' })
        .setLngLat(center)
        .addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLngLat();
        onLocationChange?.(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });

      map.on('click', (e) => {
        marker.setLngLat(e.lngLat);
        onLocationChange?.(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
      });

      pickerMarkerRef.current = marker;
    }

    mapRef.current = map;

    return () => {
      itemMarkersRef.current.forEach((m) => m.remove());
      itemMarkersRef.current = [];
      pickerMarkerRef.current?.remove();
      pickerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync center & picker marker when parent updates coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickerMode && pickerMarkerRef.current) {
      const current = pickerMarkerRef.current.getLngLat();
      if (Math.abs(current.lng - center[0]) > 0.00005 || Math.abs(current.lat - center[1]) > 0.00005) {
        pickerMarkerRef.current.setLngLat(center);
        map.flyTo({ center, zoom: Math.max(map.getZoom(), 14), duration: 600 });
      }
    }
  }, [center, pickerMode]);

  // Render issue/custom markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    itemMarkersRef.current.forEach((m) => m.remove());
    itemMarkersRef.current = [];

    const combined: MapMarkerItem[] =
      markers ||
      (issues || []).map((iss) => ({
        id: iss.id,
        latitude: iss.latitude,
        longitude: iss.longitude,
        title: iss.title,
        subtitle: `${CATEGORY_META[iss.category]?.shortLabel || iss.category} · ${iss.area}`,
        fixtraceId: iss.fixtraceId,
        priorityLevel: iss.priorityLevel,
        recurrenceCount: iss.recurrenceCount,
        status: STATUS_META[iss.status]?.label || iss.status,
        color: priorityColor(iss.priorityLevel, iss.recurrenceCount),
      }));

    for (const item of combined) {
      const color = item.color || priorityColor(item.priorityLevel, item.recurrenceCount);
      const isRecurring = (item.recurrenceCount || 1) > 1;

      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', item.title);
      el.style.cssText = `
        width: ${isRecurring ? 22 : 16}px;
        height: ${isRecurring ? 22 : 16}px;
        border-radius: 9999px;
        background: ${color};
        border: 2.5px solid #0B1020;
        box-shadow: 0 0 0 ${isRecurring ? '4px rgba(245, 158, 11, 0.32)' : '3px rgba(56, 189, 248, 0.22)'};
        cursor: pointer;
        transition: transform 150ms ease;
      `;

      const popupNode = document.createElement('div');
      popupNode.className = 'min-w-[215px] max-w-[260px]';
      popupNode.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <span style="font-family:monospace;font-size:11px;font-weight:700;color:#38BDF8;">${item.fixtraceId || ''}</span>
          ${
            isRecurring
              ? `<span style="font-size:10px;font-weight:700;color:#F59E0B;background:rgba(245,158,11,0.15);padding:1px 6px;border-radius:4px;">${item.recurrenceCount}x RECURRING</span>`
              : ''
          }
        </div>
        <div style="font-size:13px;font-weight:600;color:#F8FAFC;line-height:1.35;margin-bottom:4px;">${item.title}</div>
        <div style="font-size:11px;color:#94A3B8;margin-bottom:8px;">${item.subtitle || ''} ${item.status ? `· ${item.status}` : ''}</div>
      `;

      if (item.fixtraceId && onSelectIssue) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Inspect Issue Memory →';
        btn.style.cssText =
          'width:100%;padding:6px 10px;border-radius:7px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.35);color:#38BDF8;font-size:11px;font-weight:600;cursor:pointer;';
        btn.onclick = () => onSelectIssue(item.fixtraceId!);
        popupNode.appendChild(btn);
      }

      const popup = new maplibregl.Popup({ offset: 14, closeButton: true }).setDOMContent(popupNode);

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);

      itemMarkersRef.current.push(marker);
    }

    if (!pickerMode && combined.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      combined.forEach((m) => bounds.extend([m.longitude, m.latitude]));
      map.fitBounds(bounds, { padding: 54, maxZoom: 14.5, duration: 500 });
    }
  }, [markers, issues, pickerMode, onSelectIssue]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-700/70 bg-[#090E1C] ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {pickerMode && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-slate-700/80 bg-[#0B1020]/90 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
          Click map or drag the <span className="font-semibold text-[#38BDF8]">FIXTRACE pin</span> to adjust exact spot
        </div>
      )}
    </div>
  );
};
