import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStore } from './store';
import { colors, Failure, styles } from './ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const MAX_SECONDS = 30;

/** Records a short voice message (up to 30s) and lets the user play/remove it. */
export function VoiceNoteControl({
  uri,
  seconds,
  onChange,
}: {
  uri?: string;
  seconds?: number;
  onChange: (next: { uri?: string; seconds?: number }) => void;
}) {
  const { t } = useStore();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer(uri ?? null);
  const status = useAudioPlayerStatus(player);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= MAX_SECONDS) {
          void (async () => {
            try {
              await recorder.stop();
              setRecording(false);
              onChange({ uri: recorder.uri ?? undefined, seconds: MAX_SECONDS });
            } catch (problem) {
              console.warn('Could not auto-stop voice note', problem);
              setRecording(false);
            }
          })();
          return MAX_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [recording, recorder, onChange]);

  const start = async () => {
    setError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError(t('errMicPermission'));
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setElapsed(0);
      setRecording(true);
    } catch (problem) {
      console.warn('Could not start voice recording', problem);
      setError(t('errMicPermission'));
    }
  };

  const stop = async () => {
    try {
      await recorder.stop();
      setRecording(false);
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      onChange({ uri: recorder.uri ?? undefined, seconds: Math.max(1, elapsed) });
    } catch (problem) {
      console.warn('Could not stop voice recording', problem);
      setRecording(false);
    }
  };

  const togglePlay = () => {
    if (!uri) return;
    if (status.playing) {
      player.pause();
    } else {
      if (status.duration && status.currentTime >= status.duration - 0.1) {
        void player.seekTo(0);
      }
      player.play();
    }
  };

  return (
    <View style={own.wrap}>
      {uri && !recording ? (
        <View style={own.playerRow}>
          <Pressable
            accessibilityRole="button"
            onPress={togglePlay}
            style={({ pressed }) => [own.playBtn, pressed && styles.pressed]}
          >
            <Ionicons name={status.playing ? 'pause' : 'play'} size={16} color="#fff" />
            <Text style={own.playText}>
              {t(status.playing ? 'pauseVoice' : 'playVoice')}
            </Text>
          </Pressable>
          <Text style={own.savedMeta}>{t('voiceSaved', { s: seconds ?? 1 })}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('removePhoto')}
            onPress={() => {
              player.pause();
              onChange({ uri: undefined, seconds: undefined });
            }}
            style={({ pressed }) => [own.trashBtn, pressed && styles.pressed]}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
          </Pressable>
        </View>
      ) : recording ? (
        <Pressable
          accessibilityRole="button"
          onPress={stop}
          style={({ pressed }) => [own.stopBtn, pressed && styles.pressed]}
        >
          <View style={own.recDot} />
          <Text style={own.stopText}>{`${t('stopRecording')} · 0:${String(elapsed).padStart(2, '0')}`}</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={start}
          style={({ pressed }) => [own.recBtn, pressed && styles.pressed]}
        >
          <Ionicons name="mic-outline" size={18} color={OBSIDIAN} />
          <Text style={own.recText}>{t('recordVoice')}</Text>
        </Pressable>
      )}
      <Failure>{error}</Failure>
    </View>
  );
}

const own = StyleSheet.create({
  wrap: { gap: 6 },
  recBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: OBSIDIAN,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  recText: { fontSize: 14, fontWeight: '800', color: OBSIDIAN },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#b91c1c',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#fecaca' },
  stopText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 8,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GREEN,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  playText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  savedMeta: { flex: 1, fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
