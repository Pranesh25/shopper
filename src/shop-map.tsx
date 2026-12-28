// The map on phones. shop-map.web.tsx stands in for it in a browser.
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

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

const around = (point: Coords, delta: number) => ({
  latitude: point.lat,
  longitude: point.lng,
  latitudeDelta: delta,
  longitudeDelta: delta,
});
const INDIA = { lat: 22.5, lng: 79 };

export function ShopMap({ center, pins, onOpen }: MapProps) {
  const map = useRef<MapView>(null);
  const focus = center ?? pins[0];
  const lat = focus?.lat;
  const lng = focus?.lng;

  const main = pins.find((pin) => pin.route === 'main');
  const mainLat = main?.lat;
  const mainLng = main?.lng;

  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    const far = mainLat !== undefined && mainLng !== undefined && Math.abs(mainLat - lat) + Math.abs(mainLng - lng) > 0.002;
    if (!far) {
      map.current?.animateToRegion(around({ lat, lng }, mainLat === undefined ? 0.024 : 0.007));
      return;
    }
    map.current?.fitToCoordinates(
      [
        { latitude: lat, longitude: lng },
        { latitude: mainLat, longitude: mainLng! },
      ],
      { edgePadding: { top: 90, right: 60, bottom: 70, left: 60 }, animated: true },
    );
  }, [lat, lng, mainLat, mainLng]);

  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialRegion={focus ? around(focus, 0.024) : around(INDIA, 30)}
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
});
