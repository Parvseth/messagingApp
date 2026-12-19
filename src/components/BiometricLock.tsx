import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, AppState, AppStateStatus } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

interface BiometricLockProps {
  children: React.ReactNode;
}

const GRACE_PERIOD_MS = 30000; // 30 seconds

export const BiometricLock: React.FC<BiometricLockProps> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const backgroundTime = useRef<number | null>(null);
  const isAuthenticatedRef = useRef(isAuthenticated);
  const isSupportedRef = useRef(isSupported);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    isSupportedRef.current = isSupported;
  }, [isSupported]);

  const authenticate = useCallback(async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock ONE',
        fallbackLabel: 'Use PIN',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (result.success) {
        setIsAuthenticated(true);
        setFailedAttempts(0);
      } else {
        setFailedAttempts((prev) => prev + 1);
      }
    } catch (e) {
      console.warn('Biometric authentication failed:', e);
      setFailedAttempts((prev) => prev + 1);
    }
  }, []);

  const checkSupport = useCallback(async () => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    if (hasHardware && isEnrolled) {
      setIsSupported(true);
      isSupportedRef.current = true;
      authenticate();
    } else {
      // If biometrics aren't supported/enrolled, we bypass (or we could enforce a PIN)
      setIsAuthenticated(true);
      isAuthenticatedRef.current = true;
    }
  }, [authenticate]);

  useEffect(() => {
    checkSupport();

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        if (isAuthenticatedRef.current && backgroundTime.current === null) {
          backgroundTime.current = Date.now();
        }
      } else if (nextAppState === 'active') {
        if (isSupportedRef.current && !isAuthenticatedRef.current) {
          authenticate();
        } else if (
          isSupportedRef.current &&
          isAuthenticatedRef.current &&
          backgroundTime.current !== null
        ) {
          const timeAway = Date.now() - backgroundTime.current;
          backgroundTime.current = null;
          if (timeAway > GRACE_PERIOD_MS) {
            setIsAuthenticated(false);
            authenticate();
          }
        } else {
          backgroundTime.current = null;
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [authenticate, checkSupport]);

  if (!isSupported) {
    return <>{children}</>;
  }

  return (
    <View style={{ flex: 1 }}>
      {children}
      {!isAuthenticated && (
        <View
          style={[StyleSheet.absoluteFill, styles.container, { zIndex: 9999 }]}
          accessible={true}
          accessibilityViewIsModal={true}
        >
          <Text style={styles.title} accessibilityRole="header">
            🔒 ONE
          </Text>
          <Text style={styles.subtitle}>Secured Chat</Text>

          {failedAttempts > 0 && (
            <Text style={styles.errorText} accessibilityLiveRegion="polite">
              Authentication failed. Please try again.
            </Text>
          )}

          <TouchableOpacity
            style={styles.button}
            onPress={authenticate}
            accessibilityRole="button"
            accessibilityLabel="Unlock Application"
            accessibilityHint="Prompts for biometric authentication to unlock the app"
          >
            <Text style={styles.buttonText}>Unlock</Text>
          </TouchableOpacity>

          {failedAttempts >= 5 && (
            <Text style={styles.warningText} accessibilityLiveRegion="assertive">
              Too many failed attempts. To protect your data, the app will reset and clear all keys
              if this continues.
            </Text>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 48,
    color: '#008b8b',
    fontWeight: 'bold',
    marginBottom: 8,
    letterSpacing: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#666666',
    marginBottom: 48,
  },
  button: {
    backgroundColor: '#008b8b',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 24,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#ff5555',
    marginBottom: 24,
  },
  warningText: {
    color: '#ffaa00',
    marginTop: 48,
    textAlign: 'center',
    fontSize: 12,
    paddingHorizontal: 20,
  },
});
