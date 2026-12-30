// Interactive Uber/Ola-style vector city map for web browsers with zoom & pan (native maps run on phones).
import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

import type { MapProps } from './shop-map';
import { colors } from './ui';

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 6;
const ZOOM_STEP = 1.35;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function ShopMap({ center, pins, onOpen }: MapProps) {
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState({ w: 800, h: 420 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  const dragRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);
  const movedRef = useRef(false);
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  const maxPan = useCallback((z: number) => Math.max(0.2, (z - 0.5) * 0.6), []);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clamped = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
      const ratio = clamped / zoomRef.current;
      const limit = maxPan(clamped);
      zoomRef.current = clamped;
      setZoom(clamped);
      setPan((prev) => {
        const next = {
          x: clamp(prev.x * ratio, -limit, limit),
          y: clamp(prev.y * ratio, -limit, limit),
        };
        panRef.current = next;
        return next;
      });
    },
    [maxPan],
  );

  // Use a non-passive wheel listener so scrolling over the map zooms smoothly instead of scrolling the page.
  useEffect(() => {
    const node = hostRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
      applyZoom(zoomRef.current * factor);
    };

    const touchDist = (touches: TouchList) => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinchRef.current = { dist: touchDist(event.touches), startZoom: zoomRef.current };
        dragRef.current = null;
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchRef.current) {
        event.preventDefault();
        const dist = touchDist(event.touches);
        if (pinchRef.current.dist > 0) {
          applyZoom(pinchRef.current.startZoom * (dist / pinchRef.current.dist));
        }
      }
    };

    const onTouchEnd = () => {
      if (pinchRef.current) pinchRef.current = null;
    };

    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    node.addEventListener('touchend', onTouchEnd, { passive: true });
    node.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchmove', onTouchMove);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyZoom]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ w: width, h: height });
  };

  const webDragProps = {
    onPointerDown: (event: any) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (pinchRef.current) return;
      movedRef.current = false;
      dragRef.current = {
        x: event.clientX,
        y: event.clientY,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      };
      setDragging(true);
    },
    onPointerMove: (event: any) => {
      const drag = dragRef.current;
      if (!drag || pinchRef.current) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) movedRef.current = true;
      const limit = maxPan(zoomRef.current);
      const next = {
        x: clamp(drag.startPanX + dx / size.w, -limit, limit),
        y: clamp(drag.startPanY + dy / size.h, -limit, limit),
      };
      panRef.current = next;
      setPan(next);
    },
    onPointerUp: () => {
      dragRef.current = null;
      setDragging(false);
    },
    onPointerLeave: () => {
      dragRef.current = null;
      setDragging(false);
    },
    onPointerCancel: () => {
      dragRef.current = null;
      setDragging(false);
    },
    onDoubleClick: () => applyZoom(zoomRef.current * ZOOM_STEP),
  };

  const points = [...pins, ...(center ? [center] : [])];
  const middle = center ?? pins[0] ?? { lat: 0, lng: 0 };
  const reach = Math.max(0.005, ...points.map((p) => Math.max(Math.abs(p.lat - middle.lat), Math.abs(p.lng - middle.lng))));

  const project = (lat: number, lng: number) => {
    const nx = 0.5 + ((lng - middle.lng) / reach) * 0.28;
    const ny = 0.54 - ((lat - middle.lat) / reach) * 0.16;
    return {
      x: (nx - 0.5) * zoom + 0.5 + pan.x,
      y: (ny - 0.5) * zoom + 0.5 + pan.y,
    };
  };

  const place = (lat: number, lng: number) => {
    const p = project(lat, lng);
    return {
      position: 'absolute' as const,
      left: `${p.x * 100}%` as const,
      top: `${p.y * 100}%` as const,
    };
  };

  const isMoved = Math.abs(zoom - 1) > 0.05 || Math.abs(pan.x) > 0.02 || Math.abs(pan.y) > 0.02;
  const svgTransform = `translate(${400 + pan.x * 800} ${210 + pan.y * 420}) scale(${zoom}) translate(-400 -210)`;
  const userBase = center ? project(center.lat, center.lng) : { x: 0.5 + pan.x, y: 0.44 + (0.44 - 0.5) * (zoom - 1) + pan.y };

  return (
    <View
      ref={hostRef}
      onLayout={onLayout}
      {...(webDragProps as object)}
      style={[
        StyleSheet.absoluteFill,
        own.canvas,
        { cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none' } as object,
      ]}
    >
      {/* Stylized Uber/Ola street grid & parks */}
      <svg width="100%" height="100%" viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', pointerEvents: 'none' }}>
        <rect width="800" height="420" fill="#eef2f6" />
        <g transform={svgTransform}>
          {/* Extended backdrop so zooming out keeps clean map color */}
          <rect x="-1200" y="-800" width="3200" height="2020" fill="#eef2f6" />
          {/* Parks / green zones */}
          <path d="M50 40 L200 28 L230 135 L65 150 Z" fill="#dcecd8" />
          <path d="M560 215 L740 190 L765 340 L595 360 Z" fill="#dcecd8" />
          <circle cx="430" cy="70" r="38" fill="#dcecd8" />
          <path d="M-240 100 L-40 80 L-20 260 L-220 290 Z" fill="#dcecd8" />
          <path d="M840 60 L1020 40 L1040 190 L860 210 Z" fill="#dcecd8" />
          {/* Secondary city blocks */}
          <g fill="#e3e8ee">
            <rect x="260" y="30" width="90" height="60" rx="8" />
            <rect x="260" y="110" width="110" height="70" rx="8" />
            <rect x="490" y="20" width="130" height="75" rx="8" />
            <rect x="640" y="40" width="110" height="90" rx="8" />
            <rect x="40" y="210" width="120" height="80" rx="8" />
            <rect x="190" y="230" width="135" height="90" rx="8" />
            <rect x="360" y="250" width="150" height="95" rx="8" />
            <rect x="40" y="-80" width="120" height="80" rx="8" />
            <rect x="240" y="-90" width="130" height="75" rx="8" />
            <rect x="480" y="-100" width="140" height="85" rx="8" />
            <rect x="660" y="-80" width="120" height="80" rx="8" />
            <rect x="180" y="390" width="150" height="80" rx="8" />
            <rect x="390" y="400" width="160" height="85" rx="8" />
          </g>
          {/* Subtle roads */}
          <g stroke="#ffffff" strokeLinecap="round" fill="none">
            <path d="M-400 185 Q240 155 420 195 T1200 165" strokeWidth="16" />
            <path d="M180 -300 L215 720" strokeWidth="12" />
            <path d="M405 -300 Q410 180 485 720" strokeWidth="14" />
            <path d="M620 -300 L565 720" strokeWidth="11" />
            <path d="M-400 335 Q300 290 1200 375" strokeWidth="13" />
            <path d="M-400 98 Q380 110 1200 42" strokeWidth="8" />
          </g>
          {/* Subtle road centerlines */}
          <path d="M-400 185 Q240 155 420 195 T1200 165" stroke="#d5dde6" strokeWidth="1.5" strokeDasharray="8 8" fill="none" />
          <path d="M405 -300 Q410 180 485 720" stroke="#d5dde6" strokeWidth="1.5" strokeDasharray="8 8" fill="none" />
        </g>
      </svg>

      {/* Route lines projected in the exact same coordinate space as markers */}
      {center && pins.some((pin) => pin.route) && (
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', pointerEvents: 'none' }}>
          {pins
            .filter((pin) => pin.route)
            .map((pin) => {
              const from = project(center.lat, center.lng);
              const to = project(pin.lat, pin.lng);
              return (
                <line
                  key={pin.id}
                  x1={from.x * 100}
                  y1={from.y * 100}
                  x2={to.x * 100}
                  y2={to.y * 100}
                  stroke={pin.route === 'main' ? '#111827' : '#64748b'}
                  strokeWidth={pin.route === 'main' ? 4 : 2}
                  strokeDasharray={pin.route === 'main' ? undefined : '4 4'}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                />
              );
            })}
        </svg>
      )}

      {/* User radar pulse */}
      <View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: `${userBase.x * 100}%`, top: `${userBase.y * 100}%` },
          own.userWrap,
        ]}
      >
        <View style={own.pulseRing} />
        <View style={own.userDot} />
      </View>

      {/* Shop pill markers (stay crisp at every zoom level) */}
      {pins.map((pin) => {
        const bg = pin.highlight ? colors.good : pin.route === 'main' ? '#111827' : (pin.color || '#111827');
        return (
          <Pressable
            key={pin.id}
            accessibilityRole="button"
            onPress={() => {
              if (!movedRef.current) onOpen(pin.id);
              movedRef.current = false;
            }}
            style={[place(pin.lat, pin.lng), own.markerAnchor]}
          >
            <View style={[own.pill, { backgroundColor: bg }]}>
              <Text style={own.pillText} numberOfLines={1}>{pin.badge || pin.title}</Text>
            </View>
            <View style={[own.tail, { borderTopColor: bg }]} />
          </Pressable>
        );
      })}

      {/* Zoom controls */}
      <View style={own.zoomWrap}>
        <View style={own.zoomControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            disabled={zoom >= MAX_ZOOM - 0.01}
            onPress={() => applyZoom(zoomRef.current * ZOOM_STEP)}
            style={({ pressed }) => [own.zoomBtn, own.zoomTop, pressed && own.zoomPressed]}
          >
            <Ionicons name="add" size={18} color={zoom >= MAX_ZOOM - 0.01 ? '#9ca3af' : '#111827'} />
          </Pressable>
          <View style={own.zoomDivider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            disabled={zoom <= MIN_ZOOM + 0.01}
            onPress={() => applyZoom(zoomRef.current / ZOOM_STEP)}
            style={({ pressed }) => [own.zoomBtn, own.zoomBottom, pressed && own.zoomPressed]}
          >
            <Ionicons name="remove" size={18} color={zoom <= MIN_ZOOM + 0.01 ? '#9ca3af' : '#111827'} />
          </Pressable>
        </View>
        {isMoved && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset map view"
            onPress={() => {
              zoomRef.current = 1;
              panRef.current = { x: 0, y: 0 };
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            style={({ pressed }) => [own.resetBtn, pressed && own.zoomPressed]}
          >
            <Ionicons name="contract-outline" size={16} color="#111827" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const own = StyleSheet.create({
  canvas: { backgroundColor: '#eef2f6', overflow: 'hidden' },
  userWrap: { width: 48, height: 48, marginLeft: -24, marginTop: -24, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 118, 110, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.35)',
  },
  userDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#111827',
    borderWidth: 3,
    borderColor: '#ffffff',
    boxShadow: '0 2px 6px rgba(0,0,0,0.28)',
  },
  markerAnchor: { transform: [{ translateX: '-50%' }, { translateY: '-100%' }], alignItems: 'center' },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: 140,
    borderWidth: 2,
    borderColor: '#fff',
    boxShadow: '0 3px 10px rgba(17,24,39,0.22)',
  },
  pillText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  tail: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  zoomWrap: {
    position: 'absolute',
    left: 12,
    bottom: 26,
    gap: 8,
    alignItems: 'center',
  },
  zoomControls: {
    backgroundColor: '#fff',
    borderRadius: 12,
    boxShadow: '0 3px 10px rgba(17,24,39,0.18)',
    overflow: 'hidden',
  },
  zoomBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomTop: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  zoomBottom: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  zoomDivider: { height: 1, backgroundColor: '#e5e7eb' },
  resetBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 10px rgba(17,24,39,0.18)',
  },
  zoomPressed: { backgroundColor: '#f3f4f6' },
});
