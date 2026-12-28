import * as Location from 'expo-location';

export type Coords = { lat: number; lng: number };

export type ResolvedAddress = Coords & {
  country: string;
  state: string;
  city: string;
  area: string;
  pincode: string;
};

/** Asks for permission if needed, then reads where the phone is now. */
export async function currentPosition(): Promise<Coords> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission was not given');
  // Finding the position can stall indoors, so give up after a while.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Location took too long')), 15000);
  });
  try {
    const position = await Promise.race([Location.getCurrentPositionAsync({}), tooSlow]);
    return { lat: position.coords.latitude, lng: position.coords.longitude };
  } finally {
    clearTimeout(timer);
  }
}

/** Reads GPS coordinates and reverse-geocodes country, state, city, area, and PIN code. */
export async function currentAddressDetails(): Promise<ResolvedAddress> {
  const coords = await currentPosition();
  try {
    const list = await Location.reverseGeocodeAsync({
      latitude: coords.lat,
      longitude: coords.lng,
    });
    const place = list[0];
    return {
      ...coords,
      country: place?.country ?? '',
      state: place?.region ?? '',
      city: place?.city ?? place?.subregion ?? '',
      area: place?.district ?? place?.name ?? place?.street ?? '',
      pincode: place?.postalCode ?? '',
    };
  } catch (problem) {
    console.warn('Reverse geocoding unavailable', problem);
    return { ...coords, country: '', state: '', city: '', area: '', pincode: '' };
  }
}
