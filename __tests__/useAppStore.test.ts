import { useAppStore } from '../src/store/useAppStore';

describe('useAppStore', () => {
  beforeEach(() => {
    useAppStore.setState({ currentUser: null, activePair: null });
  });

  it('should set and get the current user', () => {
    const mockUser = { uid: 'user123', displayName: 'Test User' };

    useAppStore.getState().setCurrentUser(mockUser);

    expect(useAppStore.getState().currentUser).toEqual(mockUser);
  });

  it('should set and get the active pair', () => {
    const mockPair = { pairId: 'pair123', peerUid: 'peer123', peerName: 'Peer User' };

    useAppStore.getState().setActivePair(mockPair);

    expect(useAppStore.getState().activePair).toEqual(mockPair);
  });
});
