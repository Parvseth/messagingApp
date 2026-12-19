import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface User {
  uid: string;
  displayName?: string;
}

export interface Pair {
  pairId: string;
  peerUid: string;
  peerName?: string;
}

export interface AppState {
  currentUser: User | null;
  activePair: Pair | null;
  setCurrentUser: (user: User | null) => void;
  setActivePair: (pair: Pair | null) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      currentUser: null,
      activePair: null,
      setCurrentUser: (user) => set({ currentUser: user }),
      setActivePair: (pair) => set({ activePair: pair }),
    }),
    {
      name: 'app-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
