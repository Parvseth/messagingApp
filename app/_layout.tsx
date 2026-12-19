import 'react-native-get-random-values';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as ScreenCapture from 'expo-screen-capture';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BiometricLock } from '../src/components/BiometricLock';
import { registerBackgroundTasks } from '../src/services/backgroundTasks';

import { MessageService } from '../src/services/messageService';

// Ensure background tasks are registered globally
registerBackgroundTasks();

export default function RootLayout() {
  useEffect(() => {
    // OS-level screenshot and screen recording protection
    ScreenCapture.preventScreenCaptureAsync();

    // Start listening for network connection to automatically retry pending outbox
    MessageService.startNetworkListener();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BiometricLock>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(main)" />
            <Stack.Screen name="pair" />
          </Stack>
        </SafeAreaProvider>
      </BiometricLock>
    </GestureHandlerRootView>
  );
}
