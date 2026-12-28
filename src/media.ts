import * as ImagePicker from 'expo-image-picker';

import { uploadShopMedia } from './backend';

export type PhotoSource = 'camera' | 'library';

/** Opens the camera or file/photo library and returns an uploaded URL (or inline data URI fallback). */
export async function pickAndUploadPhoto(
  shopId: string,
  kind: 'logo' | 'banner' | 'item',
  source: PhotoSource = 'library',
): Promise<string | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const aspect: [number, number] = kind === 'banner' ? [16, 9] : [1, 1];
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.7,
    base64: true,
  };

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);

  const base64 = result.assets?.[0]?.base64;
  if (result.canceled || !base64) return null;
  return uploadShopMedia(shopId, kind, base64, result.assets[0].mimeType ?? undefined);
}
