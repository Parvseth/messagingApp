import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RTCView, MediaStream } from 'react-native-webrtc';
import { WebRTCService } from '../../services/webrtcService';

const { width } = Dimensions.get('window');

interface CallScreenProps {
  isIncoming: boolean;
  callId?: string; // If incoming, the ID of the call to join
  onEndCall: () => void;
}

export const CallScreen: React.FC<CallScreenProps> = ({ isIncoming, callId, onEndCall }) => {
  const insets = useSafeAreaInsets();
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [rtcService] = useState(() => new WebRTCService((stream) => setRemoteStream(stream)));

  useEffect(() => {
    let mounted = true;
    const initCall = async () => {
      const stream = await rtcService.setupMedia(false);
      if (!mounted) return;
      setLocalStream(stream);

      if (isIncoming && callId) {
        await rtcService.joinCall(callId);
      } else {
        const newCallId = await rtcService.startCall();
        console.log('Started call with ID:', newCallId);
      }
    };

    initCall();

    return () => {
      mounted = false;
      rtcService.endCall();
    };
  }, [callId, isIncoming, rtcService]);

  const toggleMute = () => {
    const nextMuted = !isMuted;
    localStream?.getAudioTracks().forEach((track: any) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const toggleVideo = () => {
    const nextEnabled = !isVideoEnabled;
    localStream?.getVideoTracks().forEach((track: any) => {
      track.enabled = nextEnabled;
    });
    setIsVideoEnabled(nextEnabled);
  };

  const handleHangUp = () => {
    rtcService.endCall();
    onEndCall();
  };

  const pipWidth = Math.min(Math.max(width * 0.28, 96), 130);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      {remoteStream ? (
        <RTCView streamURL={remoteStream.toURL()} style={styles.remoteVideo} objectFit="cover" />
      ) : (
        <View style={styles.waitingContainer}>
          <Text style={styles.waitingIcon}>🔒</Text>
          <Text style={styles.waitingText}>
            {isIncoming ? 'Connecting...' : 'Waiting for peer...'}
          </Text>
          <Text style={styles.waitingSubtext}>End-to-end encrypted call</Text>
        </View>
      )}

      {localStream && (
        <View
          style={[
            styles.localVideoContainer,
            {
              top: Math.max(insets.top, 16) + 12,
              width: pipWidth,
              height: pipWidth * 1.4,
            },
          ]}
        >
          <RTCView
            streamURL={localStream.toURL()}
            style={styles.localVideo}
            objectFit="cover"
            zOrder={1}
          />
        </View>
      )}

      <View style={[styles.controlsContainer, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}>
        <TouchableOpacity
          style={[styles.secondaryButton, isMuted && styles.secondaryButtonActive]}
          onPress={toggleMute}
          accessibilityRole="button"
          accessibilityLabel={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          <Text style={styles.secondaryIcon}>{isMuted ? '🔇' : '🎙️'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.hangupButton}
          onPress={handleHangUp}
          accessibilityRole="button"
          accessibilityLabel="End call"
        >
          <Text style={styles.hangupIcon}>📞</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryButton, !isVideoEnabled && styles.secondaryButtonActive]}
          onPress={toggleVideo}
          accessibilityRole="button"
          accessibilityLabel={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
        >
          <Text style={styles.secondaryIcon}>{isVideoEnabled ? '📷' : '🚫'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  remoteVideo: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  waitingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  waitingIcon: {
    fontSize: 36,
    marginBottom: 16,
  },
  waitingText: {
    color: '#008b8b',
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: 1,
    textAlign: 'center',
  },
  waitingSubtext: {
    color: '#666666',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  localVideoContainer: {
    position: 'absolute',
    right: 16,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#333333',
    backgroundColor: '#1a1a1a',
    zIndex: 5,
  },
  localVideo: {
    width: '100%',
    height: '100%',
  },
  controlsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 28,
    paddingTop: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 10,
  },
  secondaryButton: {
    backgroundColor: '#1e1e1e',
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333333',
  },
  secondaryButtonActive: {
    backgroundColor: '#3a3a3a',
    borderColor: '#008b8b',
  },
  secondaryIcon: {
    fontSize: 22,
  },
  hangupButton: {
    backgroundColor: '#ff5555',
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  hangupIcon: {
    fontSize: 28,
    color: '#ffffff',
    transform: [{ rotate: '135deg' }],
  },
});
