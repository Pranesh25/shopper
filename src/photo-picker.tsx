import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PhotoSource } from './media';
import { useStore } from './store';
import { colors, styles } from './ui';

const OBSIDIAN = '#111827';

/** Clean bottom-sheet picker letting users either take a photo or choose from files/gallery. */
export function UploadSourceModal({
  visible,
  onSelect,
  onClose,
}: {
  visible: boolean;
  onSelect: (source: PhotoSource) => void;
  onClose: () => void;
}) {
  const { t } = useStore();
  const { bottom } = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={own.backdrop}>
        <Pressable style={own.dismiss} onPress={onClose} />
        <View style={[own.sheet, { paddingBottom: Math.max(20, bottom) }]}>
          <View style={own.handle} />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onClose();
              onSelect('camera');
            }}
            style={({ pressed }) => [own.option, pressed && styles.pressed]}
          >
            <View style={own.iconWrap}>
              <Ionicons name="camera" size={20} color={OBSIDIAN} />
            </View>
            <Text style={own.optionText}>{t('takePhoto')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onClose();
              onSelect('library');
            }}
            style={({ pressed }) => [own.option, pressed && styles.pressed]}
          >
            <View style={own.iconWrap}>
              <Ionicons name="document-attach-outline" size={20} color={OBSIDIAN} />
            </View>
            <Text style={own.optionText}>{t('chooseFromFile')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [own.cancelBtn, pressed && styles.pressed]}
          >
            <Text style={own.cancelText}>{t('cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const own = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.48)',
    justifyContent: 'flex-end',
  },
  dismiss: { flex: 1 },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
    marginBottom: 4,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  optionText: { fontSize: 16, fontWeight: '700', color: OBSIDIAN },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#f3f4f6',
  },
  cancelText: { fontSize: 15, fontWeight: '800', color: '#4b5563' },
});
