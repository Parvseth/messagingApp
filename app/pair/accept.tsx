import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useAppStore } from '../../src/store/useAppStore';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { firestore } from '../../src/config/firebase';

export default function AcceptPairScreen() {
  const insets = useSafeAreaInsets();
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const scanHandledRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const { currentUser, setActivePair } = useAppStore();

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scanHandledRef.current || !data) return;
    scanHandledRef.current = true;
    setScanning(false);
    // Parse oneapp://pair/CODE or raw CODE
    const trimmed = data.trim();
    const parts = trimmed.split('/').filter(Boolean);
    const code = (parts[parts.length - 1] || '').toUpperCase();
    setInviteCode(code);
    acceptInvite(code);
  };

  const acceptInvite = async (codeToUse?: string) => {
    const code = (typeof codeToUse === 'string' ? codeToUse : inviteCode).trim().toUpperCase();
    if (!code) {
      Alert.alert('Error', 'Please enter a valid invite code');
      return;
    }

    if (!currentUser) {
      Alert.alert('Error', 'Not authenticated');
      return;
    }

    setLoading(true);
    try {
      const inviteRef = doc(firestore, 'invites', code);
      const inviteSnap = await getDoc(inviteRef);

      if (!inviteSnap.exists()) {
        throw new Error('Invalid or expired invite code');
      }

      const inviteData = inviteSnap.data();
      if (inviteData.creatorUid === currentUser.uid) {
        throw new Error('You cannot pair with your own invite code');
      }

      const pairId = `pair_${Date.now()}_${Math.random().toString(36).substring(7)}`;

      await setDoc(doc(firestore, 'pairs', pairId), {
        participants: [inviteData.creatorUid, currentUser.uid],
        participantNames: {
          [inviteData.creatorUid]: inviteData.creatorName || 'Peer',
          [currentUser.uid]: currentUser.displayName || 'Peer',
        },
        createdAt: serverTimestamp(),
      });

      await updateDoc(inviteRef, {
        acceptedBy: currentUser.uid,
        acceptedByName: currentUser.displayName || 'Peer',
        pairId: pairId,
      });

      setActivePair({
        pairId,
        peerUid: inviteData.creatorUid,
        peerName: inviteData.creatorName,
      });

      setLoading(false);
      router.replace('/(main)');
    } catch (error: any) {
      setLoading(false);
      Alert.alert('Error', error.message || 'Invalid or expired invite code');
    }
  };

  if (scanning) {
    if (!permission) {
      return <View style={styles.container} />;
    }
    if (!permission.granted) {
      return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.permissionContainer}>
            <Text style={styles.permissionIcon}>📷</Text>
            <Text style={styles.permissionTitle}>Camera Permission Needed</Text>
            <Text style={styles.permissionText}>
              We need access to your camera to scan your person&apos;s QR pairing code.
            </Text>
            <TouchableOpacity style={styles.button} onPress={requestPermission}>
              <Text style={styles.buttonText}>Grant Permission</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.backButton} onPress={() => setScanning(false)}>
              <Text style={styles.backButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <View style={styles.container}>
        <CameraView
          style={StyleSheet.absoluteFillObject}
          onBarcodeScanned={loading ? undefined : handleBarcodeScanned}
          barcodeScannerSettings={{
            barcodeTypes: ['qr'],
          }}
        />
        <View style={[styles.scanOverlayTop, { paddingTop: Math.max(insets.top, 20) + 12 }]}>
          <Text style={styles.scanHint}>Align the QR code inside the frame</Text>
        </View>
        <View style={styles.reticleContainer} pointerEvents="none">
          <View style={styles.reticle} />
        </View>
        <View style={[styles.overlay, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}>
          <TouchableOpacity
            style={styles.cancelScanButton}
            onPress={() => setScanning(false)}
            accessibilityRole="button"
            accessibilityLabel="Cancel QR scan"
          >
            <Text style={styles.cancelScanText}>Cancel Scan</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Enter Invite</Text>
            <Text style={styles.subtitle}>Paste the code your person shared with you</Text>
          </View>

          <View style={styles.form}>
            <TouchableOpacity
              style={styles.scanButton}
              onPress={() => {
                scanHandledRef.current = false;
                setScanning(true);
              }}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Scan QR code"
            >
              <Text style={styles.scanButtonText}>📷 Scan QR Code</Text>
            </TouchableOpacity>

            <Text style={styles.orText}>- OR -</Text>

            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="e.g. A3X9P2"
                placeholderTextColor="#555555"
                autoCapitalize="characters"
                autoCorrect={false}
                value={inviteCode}
                onChangeText={setInviteCode}
                editable={!loading}
                accessibilityLabel="Invite code input"
              />
            </View>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => acceptInvite()}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Connect with invite code"
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>Connect</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={styles.backButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 36,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#888888',
  },
  form: {
    gap: 18,
  },
  scanButton: {
    backgroundColor: '#1a1a1a',
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333333',
  },
  scanButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  orText: {
    color: '#666666',
    textAlign: 'center',
    fontWeight: 'bold',
    marginVertical: 4,
  },
  inputContainer: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
    justifyContent: 'center',
  },
  input: {
    color: '#ffffff',
    fontSize: 18,
    textAlign: 'center',
    letterSpacing: 3,
  },
  button: {
    width: '100%',
    backgroundColor: '#008b8b',
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  backButton: {
    width: '100%',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    color: '#888888',
    fontSize: 16,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  permissionIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  permissionTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionText: {
    color: '#888888',
    textAlign: 'center',
    marginBottom: 12,
    fontSize: 15,
    lineHeight: 22,
  },
  scanOverlayTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  scanHint: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  reticleContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reticle: {
    width: 240,
    height: 240,
    borderWidth: 2,
    borderColor: '#008b8b',
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
  overlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  cancelScanButton: {
    backgroundColor: '#1a1a1a',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#333333',
  },
  cancelScanText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
