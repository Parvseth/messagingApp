import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Share,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { useAppStore } from '../../src/store/useAppStore';
import { doc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { firestore } from '../../src/config/firebase';

export default function GeneratePairScreen() {
  const [inviteCode, setInviteCode] = useState<string>('');
  const { currentUser, setActivePair } = useAppStore();

  useFocusEffect(
    useCallback(() => {
      const generateAndStoreCode = async () => {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        setInviteCode(code);

        if (currentUser?.uid) {
          try {
            await setDoc(doc(firestore, 'invites', code), {
              creatorUid: currentUser.uid,
              creatorName: currentUser.displayName || 'Someone',
              createdAt: serverTimestamp(),
            });
          } catch (e) {
            console.error('Failed to store invite code', e);
          }
        }
      };
      generateAndStoreCode();
    }, [currentUser])
  );

  useEffect(() => {
    if (!inviteCode) return;
    const unsubscribe = onSnapshot(doc(firestore, 'invites', inviteCode), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.acceptedBy && data.pairId) {
          setActivePair({
            pairId: data.pairId,
            peerUid: data.acceptedBy,
            peerName: data.acceptedByName || 'Peer',
          });
          router.replace('/(main)');
        }
      }
    });
    return () => unsubscribe();
  }, [inviteCode, setActivePair]);

  const inviteLink = inviteCode ? `oneapp://pair/${inviteCode}` : '';

  const shareInvite = async () => {
    if (!inviteCode) return;
    try {
      await Share.share({
        message: `Let's connect on ONE. My secure pairing code is: ${inviteCode}\nOr use link: ${inviteLink}`,
      });
    } catch (error) {
      console.error(error);
    }
  };

  const skipForNow = () => {
    router.push('/pair/accept');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerTextContainer}>
              <Text style={styles.title}>Pairing</Text>
              <Text style={styles.subtitle}>Invite your person to connect</Text>
            </View>
            <TouchableOpacity
              style={styles.scanHeaderButton}
              onPress={() => router.push('/pair/accept')}
              accessibilityRole="button"
              accessibilityLabel="Scan QR code"
            >
              <Text style={styles.scanHeaderText}>📷 Scan</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Share your QR Code</Text>
          <View style={styles.qrContainer}>
            {inviteLink ? (
              <QRCode value={inviteLink} size={200} color="#ffffff" backgroundColor="transparent" />
            ) : (
              <View style={styles.qrPlaceholder}>
                <ActivityIndicator color="#008b8b" size="large" />
              </View>
            )}
          </View>
          {inviteCode ? (
            <View style={styles.codeBadge}>
              <Text style={styles.codeLabel}>INVITE CODE</Text>
              <Text style={styles.codeValue}>{inviteCode}</Text>
            </View>
          ) : null}
          <Text style={styles.cardDesc}>
            Have your person scan this code using their phone&apos;s camera or enter the code above.
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.button, !inviteCode && styles.buttonDisabled]}
          onPress={shareInvite}
          disabled={!inviteCode}
          accessibilityRole="button"
          accessibilityLabel="Share invite link"
        >
          <Text style={styles.buttonText}>Share Invite Link</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.buttonSecondary}
          onPress={skipForNow}
          accessibilityRole="button"
          accessibilityLabel="Enter an invite code instead"
        >
          <Text style={styles.buttonTextSecondary}>Enter an Invite Code Instead</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 28,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  headerTextContainer: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  scanHeaderButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#1a1a1a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333333',
  },
  scanHeaderText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 16,
    color: '#888888',
  },
  card: {
    backgroundColor: '#121212',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#333333',
  },
  cardTitle: {
    fontSize: 18,
    color: '#ffffff',
    fontWeight: '600',
    marginBottom: 20,
  },
  qrContainer: {
    padding: 16,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    marginBottom: 20,
  },
  qrPlaceholder: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeBadge: {
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#008b8b',
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 16,
  },
  codeLabel: {
    color: '#888888',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  codeValue: {
    color: '#00ffff',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 4,
  },
  cardDesc: {
    fontSize: 14,
    color: '#888888',
    textAlign: 'center',
    lineHeight: 20,
  },
  button: {
    backgroundColor: '#008b8b',
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonSecondary: {
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333333',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  buttonTextSecondary: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },
});
