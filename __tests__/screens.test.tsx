import React from 'react';
import { render, fireEvent, screen, waitFor, act } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';
import SettingsScreen from '../app/(main)/settings';
import VaultScreen from '../app/(main)/vault';
import WelcomeScreen from '../app/(auth)/welcome';
import PhoneLoginScreen from '../app/(auth)/phone-login';
import CreateProfileScreen from '../app/(auth)/create-profile';
import { BiometricLock } from '../src/components/BiometricLock';
import { useAppStore } from '../src/store/useAppStore';
import { router } from 'expo-router';
import { setDoc } from 'firebase/firestore';
import * as LocalAuthentication from 'expo-local-authentication';

jest.mock('../src/config/firebase', () => ({
  firestore: {},
  auth: {},
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(() => Promise.resolve({ canceled: true, assets: [] })),
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(() => Promise.resolve(false)),
  isEnrolledAsync: jest.fn(() => Promise.resolve(false)),
  authenticateAsync: jest.fn(() => Promise.resolve({ success: true })),
}));

describe('Secondary Screens & Auth Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useAppStore.setState({
      currentUser: { uid: 'u1', displayName: 'Alice' },
      activePair: { pairId: 'p1', peerUid: 'u2', peerName: 'Bob' },
    });
  });

  it('WelcomeScreen renders key features and navigates to phone-login', async () => {
    await render(<WelcomeScreen />);

    expect(screen.getByText('ONE')).toBeTruthy();
    expect(screen.getByText('Zero Noise')).toBeTruthy();
    expect(screen.getByText('End-to-End Encrypted')).toBeTruthy();
    expect(screen.getByText('Simple Pairing')).toBeTruthy();

    await fireEvent.press(screen.getByText('Get Started'));
    expect(router.push).toHaveBeenCalledWith('/phone-login');
  });

  it('PhoneLoginScreen validates empty phone and supports OTP flow + change number', async () => {
    jest.useFakeTimers();
    try {
      await render(<PhoneLoginScreen />);

      await fireEvent.press(screen.getByText('Continue'));
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Please enter a valid phone number');

      await fireEvent.changeText(screen.getByPlaceholderText('1 234 567 8900'), '15551234567');
      await fireEvent.press(screen.getByText('Continue'));

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(await screen.findByText('Verify Code')).toBeTruthy();

      await fireEvent.press(screen.getByText('Change Phone Number'));
      expect(await screen.findByText('Your Phone')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('CreateProfileScreen validates empty display name and saves profile to Firestore', async () => {
    await render(<CreateProfileScreen />);

    await fireEvent.press(screen.getByText('Complete Setup'));
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Please enter a display name');

    await fireEvent.changeText(screen.getByPlaceholderText('Display Name'), 'Alice Updated');
    await fireEvent.press(screen.getByText('Complete Setup'));

    await waitFor(() => {
      expect(setDoc).toHaveBeenCalled();
      expect(useAppStore.getState().currentUser?.displayName).toBe('Alice Updated');
      expect(router.replace).toHaveBeenCalledWith('/pair/generate');
    });
  });

  it('SettingsScreen toggles switches, shows info alerts, and supports unpair', async () => {
    await render(<SettingsScreen />);

    expect(screen.getByText('Settings')).toBeTruthy();
    const batchedSwitch = screen.getByLabelText('Toggle batched notifications');
    expect(batchedSwitch.props.value).toBe(true);
    await fireEvent(batchedSwitch, 'valueChange', false);
    expect(screen.getByLabelText('Toggle batched notifications').props.value).toBe(false);

    await fireEvent.press(screen.getByText('Unpair'));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Unpair',
      expect.any(String),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel' }),
        expect.objectContaining({ text: 'Unpair', style: 'destructive' }),
      ])
    );

    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
    const confirmButton = buttons.find((b: any) => b.text === 'Unpair');
    await act(async () => {
      confirmButton.onPress();
    });

    expect(useAppStore.getState().activePair).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/pair/generate');
  });

  it('VaultScreen switches tabs, toggles, adds, and deletes to-do items', async () => {
    await render(<VaultScreen />);

    expect(screen.getByText('THE VAULT')).toBeTruthy();
    await fireEvent.press(screen.getByText('To-Do'));

    expect(await screen.findByText('Groceries (Milk, Eggs, Bread)')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Add to-do item'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('What needs to get done?'),
      'Buy coffee'
    );
    await fireEvent.press(screen.getByText('Add'));

    expect(await screen.findByText('Buy coffee')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Delete Buy coffee'));
    expect(screen.queryByText('Buy coffee')).toBeNull();
  });

  it('BiometricLock bypasses lock when hardware is unavailable and locks when enrolled', async () => {
    await render(
      <BiometricLock>
        <Text>Protected Chat</Text>
      </BiometricLock>
    );
    expect(screen.getByText('Protected Chat')).toBeTruthy();

    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({ success: false });

    await render(
      <BiometricLock>
        <Text>Secret View</Text>
      </BiometricLock>
    );

    expect(await screen.findByText('Unlock')).toBeTruthy();
    expect(await screen.findByText('Authentication failed. Please try again.')).toBeTruthy();
  });
});
