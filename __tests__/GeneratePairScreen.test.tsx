import React from 'react';
import { render, fireEvent, screen, waitFor, act } from '@testing-library/react-native';
import GeneratePairScreen from '../app/pair/generate';
import { useAppStore } from '../src/store/useAppStore';
import { Share } from 'react-native';
import { setDoc, onSnapshot } from 'firebase/firestore';
import { router } from 'expo-router';

jest.mock('react-native-qrcode-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MockQRCode = (props: any) => <View testID="mock-qr-code" {...props} />;
  MockQRCode.displayName = 'MockQRCode';
  return MockQRCode;
});

jest.mock('../src/config/firebase', () => ({
  firestore: {},
}));

jest.mock('../src/store/useAppStore');

describe('GeneratePairScreen', () => {
  const mockCurrentUser = { uid: 'test_uid', displayName: 'Test User' };
  const mockSetActivePair = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useAppStore as unknown as jest.Mock).mockReturnValue({
      currentUser: mockCurrentUser,
      setActivePair: mockSetActivePair,
    });
    Share.share = jest.fn().mockResolvedValue({ action: 'sharedAction' });
  });

  it('renders correctly, generates a code, displays QR code, and saves invite to Firestore', async () => {
    await render(<GeneratePairScreen />);

    expect(screen.getByText('Pairing')).toBeTruthy();
    expect(screen.getByText('Invite your person to connect')).toBeTruthy();
    expect(screen.getByText('INVITE CODE')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('mock-qr-code')).toBeTruthy();
      expect(setDoc).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({
          creatorUid: 'test_uid',
          creatorName: 'Test User',
        })
      );
    });
  });

  it('calls Share.share with the generated invite code when share button is pressed', async () => {
    await render(<GeneratePairScreen />);

    const shareButton = await screen.findByText('Share Invite Link');
    await fireEvent.press(shareButton);

    expect(Share.share).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('oneapp://pair/'),
      })
    );
  });

  it('navigates to accept screen when Scan or Enter an Invite Code Instead is pressed', async () => {
    await render(<GeneratePairScreen />);

    await fireEvent.press(screen.getByText('📷 Scan'));
    expect(router.push).toHaveBeenCalledWith('/pair/accept');

    await fireEvent.press(screen.getByText('Enter an Invite Code Instead'));
    expect(router.push).toHaveBeenCalledWith('/pair/accept');
  });

  it('sets active pair and navigates to main chat when invite is accepted remotely', async () => {
    let snapshotCallback: any;
    (onSnapshot as jest.Mock).mockImplementation((_ref, cb) => {
      snapshotCallback = cb;
      return jest.fn();
    });

    await render(<GeneratePairScreen />);

    await waitFor(() => {
      expect(snapshotCallback).toBeDefined();
    });

    await act(async () => {
      snapshotCallback({
        exists: () => true,
        data: () => ({
          acceptedBy: 'peer_uid',
          acceptedByName: 'Alice',
          pairId: 'pair_999',
        }),
      });
    });

    expect(mockSetActivePair).toHaveBeenCalledWith({
      pairId: 'pair_999',
      peerUid: 'peer_uid',
      peerName: 'Alice',
    });
    expect(router.replace).toHaveBeenCalledWith('/(main)');
  });
});
