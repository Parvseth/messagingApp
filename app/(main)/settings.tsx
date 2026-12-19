import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAppStore } from '../../src/store/useAppStore';

export default function SettingsScreen() {
  const { currentUser, activePair, setActivePair } = useAppStore();
  const [batchedNotifications, setBatchedNotifications] = useState(true);
  const [emergencyOverride, setEmergencyOverride] = useState(true);

  const handleProfilePress = () => {
    Alert.alert(
      'Profile',
      `Display Name: ${currentUser?.displayName || 'Not set'}\nUser ID: ${currentUser?.uid || 'Unknown'}`
    );
  };

  const handlePrivacyPress = () => {
    Alert.alert(
      'Privacy',
      'Screenshots and screen recording are blocked at the OS level. Messages are stored locally on your device.'
    );
  };

  const handleEncryptionKeysPress = () => {
    Alert.alert(
      'Encryption Keys',
      `Paired With: ${activePair?.peerName || 'Not paired'}\nAlgorithm: Curve25519 Double Ratchet (TweetNaCl)`
    );
  };

  const handleUnpair = () => {
    Alert.alert(
      'Unpair',
      'Are you sure you want to disconnect from your paired person? You will need a new invite code to reconnect.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unpair',
          style: 'destructive',
          onPress: () => {
            setActivePair(null);
            router.replace('/pair/generate');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.closeButton}
          accessibilityRole="button"
          accessibilityLabel="Close settings"
        >
          <Text style={styles.closeIcon}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <TouchableOpacity
            style={styles.item}
            onPress={handleProfilePress}
            accessibilityRole="button"
          >
            <Text style={styles.itemText}>Profile</Text>
            <Text style={styles.itemSubtext}>{currentUser?.displayName || 'Tap to view'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.item}
            onPress={handlePrivacyPress}
            accessibilityRole="button"
          >
            <Text style={styles.itemText}>Privacy</Text>
            <Text style={styles.itemSubtext}>Screen capture protection enabled</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security</Text>
          <TouchableOpacity
            style={styles.item}
            onPress={handleEncryptionKeysPress}
            accessibilityRole="button"
          >
            <Text style={styles.itemText}>Encryption Keys</Text>
            <Text style={styles.itemSubtext}>Double Ratchet • E2EE verified</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Attention Management</Text>
          <View style={styles.toggleItem}>
            <View style={styles.toggleTextContainer}>
              <Text style={styles.itemText}>Batched Notifications</Text>
              <Text style={styles.itemSubtext}>Only deliver alerts at 9 AM, 1 PM, and 6 PM.</Text>
            </View>
            <Switch
              value={batchedNotifications}
              onValueChange={setBatchedNotifications}
              trackColor={{ false: '#333333', true: '#008b8b' }}
              thumbColor="#ffffff"
              accessibilityLabel="Toggle batched notifications"
            />
          </View>
          <View style={styles.toggleItem}>
            <View style={styles.toggleTextContainer}>
              <Text style={styles.itemText}>Allow Emergency Override</Text>
              <Text style={styles.itemSubtext}>
                Let your partner ping you instantly bypassing batches.
              </Text>
            </View>
            <Switch
              value={emergencyOverride}
              onValueChange={setEmergencyOverride}
              trackColor={{ false: '#333333', true: '#008b8b' }}
              thumbColor="#ffffff"
              accessibilityLabel="Toggle emergency override"
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, styles.dangerTitle]}>Danger Zone</Text>
          <TouchableOpacity
            style={styles.dangerItem}
            onPress={handleUnpair}
            accessibilityRole="button"
            accessibilityLabel="Unpair from current partner"
          >
            <Text style={[styles.itemText, styles.dangerText]}>Unpair</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
  },
  closeIcon: {
    color: '#ffffff',
    fontSize: 18,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  section: {
    marginTop: 24,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    color: '#888888',
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },
  dangerTitle: {
    color: '#ff5555',
  },
  item: {
    backgroundColor: '#121212',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1f1f1f',
  },
  toggleItem: {
    backgroundColor: '#121212',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1f1f1f',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleTextContainer: {
    flex: 1,
    marginRight: 16,
  },
  itemText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },
  itemSubtext: {
    color: '#777777',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  dangerItem: {
    backgroundColor: '#1a0e0e',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3a1a1a',
  },
  dangerText: {
    color: '#ff5555',
  },
});
