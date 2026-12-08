import { create } from 'zustand';
import type { AccessibilityProfile, Destination } from '../types';

interface AppState {\n  gpsPosition: {latitude:number;longitude:number;accuracy:number;timestamp:number} | null;\n  gpsNodeId: string | null;\n  setGpsPosition: (position: {latitude:number;longitude:number;accuracy:number;timestamp:number} | null, nodeId?:string|null) => void;
  selectedDestination: Destination | null;
  accessibility: AccessibilityProfile;
  setSelectedDestination: (destination: Destination | null) => void;
  updateAccessibility: (profile: Partial<AccessibilityProfile>) => void;
}
export const useAppStore = create<AppState>((set) => ({\n  gpsPosition: null,\n  gpsNodeId: null,\n  setGpsPosition: (gpsPosition,gpsNodeId=null) => set({gpsPosition,gpsNodeId}),
  selectedDestination: null,
  accessibility: { wheelchair: false, avoidStairs: false, preferRamps: true, requireElevator: false },
  setSelectedDestination: (selectedDestination) => set({ selectedDestination }),
  updateAccessibility: (profile) => set((state) => ({ accessibility: { ...state.accessibility, ...profile } })),
}));
