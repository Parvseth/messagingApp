import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface AttachmentSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelectOption: (option: string) => void;
}

export const AttachmentSheet: React.FC<AttachmentSheetProps> = ({
  visible,
  onClose,
  onSelectOption,
}) => {
  const insets = useSafeAreaInsets();
  const options = [
    { id: 'camera', icon: '📷', label: 'Camera' },
    { id: 'gallery', icon: '🖼️', label: 'Gallery' },
    { id: 'document', icon: '📄', label: 'Document' },
    { id: 'contact', icon: '👤', label: 'Contact' },
    { id: 'location', icon: '📍', label: 'Location' },
    { id: 'event', icon: '📅', label: 'Event' },
    { id: 'ping', icon: '🚨', label: 'Ping' },
    { id: 'capsule', icon: '⏳', label: 'Capsule' },
  ];

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close attachment menu"
        />
        <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.headerSpacer} />
            <Text style={styles.title}>Attach</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.closeIcon}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.grid}>
            {options.map((option) => (
              <TouchableOpacity
                key={option.id}
                style={styles.option}
                accessibilityRole="button"
                accessibilityLabel={`Attach ${option.label}`}
                onPress={() => {
                  onClose();
                  onSelectOption(option.id);
                }}
              >
                <View style={styles.iconContainer}>
                  <Text style={styles.icon}>{option.icon}</Text>
                </View>
                <Text style={styles.label} numberOfLines={1}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheetContent: {
    backgroundColor: '#121212',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '80%',
    borderTopWidth: 1,
    borderColor: '#242424',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: '#555555',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerSpacer: {
    width: 36,
    height: 36,
  },
  title: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#1e1e1e',
  },
  closeIcon: {
    color: '#aaaaaa',
    fontSize: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  option: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#1a1a1a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#333333',
  },
  icon: {
    fontSize: 24,
  },
  label: {
    color: '#cccccc',
    fontSize: 12,
    textAlign: 'center',
  },
});
