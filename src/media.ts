import * as ImagePicker from 'expo-image-picker';

import { uploadShopMedia } from './backend';

export type PhotoSource = 'camera' | 'library';

export type LocalPhoto = { previewUri: string; base64: string; mime: string };

/** Picks a photo from camera/gallery locally without uploading yet (useful before a shop ID exists). */
export async function pickLocalPhoto(
  kind: 'logo' | 'banner' | 'item',
  source: PhotoSource = 'library',
): Promise<LocalPhoto | null> {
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

  const asset = result.assets?.[0];
  if (result.canceled || !asset?.base64) return null;
  const mime = asset.mimeType ?? 'image/jpeg';
  return {
    previewUri: `data:${mime};base64,${asset.base64}`,
    base64: asset.base64,
    mime,
  };
}

/** Opens the camera or file/photo library and returns an uploaded URL (or inline data URI fallback). */
export async function pickAndUploadPhoto(
  shopId: string,
  kind: 'logo' | 'banner' | 'item',
  source: PhotoSource = 'library',
): Promise<string | null> {
  const picked = await pickLocalPhoto(kind, source);
  if (!picked) return null;
  return uploadShopMedia(shopId, kind, picked.base64, picked.mime);
}
