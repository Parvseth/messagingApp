import React from 'react';
import { render, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import AcceptPairScreen from '../app/pair/accept';
import { useAppStore } from '../src/store/useAppStore';
import { getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { router } from 'expo-router';
import { useCameraPermissions } from 'expo-camera';

jest.mock('expo-camera', () => ({
  CameraView: (props: any) => {
    const React = require('react');
    const { View } = require('react-native');
    return <View testID="mock-camera-view" {...props} />;
  },
  useCameraPermissions: jest.fn(() => [{ granted: true }, jest.fn()]),
}));

jest.mock('../src/config/firebase', () => ({
  firestore: {},
}));

jest.mock('../src/store/useAppStore');

describe('AcceptPairScreen', () => {
  const mockCurrentUser = { uid: 'user_bob', displayName: 'Bob' };
  const mockSetActivePair = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (useCameraPermissions as jest.Mock).mockReturnValue([{ granted: true }, jest.fn()]);
    (useAppStore as unknown as jest.Mock).mockReturnValue({
      currentUser: mockCurrentUser,
      setActivePair: mockSetActivePair,
    });
  });

  it('renders input, scan, connect, and cancel controls', async () => {
    await render(<AcceptPairScreen />);

    expect(screen.getByText('Enter Invite')).toBeTruthy();
    expect(screen.getByText('📷 Scan QR Code')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. A3X9P2')).toBeTruthy();
    expect(screen.getByText('Connect')).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();
  });

  it('shows error alert when submitting an empty invite code', async () => {
    await render(<AcceptPairScreen />);

    await fireEvent.press(screen.getByText('Connect'));

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Please enter a valid invite code');
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('shows error alert when user is not authenticated', async () => {
    (useAppStore as unknown as jest.Mock).mockReturnValue({
      currentUser: null,
      setActivePair: mockSetActivePair,
    });

    await render(<AcceptPairScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. A3X9P2'), 'ABC123');
    await fireEvent.press(screen.getByText('Connect'));

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Not authenticated');
  });

  it('accepts a valid invite code, creates pair, updates invite, and navigates to main', async () => {
    (getDoc as jest.Mock).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        creatorUid: 'user_alice',
        creatorName: 'Alice',
      }),
    });
    (setDoc as jest.Mock).mockResolvedValueOnce(undefined);
    (updateDoc as jest.Mock).mockResolvedValueOnce(undefined);

    await render(<AcceptPairScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. A3X9P2'), 'abc123');
    await fireEvent.press(screen.getByText('Connect'));

    await waitFor(() => {
      expect(getDoc).toHaveBeenCalled();
      expect(setDoc).toHaveBeenCalled();
      expect(updateDoc).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({
          acceptedBy: 'user_bob',
          acceptedByName: 'Bob',
        })
      );
      expect(mockSetActivePair).toHaveBeenCalledWith(
        expect.objectContaining({
          peerUid: 'user_alice',
          peerName: 'Alice',
        })
      );
      expect(router.replace).toHaveBeenCalledWith('/(main)');
    });
  });

  it('rejects self-pairing with own invite code', async () => {
    (getDoc as jest.Mock).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        creatorUid: 'user_bob',
        creatorName: 'Bob',
      }),
    });

    await render(<AcceptPairScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. A3X9P2'), 'SELF01');
    await fireEvent.press(screen.getByText('Connect'));

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Error',
        'You cannot pair with your own invite code'
      );
      expect(setDoc).not.toHaveBeenCalled();
    });
  });

  it('shows error alert for invalid or expired invite code', async () => {
    (getDoc as jest.Mock).mockResolvedValueOnce({
      exists: () => false,
    });

    await render(<AcceptPairScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. A3X9P2'), 'BAD999');
    await fireEvent.press(screen.getByText('Connect'));

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Invalid or expired invite code');
    });
  });

  it('opens QR scanner, parses invite link, and accepts invite', async () => {
    (getDoc as jest.Mock).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        creatorUid: 'user_alice',
        creatorName: 'Alice',
      }),
    });
    (setDoc as jest.Mock).mockResolvedValueOnce(undefined);
    (updateDoc as jest.Mock).mockResolvedValueOnce(undefined);

    await render(<AcceptPairScreen />);
    await fireEvent.press(screen.getByText('📷 Scan QR Code'));

    const camera = await screen.findByTestId('mock-camera-view');
    await fireEvent(camera, 'barcodeScanned', { data: 'oneapp://pair/qr777' });

    await waitFor(() => {
      expect(mockSetActivePair).toHaveBeenCalledWith(
        expect.objectContaining({
          peerUid: 'user_alice',
          peerName: 'Alice',
        })
      );
      expect(router.replace).toHaveBeenCalledWith('/(main)');
    });
  });

  it('shows permission prompt when camera permission is denied', async () => {
    const requestPermission = jest.fn();
    (useCameraPermissions as jest.Mock).mockReturnValue([{ granted: false }, requestPermission]);

    await render(<AcceptPairScreen />);
    await fireEvent.press(screen.getByText('📷 Scan QR Code'));

    expect(await screen.findByText('Camera Permission Needed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Grant Permission'));
    expect(requestPermission).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Cancel'));
    expect(screen.getByText('Enter Invite')).toBeTruthy();
  });

  it('navigates back when Cancel is pressed', async () => {
    await render(<AcceptPairScreen />);
    await fireEvent.press(screen.getByText('Cancel'));
    expect(router.back).toHaveBeenCalled();
  });
});
