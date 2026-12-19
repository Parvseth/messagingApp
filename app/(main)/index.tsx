import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAppStore } from '../../src/store/useAppStore';
import { FlashList } from '@shopify/flash-list';
import { MessageEnvelope } from '../../src/types/message';
import { MessageBubble } from '../../src/components/chat/MessageBubble';
import { AttachmentSheet } from '../../src/components/chat/AttachmentSheet';
import { ImageViewer } from '../../src/components/chat/ImageViewer';
import { CallScreen } from '../../src/components/chat/CallScreen';
import { MessageService } from '../../src/services/messageService';
import { CryptoService, RatchetState } from '../../src/services/cryptoService';
import { MediaService } from '../../src/services/mediaService';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { firestore } from '../../src/config/firebase';
import { LocalDatabase } from '../../src/services/localDatabase';

export default function ChatScreen() {
  const [messages, setMessages] = useState<
    (MessageEnvelope & { decrypted?: any; decryptedPayload?: any })[]
  >([]);
  const [text, setText] = useState('');
  const [ratchet, setRatchet] = useState<any>(null); // Replace sharedKey with ratchet
  const [showAttachmentSheet, setShowAttachmentSheet] = useState(false);
  const [viewerImage, setViewerImage] = useState<string | null>(null);
  const [isViewOnceMode, setIsViewOnceMode] = useState(false);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [isCalling, setIsCalling] = useState(false);

  const { currentUser, activePair } = useAppStore();
  const currentUid = currentUser?.uid || 'user1';
  const pairId = activePair?.pairId || 'pair123';

  // MOCK ECDH Init -> Double Ratchet Init
  useEffect(() => {
    const sharedSecret = new Uint8Array(32); // From initial setup
    const initialRemotePubKey = CryptoService.generateKeyPair().publicKey; // Mock
    const newRatchet = new RatchetState(sharedSecret, true, initialRemotePubKey); // MOCK
    setRatchet(newRatchet);
  }, []);

  const loadLocalMessages = useCallback(() => {
    const localMsgs = LocalDatabase.getMessages(pairId);
    setMessages(localMsgs || []);
  }, [pairId]);

  useEffect(() => {
    if (!ratchet) return;

    // Initial load from local DB
    loadLocalMessages();

    const q = query(
      collection(firestore, 'messages'),
      where('pairId', '==', pairId),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let hasNewMessages = false;

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added' || change.type === 'modified') {
          const data = change.doc.data() as MessageEnvelope;
          data.id = change.doc.id;

          if (data.pairId !== pairId) return;

          // If we receive a message from the peer, decrypt it
          if (data.senderId !== currentUid) {
            const decrypted = MessageService.decryptMessage(data, ratchet);
            LocalDatabase.saveMessage(data, decrypted, true);
            hasNewMessages = true;
          } else {
            // For our own messages, update status without clobbering decryptedPayload
            if (typeof LocalDatabase.markMessageSynced === 'function') {
              LocalDatabase.markMessageSynced(data.id, data.status || 'sent', data.createdAt);
              hasNewMessages = true;
            } else {
              const existingLocal = LocalDatabase.getMessages(pairId, 50, 0).find(
                (m) => m.id === data.id
              );
              if (existingLocal) {
                LocalDatabase.saveMessage(
                  { ...existingLocal, status: 'sent', createdAt: data.createdAt },
                  existingLocal.decryptedPayload ?? existingLocal.decrypted,
                  true
                );
                hasNewMessages = true;
              }
            }
          }
        } else if (change.type === 'removed') {
          LocalDatabase.deleteMessage(change.doc.id);
          hasNewMessages = true;
        }
      });

      if (hasNewMessages) {
        loadLocalMessages();
      }
    });

    return () => unsubscribe();
  }, [ratchet, pairId, currentUid, loadLocalMessages]);

  const handleDeleteMessage = useCallback(
    async (id: string) => {
      try {
        LocalDatabase.deleteMessage(id);
        loadLocalMessages();
      } catch (e) {
        console.error(e);
      }
    },
    [loadLocalMessages]
  );

  const renderItem = useCallback(
    ({ item }: any) => (
      <MessageBubble
        message={item}
        isOwn={item.senderId === currentUid}
        decryptedPayload={item.decryptedPayload ?? item.decrypted}
        onDeleteMessage={handleDeleteMessage}
        onOpenImage={(uri) => setViewerImage(uri)}
      />
    ),
    [currentUid, handleDeleteMessage]
  );

  const keyExtractor = useCallback((item: any) => item.id!, []);

  const handleSendText = async () => {
    const trimmed = text.trim();
    if (!trimmed || !ratchet) return;

    const payload = { text: trimmed };
    setText('');

    const ephemeralParams = isViewOnceMode ? { isViewOnce: true } : {};
    setIsViewOnceMode(false); // Reset after sending

    await MessageService.sendMessage(
      pairId,
      currentUid,
      'text',
      payload,
      ratchet,
      undefined,
      ephemeralParams
    );
    loadLocalMessages();
  };

  const handleAttachment = async (option: string) => {
    if (!ratchet) return;

    if (option === 'gallery') {
      const sharedKey = ratchet.rootKey;
      const payload = await MediaService.pickAndEncryptImage(sharedKey);
      if (payload) {
        await MessageService.sendMessage(pairId, currentUid, 'image', payload, ratchet);
        loadLocalMessages();
      }
    } else if (option === 'ping') {
      await MessageService.sendMessage(
        pairId,
        currentUid,
        'text',
        { text: '🚨 Emergency Ping!' },
        ratchet
      );
      loadLocalMessages();
    } else if (option === 'capsule') {
      const futureTime = Date.now() + 1000 * 60 * 60 * 24; // 24 hours from now
      await MessageService.sendMessage(
        pairId,
        currentUid,
        'text',
        { text: '⏳ Time Capsule' },
        ratchet,
        undefined,
        { expiresAt: futureTime }
      );
      loadLocalMessages();
    } else {
      const label = option.charAt(0).toUpperCase() + option.slice(1);
      Alert.alert(label, `${label} attachments are coming soon.`);
    }
  };

  const startVideoCall = () => {
    setIsCalling(true);
    setActiveCallId(null);
  };

  if (isCalling) {
    return (
      <CallScreen
        isIncoming={!!activeCallId}
        callId={activeCallId || undefined}
        onEndCall={() => {
          setIsCalling(false);
          setActiveCallId(null);
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
            {activePair?.peerName?.toUpperCase() || 'YOUR PERSON'}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            🔒 E2EE Active
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => router.push('/vault')}
            style={styles.headerIconButton}
            accessibilityRole="button"
            accessibilityLabel="Open vault"
          >
            <Text style={styles.headerIcon}>🔐</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={startVideoCall}
            style={styles.headerIconButton}
            accessibilityRole="button"
            accessibilityLabel="Start video call"
          >
            <Text style={styles.headerIcon}>📹</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/settings')}
            style={styles.headerIconButton}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
          >
            <Text style={styles.headerIcon}>⚙️</Text>
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.chatArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🤫</Text>
            <Text style={styles.emptyTitle}>Quiet & Encrypted</Text>
            <Text style={styles.emptyDesc}>
              Say hello to {activePair?.peerName || 'your person'}. Messages stay end-to-end
              encrypted.
            </Text>
          </View>
        ) : (
          <FlashList
            data={messages}
            keyExtractor={keyExtractor}
            // @ts-ignore
            inverted
            estimatedItemSize={70}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
          />
        )}

        {isViewOnceMode && (
          <View style={styles.viewOnceBanner}>
            <Text style={styles.viewOnceBannerText}>
              💣 View Once active — next message self-destructs after opening
            </Text>
            <TouchableOpacity
              onPress={() => setIsViewOnceMode(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel view once mode"
            >
              <Text style={styles.viewOnceBannerClose}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.inputContainer}>
          <TouchableOpacity
            style={styles.attachButton}
            onPress={() => setShowAttachmentSheet(true)}
            accessibilityRole="button"
            accessibilityLabel="Attach media or files"
          >
            <Text style={styles.attachIcon}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.viewOnceToggleButton,
              isViewOnceMode && styles.viewOnceToggleButtonActive,
            ]}
            onPress={() => setIsViewOnceMode(!isViewOnceMode)}
            accessibilityRole="button"
            accessibilityLabel={isViewOnceMode ? 'Disable view once mode' : 'Enable view once mode'}
          >
            <Text style={styles.viewOnceToggleIcon}>{isViewOnceMode ? '💣' : '👁️'}</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder={isViewOnceMode ? 'Send View Once...' : 'Message...'}
            placeholderTextColor={isViewOnceMode ? '#ff5555' : '#666666'}
            value={text}
            onChangeText={setText}
            multiline
            accessibilityLabel="Message input field"
          />
          <TouchableOpacity
            style={[styles.sendButton, !text.trim() && styles.sendButtonDisabled]}
            onPress={handleSendText}
            disabled={!text.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Text style={styles.sendIcon}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <AttachmentSheet
        visible={showAttachmentSheet}
        onClose={() => setShowAttachmentSheet(false)}
        onSelectOption={handleAttachment}
      />
      <ImageViewer
        visible={!!viewerImage}
        imageUri={viewerImage}
        onClose={() => setViewerImage(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#0a0a0a',
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'flex-start',
    paddingRight: 12,
  },
  headerTitle: {
    color: '#008b8b',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  headerSubtitle: {
    color: '#777777',
    fontSize: 11,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcon: {
    fontSize: 20,
  },
  chatArea: {
    flex: 1,
  },
  listContent: {
    paddingVertical: 8,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 12,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptyDesc: {
    color: '#777777',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  viewOnceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#2a1212',
    borderTopWidth: 1,
    borderTopColor: '#5a2222',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  viewOnceBannerText: {
    flex: 1,
    color: '#ff8888',
    fontSize: 12,
    fontWeight: '500',
  },
  viewOnceBannerClose: {
    color: '#ff8888',
    fontSize: 16,
    paddingHorizontal: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#0a0a0a',
    borderTopWidth: 1,
    borderTopColor: '#1a1a1a',
  },
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a1a1a',
  },
  attachIcon: {
    color: '#008b8b',
    fontSize: 24,
    fontWeight: '600',
  },
  viewOnceToggleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewOnceToggleButtonActive: {
    backgroundColor: '#ff5555',
  },
  viewOnceToggleIcon: {
    fontSize: 18,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    backgroundColor: '#1a1a1a',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 16,
    textAlignVertical: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#008b8b',
    borderRadius: 20,
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  sendIcon: {
    color: '#ffffff',
    fontSize: 16,
  },
});
