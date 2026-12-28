import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { discountPercent } from '../brand';
import { newId, toNumber } from '../logic';
import { PhotoSource, pickAndUploadPhoto } from '../media';
import { UploadSourceModal } from '../photo-picker';
import { useShop } from '../store';
import { templates } from '../templates';
import { Button, Card, Chips, colors, DeleteButton, Failure, Field, Muted, Screen, styles } from '../ui';

export default function ItemForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t, data, hasShop, update } = useShop();
  const existing = data?.items.find((item) => item.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [mrp, setMrp] = useState(existing?.mrp !== undefined ? String(existing.mrp) : '');
  const [stock, setStock] = useState(existing?.stock !== undefined ? String(existing.stock) : '');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [imageUrl, setImageUrl] = useState(existing?.imageUrl ?? '');
  const [featured, setFeatured] = useState(!!existing?.featured);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState('');
  if (!hasShop) return null;
  const { hasStock, sellsServices } = templates[data.shop.type];

  const close = () => (router.canGoBack() ? router.back() : router.replace('/items'));

  const handlePick = async (source: PhotoSource) => {
    setUploading(true);
    try {
      const url = await pickAndUploadPhoto(data.shop.id ?? 'local', 'item', source);
      if (url) setImageUrl(url);
    } finally {
      setUploading(false);
    }
  };

  const priceNum = toNumber(price);
  const mrpNum = mrp.trim() === '' ? undefined : toNumber(mrp);
  const off = !Number.isNaN(priceNum) && mrpNum && !Number.isNaN(mrpNum) ? discountPercent(priceNum, mrpNum) : 0;

  const save = () => {
    const value = toNumber(price);
    const mrpValue = mrp.trim() === '' ? undefined : toNumber(mrp);
    // Stock may already be negative if more was sold than recorded.
    const left = stock.trim() === '' ? undefined : Number(stock);
    if (!name.trim() || !(value >= 0) || Number.isNaN(left) || (mrpValue !== undefined && Number.isNaN(mrpValue))) {
      return setError(t('errItem'));
    }
    const item = {
      id: existing?.id ?? newId(),
      name: name.trim(),
      price: value,
      mrp: mrpValue,
      stock: hasStock ? left : undefined,
      brand: brand.trim(),
      category: category.trim(),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
      featured,
    };
    update((d) => ({
      ...d,
      items: existing ? d.items.map((i) => (i.id === item.id ? item : i)) : [...d.items, item],
    }));
    close();
  };

  return (
    <View style={styles.flex}>
      <Screen>
      <Stack.Screen options={{ title: existing?.name ?? t(sellsServices ? 'services' : 'items') }} />
      <Card>
        <Text style={styles.label}>{t('productPhoto')}</Text>
        <View style={own.photoFrame}>
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={own.preview} resizeMode="cover" />
          ) : (
            <View style={[own.preview, own.photoPlaceholder]}>
              <Ionicons name="image-outline" size={34} color={colors.muted} />
              <Muted>{t('tapCameraPhoto')}</Muted>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('pickPhoto')}
            disabled={uploading}
            onPress={() => setPickerOpen(true)}
            style={({ pressed }) => [own.cameraBtn, pressed && styles.pressed]}
          >
            <Ionicons name="camera" size={18} color="#fff" />
            <Text style={own.cameraBtnText}>{uploading ? t('wait') : t('pickPhoto')}</Text>
          </Pressable>
          {!!imageUrl && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('removePhoto')}
              onPress={() => setImageUrl('')}
              style={({ pressed }) => [own.removeBtn, pressed && styles.pressed]}
            >
              <Ionicons name="trash-outline" size={16} color="#fff" />
            </Pressable>
          )}
        </View>
      </Card>

      <Field label={t('itemName')} value={name} onChangeText={setName} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Field label={t('price')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
        </View>
        <View style={styles.flex}>
          <Field label={t('mrp')} value={mrp} onChangeText={setMrp} keyboardType="decimal-pad" />
        </View>
      </View>
      {off > 0 && <Muted>{t('offBadge', { n: off })}</Muted>}
      {hasStock && <Field label={t('stock')} value={stock} onChangeText={setStock} keyboardType="decimal-pad" />}
      <Field label={t('brand')} value={brand} onChangeText={setBrand} placeholder="e.g. Amul, Nike, Own Brand" />
      <Field label={t('category')} value={category} onChangeText={setCategory} placeholder="e.g. New Arrivals, Snacks, Haircare" />
      <Field label={t('description')} value={description} onChangeText={setDescription} multiline />

      <Text style={styles.label}>{t('featured')}</Text>
      <Chips
        options={[
          { value: 'yes', label: t('yes') },
          { value: 'no', label: t('no') },
        ]}
        value={featured ? 'yes' : 'no'}
        onChange={(value) => setFeatured(value === 'yes')}
      />

      <Failure>{error}</Failure>
      <Button label={t('save')} onPress={save} />
      {existing && (
        <DeleteButton
          onConfirm={() => {
            update((d) => ({ ...d, items: d.items.filter((i) => i.id !== existing.id) }));
            close();
          }}
        />
      )}
      </Screen>
      <UploadSourceModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handlePick}
      />
    </View>
  );
}

const own = StyleSheet.create({
  photoFrame: { position: 'relative', borderRadius: 14, overflow: 'hidden' },
  preview: {
    width: '100%',
    height: 180,
    borderRadius: 14,
    backgroundColor: colors.bg,
  },
  photoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cameraBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(17,24,39,0.88)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  cameraBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  removeBtn: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(180,35,24,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
