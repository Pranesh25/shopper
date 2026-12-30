// Cross-platform push notifications setup for Expo SDK 58.
// Safely no-ops on web and simulators; registers Android high-priority channel & Expo push token on devices.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  addNotificationResponseReceivedListener,
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { registerPushToken, unregisterPushToken } from './backend';

const CHANNEL_ID = 'live-requests';
let handlerConfigured = false;
let currentToken: string | null = null;

export function configureNotifications() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/** Registers this phone's Expo push token with Supabase for live dispatch alerts. */
export async function syncPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  configureNotifications();

  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Live Shop Requests',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 200, 250],
        lightColor: '#0c831f',
        sound: 'default',
      });
    }

    if (!Device.isDevice) return null;

    const existing = await getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      // Push token needs an EAS projectId; local/Realtime alerts still work without it.
      return null;
    }

    const token = (await getExpoPushTokenAsync({ projectId })).data;
    if (!token) return null;
    currentToken = token;
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    await registerPushToken(token, platform);
    return token;
  } catch (problem) {
    console.warn('Push registration skipped', problem);
    return null;
  }
}

export async function clearPushToken() {
  if (Platform.OS === 'web' || !currentToken) return;
  const token = currentToken;
  currentToken = null;
  try {
    await unregisterPushToken(token);
  } catch (problem) {
    console.warn('Could not unregister push token', problem);
  }
}

/** Listens for notification taps and deep-links straight to the target screen. */
export function attachNotificationTapListener(): () => void {
  if (Platform.OS === 'web') return () => {};
  const sub = addNotificationResponseReceivedListener((response) => {
    const route = response.notification.request.content.data?.route;
    if (route === '/requests' || route === '/browse') {
      router.push(route);
    }
  });
  return () => sub.remove();
}
