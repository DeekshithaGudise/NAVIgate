import { create } from 'zustand';
import type { AccessibilityProfile, Destination } from '../types';

interface AppState {
  selectedDestination: Destination | null;
  accessibility: AccessibilityProfile;
  setSelectedDestination: (destination: Destination | null) => void;
  updateAccessibility: (profile: Partial<AccessibilityProfile>) => void;
}
export const useAppStore = create<AppState>((set) => ({
  selectedDestination: null,
  accessibility: { wheelchair: false, avoidStairs: false, preferRamps: true, requireElevator: false },
  setSelectedDestination: (selectedDestination) => set({ selectedDestination }),
  updateAccessibility: (profile) => set((state) => ({ accessibility: { ...state.accessibility, ...profile } })),
}));
