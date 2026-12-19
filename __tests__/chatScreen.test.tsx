import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import ChatScreen from '../app/(main)/index';
import { LocalDatabase } from '../src/services/localDatabase';
import { MessageService } from '../src/services/messageService';
import { router } from 'expo-router';

// Mock flash list
jest.mock('@shopify/flash-list', () => {
  const React = require('react');
  const { FlatList } = require('react-native');
  const MockFlashList = React.forwardRef((props: any, ref: any) => {
    return <FlatList ref={ref} {...props} />;
  });
  MockFlashList.displayName = 'MockFlashList';
  return { FlashList: MockFlashList };
});

// Mock react-native-webrtc
jest.mock('react-native-webrtc', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    RTCView: (props: any) => <View {...props} />,
    MediaStream: jest.fn(),
    RTCPeerConnection: jest.fn().mockImplementation(() => ({
      addTrack: jest.fn(),
      createOffer: jest.fn(() => Promise.resolve({ type: 'offer', sdp: 'mock-sdp' })),
      setLocalDescription: jest.fn(() => Promise.resolve()),
      setRemoteDescription: jest.fn(() => Promise.resolve()),
      addIceCandidate: jest.fn(() => Promise.resolve()),
      close: jest.fn(),
    })),
    RTCSessionDescription: jest.fn(),
    RTCIceCandidate: jest.fn(),
    mediaDevices: {
      getUserMedia: jest.fn(() =>
        Promise.resolve({
          getTracks: () => [],
          getAudioTracks: () => [],
          getVideoTracks: () => [],
          toURL: () => 'mock-stream-url',
        })
      ),
    },
  };
});

jest.mock('../src/config/firebase', () => ({
  firestore: {},
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
  addEventListener: jest.fn(),
}));

jest.mock('../src/services/messageService', () => ({
  MessageService: {
    sendMessage: jest.fn(() => Promise.resolve('msg_new')),
    decryptMessage: jest.fn(),
  },
}));

jest.mock('../src/services/localDatabase', () => ({
  LocalDatabase: {
    init: jest.fn(),
    getMessages: jest.fn(),
    getMessageById: jest.fn(),
    markMessageSynced: jest.fn(),
    saveMessage: jest.fn(),
    deleteMessage: jest.fn(),
  },
}));

jest.mock('../src/services/cryptoService', () => ({
  CryptoService: {
    generateKeyPair: jest.fn(() => ({ publicKey: 'mock-pub', secretKey: 'mock-priv' })),
  },
  RatchetState: jest.fn().mockImplementation(() => ({
    rootKey: new Uint8Array(32),
  })),
}));

// Use real LocalDatabase row shape (`decryptedPayload`)
const mockMessages = [
  {
    id: '1',
    pairId: 'pair123',
    type: 'text',
    status: 'sent',
    senderId: 'user1',
    createdAt: { toMillis: () => 1000000, toDate: () => new Date(1000000) },
    decryptedPayload: { text: 'Hello' },
  },
  {
    id: '2',
    pairId: 'pair123',
    type: 'text',
    status: 'delivered',
    senderId: 'user2',
    createdAt: { toMillis: () => 1000100, toDate: () => new Date(1000100) },
    decryptedPayload: { text: 'Hi there' },
  },
];

describe('ChatScreen Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (LocalDatabase.getMessages as jest.Mock).mockReturnValue(mockMessages);
  });

  it('should render messages using decryptedPayload shape from LocalDatabase', async () => {
    await render(<ChatScreen />);

    expect(screen.getByText('Hello')).toBeTruthy();
    expect(screen.getByText('Hi there')).toBeTruthy();
    expect(screen.getByText('🔒 E2EE Active')).toBeTruthy();
  });

  it('should render empty state when there are no messages', async () => {
    (LocalDatabase.getMessages as jest.Mock).mockReturnValue([]);
    await render(<ChatScreen />);

    expect(screen.getByText('Quiet & Encrypted')).toBeTruthy();
  });

  it('should send a text message, clear input, and reload local messages', async () => {
    await render(<ChatScreen />);

    const input = screen.getByPlaceholderText('Message...');
    await fireEvent.changeText(input, 'Good morning!');
    await fireEvent.press(screen.getByLabelText('Send message'));

    await waitFor(() => {
      expect(MessageService.sendMessage).toHaveBeenCalledWith(
        'pair123',
        'user1',
        'text',
        { text: 'Good morning!' },
        expect.anything(),
        undefined,
        {}
      );
      expect(LocalDatabase.getMessages).toHaveBeenCalledTimes(2);
    });
  });

  it('should toggle view-once mode banner and send message with isViewOnce flag', async () => {
    await render(<ChatScreen />);

    await fireEvent.press(screen.getByLabelText('Enable view once mode'));
    expect(
      screen.getByText('💣 View Once active — next message self-destructs after opening')
    ).toBeTruthy();

    const input = screen.getByPlaceholderText('Send View Once...');
    await fireEvent.changeText(input, 'Secret note');
    await fireEvent.press(screen.getByLabelText('Send message'));

    await waitFor(() => {
      expect(MessageService.sendMessage).toHaveBeenCalledWith(
        'pair123',
        'user1',
        'text',
        { text: 'Secret note' },
        expect.anything(),
        undefined,
        { isViewOnce: true }
      );
    });
  });

  it('should open attachment sheet and send emergency ping', async () => {
    await render(<ChatScreen />);

    await fireEvent.press(screen.getByLabelText('Attach media or files'));
    expect(await screen.findByText('Attach')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Attach Ping'));

    await waitFor(() => {
      expect(MessageService.sendMessage).toHaveBeenCalledWith(
        'pair123',
        'user1',
        'text',
        { text: '🚨 Emergency Ping!' },
        expect.anything()
      );
    });
  });

  it('should navigate to vault and settings from header buttons', async () => {
    await render(<ChatScreen />);

    await fireEvent.press(screen.getByLabelText('Open vault'));
    expect(router.push).toHaveBeenCalledWith('/vault');

    await fireEvent.press(screen.getByLabelText('Open settings'));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });

  it('should start and end a video call', async () => {
    await render(<ChatScreen />);

    await fireEvent.press(screen.getByLabelText('Start video call'));
    expect(await screen.findByText('Waiting for peer...')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('End call'));
    expect(await screen.findByPlaceholderText('Message...')).toBeTruthy();
  });
});
