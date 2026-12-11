import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '../theme';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { colors, memoryGalleryColors: gallery, typography: typo, radius } = useAppTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: gallery.surface,
              borderColor: gallery.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          <View
            style={[
              styles.icon,
              {
                backgroundColor: destructive ? colors.errorContainer : gallery.banner,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={destructive ? 'trash-can-outline' : 'help-circle-outline'}
              size={28}
              color={destructive ? colors.error : gallery.bannerText}
            />
          </View>
          <Text style={[typo.titleLarge, { color: gallery.text, textAlign: 'center' }]}>
            {title}
          </Text>
          <Text
            style={[
              typo.bodyMedium,
              {
                color: gallery.textSecondary,
                textAlign: 'center',
                marginTop: 8,
              },
            ]}
          >
            {message}
          </Text>
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              style={[styles.button, { borderColor: gallery.border }]}
            >
              <Text style={[typo.labelLarge, { color: gallery.text }]}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              style={[
                styles.button,
                {
                  backgroundColor: destructive ? colors.error : gallery.accent,
                  borderColor: destructive ? colors.error : gallery.accent,
                },
              ]}
            >
              <Text
                style={[
                  typo.labelLarge,
                  { color: destructive ? colors.onPrimary : gallery.accentText },
                ]}
              >
                {confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    padding: 24,
    borderWidth: 1,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  actions: {
    marginTop: 24,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  button: {
    minHeight: 46,
    flexGrow: 1,
    flexBasis: 120,
    minWidth: 0,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
