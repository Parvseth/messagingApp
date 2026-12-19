import React, { useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAppStore } from '../../src/store/useAppStore';
import { auth } from '../../src/config/firebase';
import { signInAnonymously } from 'firebase/auth';

export default function PhoneLoginScreen() {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const requestOTP = async () => {
    if (!phoneNumber.trim()) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    setLoading(true);
    try {
      // MOCK until Firebase Phone Auth reCAPTCHA / native config is connected
      setTimeout(() => {
        setVerificationId('mock-id');
        setLoading(false);
      }, 1000);
    } catch (error: any) {
      setLoading(false);
      Alert.alert('Error', error.message);
    }
  };

  const verifyOTP = async () => {
    if (!verificationCode.trim()) {
      Alert.alert('Error', 'Please enter the verification code');
      return;
    }

    setLoading(true);
    try {
      const userCredential = await signInAnonymously(auth);

      const { setCurrentUser } = useAppStore.getState();
      setCurrentUser({ uid: userCredential.user.uid });

      setLoading(false);
      router.replace('/create-profile');
    } catch (error: any) {
      setLoading(false);
      Alert.alert('Error', error.message);
    }
  };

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
            <Text style={styles.title}>{verificationId ? 'Verify Code' : 'Your Phone'}</Text>
            <Text style={styles.subtitle}>
              {verificationId
                ? `Enter the code sent to +${phoneNumber.trim()}`
                : 'Enter your phone number to get started'}
            </Text>
          </View>

          <View style={styles.form}>
            {!verificationId ? (
              <View style={styles.inputContainer}>
                <Text style={styles.prefix}>+</Text>
                <TextInput
                  style={styles.input}
                  placeholder="1 234 567 8900"
                  placeholderTextColor="#555555"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  editable={!loading}
                />
              </View>
            ) : (
              <View style={styles.inputContainer}>
                <TextInput
                  style={[styles.input, styles.codeInput]}
                  placeholder="123456"
                  placeholderTextColor="#555555"
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  value={verificationCode}
                  onChangeText={setVerificationCode}
                  maxLength={6}
                  editable={!loading}
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={verificationId ? verifyOTP : requestOTP}
              disabled={loading}
              accessibilityRole="button"
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>{verificationId ? 'Verify' : 'Continue'}</Text>
              )}
            </TouchableOpacity>

            {verificationId && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => {
                  setVerificationId(null);
                  setVerificationCode('');
                }}
                disabled={loading}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Change Phone Number</Text>
              </TouchableOpacity>
            )}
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
    marginBottom: 40,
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
    lineHeight: 22,
  },
  form: {
    gap: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
  },
  prefix: {
    color: '#ffffff',
    fontSize: 18,
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#ffffff',
    fontSize: 18,
  },
  codeInput: {
    textAlign: 'center',
    letterSpacing: 8,
  },
  button: {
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
  secondaryButton: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#888888',
    fontSize: 15,
  },
});
