// The map on phones. shop-map.web.tsx stands in for it in a browser.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, Region } from 'react-native-maps';

import { Coords } from './location';
import { colors } from './ui';

export type Pin = Coords & {
  id: string;
  title: string;
  subtitle?: string;
  /** Optional shop brand color for the pill marker. */
  color?: string;
  /** Short ETA or price pill shown on the marker. */
  badge?: string;
  /** The shop replied to the buyer's request. */
  highlight?: boolean;
  /** Draw a line from the buyer to this shop: boldly for the chosen one. */
  route?: 'main' | 'other';
};
export type MapProps = { center?: Coords; pins: Pin[]; onOpen: (id: string) => void };

const MIN_DELTA = 0.0008;
const MAX_DELTA = 80;

const around = (point: Coords, delta: number): Region => ({
  latitude: point.lat,
  longitude: point.lng,
  latitudeDelta: delta,
  longitudeDelta: delta,
});
const INDIA = { lat: 22.5, lng: 79 };

export function ShopMap({ center, pins, onOpen }: MapProps) {
  const map = useRef<MapView>(null);
  const focus = center ?? pins[0];
  const initialRegion: Region = focus ? around(focus, 0.024) : around(INDIA, 30);
  const regionRef = useRef<Region>(initialRegion);
  const lastFocusKey = useRef<string | null>(null);

  const main = pins.find((pin) => pin.route === 'main');
  const focusLat = focus?.lat;
  const focusLng = focus?.lng;
  const mainLat = main?.lat;
  const mainLng = main?.lng;

  // Only re-center when the user's location or selected route target actually changes,
  // so zooming and panning are never undone by routine pin refreshes.
  useEffect(() => {
    if (focusLat === undefined || focusLng === undefined) return;
    const key = [
      focusLat.toFixed(4),
      focusLng.toFixed(4),
      mainLat !== undefined ? mainLat.toFixed(4) : '',
      mainLng !== undefined ? mainLng.toFixed(4) : '',
    ].join('|');
    if (lastFocusKey.current === key) return;
    lastFocusKey.current = key;

    const far =
      mainLat !== undefined &&
      mainLng !== undefined &&
      Math.abs(mainLat - focusLat) + Math.abs(mainLng - focusLng) > 0.002;
    if (!far) {
      const next = around({ lat: focusLat, lng: focusLng }, mainLat === undefined ? 0.024 : 0.007);
      regionRef.current = next;
      map.current?.animateToRegion(next, 240);
      return;
    }
    map.current?.fitToCoordinates(
      [
        { latitude: focusLat, longitude: focusLng },
        { latitude: mainLat, longitude: mainLng! },
      ],
      { edgePadding: { top: 90, right: 60, bottom: 70, left: 60 }, animated: true },
    );
  }, [focusLat, focusLng, mainLat, mainLng]);

  const zoomBy = (factor: number) => {
    const current = regionRef.current ?? initialRegion;
    const next: Region = {
      latitude: current.latitude,
      longitude: current.longitude,
      latitudeDelta: Math.min(MAX_DELTA, Math.max(MIN_DELTA, current.latitudeDelta * factor)),
      longitudeDelta: Math.min(MAX_DELTA, Math.max(MIN_DELTA, current.longitudeDelta * factor)),
    };
    regionRef.current = next;
    map.current?.animateToRegion(next, 180);
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onRegionChangeComplete={(next) => {
          regionRef.current = next;
        }}
        zoomEnabled
        zoomTapEnabled
        scrollEnabled
        zoomControlEnabled={false}
        showsUserLocation={!!center}
        showsMyLocationButton={false}
        showsCompass={false}
      >
        {center &&
          pins
            .filter((pin) => pin.route)
            .map((pin) => (
              <Polyline
                key={`${pin.id}-${pin.route}`}
                coordinates={[
                  { latitude: center.lat, longitude: center.lng },
                  { latitude: pin.lat, longitude: pin.lng },
                ]}
                strokeColor={pin.route === 'main' ? '#111827' : '#64748b'}
                strokeWidth={pin.route === 'main' ? 4 : 2}
                lineDashPattern={pin.route === 'main' ? undefined : [6, 6]}
              />
            ))}
        {pins.map((pin) => {
          const bg = pin.highlight ? colors.good : pin.route === 'main' ? '#111827' : (pin.color || '#111827');
          return (
            <Marker
              key={`${pin.id}-${pin.highlight ? 'replied' : 'listed'}-${pin.route ?? 'std'}`}
              coordinate={{ latitude: pin.lat, longitude: pin.lng }}
              title={pin.title}
              description={pin.subtitle}
              onPress={() => onOpen(pin.id)}
            >
              <View style={own.markerWrap}>
                <View style={[own.pill, { backgroundColor: bg }]}>
                  <Text style={own.pillText} numberOfLines={1}>
                    {pin.badge || pin.title}
                  </Text>
                </View>
                <View style={[own.tail, { borderTopColor: bg }]} />
              </View>
            </Marker>
          );
        })}
      </MapView>

      <View style={own.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
          onPress={() => zoomBy(0.5)}
          style={({ pressed }) => [own.zoomBtn, own.zoomTop, pressed && own.zoomPressed]}
        >
          <Ionicons name="add" size={20} color="#111827" />
        </Pressable>
        <View style={own.zoomDivider} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
          onPress={() => zoomBy(2)}
          style={({ pressed }) => [own.zoomBtn, own.zoomBottom, pressed && own.zoomPressed]}
        >
          <Ionicons name="remove" size={20} color="#111827" />
        </Pressable>
      </View>
    </View>
  );
}

const own = StyleSheet.create({
  markerWrap: { alignItems: 'center' },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: 130,
    borderWidth: 2,
    borderColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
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
  zoomControls: {
    position: 'absolute',
    left: 12,
    bottom: 26,
    backgroundColor: '#fff',
    borderRadius: 12,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    overflow: 'hidden',
  },
  zoomBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomTop: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  zoomBottom: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  zoomDivider: { height: 1, backgroundColor: '#e5e7eb' },
  zoomPressed: { backgroundColor: '#f3f4f6' },
});
