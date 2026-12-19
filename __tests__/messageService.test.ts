import { MessageService } from '../src/services/messageService';
import { LocalDatabase } from '../src/services/localDatabase';
import { setDoc, doc } from 'firebase/firestore';
import { firestore } from '../src/config/firebase';

// Mock dependencies
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((db, collection, id) => ({ id })),
  setDoc: jest.fn(),
  serverTimestamp: jest.fn(() => ({ type: 'serverTimestamp' })),
  updateDoc: jest.fn(),
  Timestamp: {
    now: jest.fn(() => ({ toMillis: () => Date.now() })),
  },
}));

jest.mock('../src/config/firebase', () => ({
  firestore: {},
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
  addEventListener: jest.fn(),
}));

jest.mock('../src/services/localDatabase', () => ({
  LocalDatabase: {
    saveMessage: jest.fn(),
    getMessageById: jest.fn(),
    markMessageSynced: jest.fn(),
    queueOutgoingEnvelope: jest.fn(),
    getPendingEnvelopes: jest.fn(),
    removePendingEnvelope: jest.fn(),
  },
}));

describe('MessageService Offline Sync', () => {
  let mockRatchet: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockRatchet = {
      encrypt: jest.fn(() => ({
        ciphertextBase64: 'mock-cipher',
        nonceBase64: 'mock-nonce',
        dhPubKey: 'mock-pub',
        msgNum: 1,
        prevChainLen: 0,
      })),
      decrypt: jest.fn(),
    };
  });

  it('should save to LocalDatabase and queue for sync when sending a message', async () => {
    (LocalDatabase.getPendingEnvelopes as jest.Mock).mockReturnValue([]); // empty queue for this test

    const localId = await MessageService.sendMessage(
      'pair1',
      'userA',
      'text',
      { text: 'Hello Offline' },
      mockRatchet
    );

    expect(localId).not.toBeNull();
    expect(mockRatchet.encrypt).toHaveBeenCalledWith(JSON.stringify({ text: 'Hello Offline' }));
    expect(LocalDatabase.saveMessage).toHaveBeenCalled(); // Should save with isSynced = false
    expect(LocalDatabase.queueOutgoingEnvelope).toHaveBeenCalled();
  });

  it('should process the outbox and sync pending messages to Firestore', async () => {
    // Setup pending messages mock
    const pendingEnv = {
      id: 'msg_123',
      envelope: {
        id: 'msg_123',
        type: 'text',
        ciphertext: 'cipher',
        status: 'sent',
      },
    };
    (LocalDatabase.getPendingEnvelopes as jest.Mock).mockReturnValue([pendingEnv]);

    // Mock successful firestore save
    (setDoc as jest.Mock).mockResolvedValueOnce(undefined);

    await MessageService.syncPendingOutbox();

    expect(doc).toHaveBeenCalledWith(firestore, 'messages', 'msg_123');
    expect(setDoc).toHaveBeenCalled(); // It should have called setDoc with the envelope

    // It should mark as synced locally WITHOUT overwriting decryptedPayload
    expect(LocalDatabase.markMessageSynced).toHaveBeenCalledWith('msg_123', 'sent');
    expect(LocalDatabase.saveMessage).not.toHaveBeenCalled();
    expect(LocalDatabase.removePendingEnvelope).toHaveBeenCalledWith('msg_123');
  });

  it('should not remove from queue if Firestore sync fails', async () => {
    const pendingEnv = {
      id: 'msg_error',
      envelope: { id: 'msg_error', type: 'text' },
    };
    (LocalDatabase.getPendingEnvelopes as jest.Mock).mockReturnValue([pendingEnv]);

    // Mock firestore failure
    (setDoc as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

    await MessageService.syncPendingOutbox();

    expect(setDoc).toHaveBeenCalled();

    // Should NOT mark as synced locally
    expect(LocalDatabase.saveMessage).not.toHaveBeenCalled();
    expect(LocalDatabase.removePendingEnvelope).not.toHaveBeenCalled();
  });
});
