import React from 'react';
import { View, Image, StyleSheet, TouchableOpacity, Text, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface ImageViewerProps {
  visible: boolean;
  imageUri: string | null;
  onClose: () => void;
  onSave?: () => void;
  onShare?: () => void;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({
  visible,
  imageUri,
  onClose,
  onSave,
  onShare,
}) => {
  const insets = useSafeAreaInsets();

  if (!imageUri) return null;

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
          >
            <Text style={styles.icon}>✕</Text>
          </TouchableOpacity>
          <View style={styles.actions}>
            {onShare && (
              <TouchableOpacity
                onPress={onShare}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Share image"
              >
                <Text style={styles.icon}>📤</Text>
              </TouchableOpacity>
            )}
            {onSave && (
              <TouchableOpacity
                onPress={onSave}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Save image"
              >
                <Text style={styles.icon}>📥</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  icon: {
    color: '#ffffff',
    fontSize: 20,
  },
  image: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
