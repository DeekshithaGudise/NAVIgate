import { create } from 'zustand';
import type { AccessibilityProfile, Destination } from '../types';

interface AppState {
  gpsPosition: {latitude:number;longitude:number;accuracy:number;timestamp:number} | null;
  gpsNodeId: string | null;
  navigationStartNodeId: string | null;
  setNavigationStartNodeId: (nodeId:string|null) => void;
  setGpsPosition: (position: {latitude:number;longitude:number;accuracy:number;timestamp:number} | null, nodeId?:string|null) => void;
  selectedDestination: Destination | null;
  accessibility: AccessibilityProfile;
  setSelectedDestination: (destination: Destination | null) => void;
  updateAccessibility: (profile: Partial<AccessibilityProfile>) => void;
}
export const useAppStore = create<AppState>((set) => ({
  gpsPosition: null,
  gpsNodeId: null,
  navigationStartNodeId: null,
  setNavigationStartNodeId: (navigationStartNodeId) => set({navigationStartNodeId}),
  setGpsPosition: (gpsPosition,gpsNodeId=null) => set({gpsPosition,gpsNodeId}),
  selectedDestination: null,
  accessibility: { wheelchair: false, avoidStairs: false, preferRamps: true, requireElevator: false },
  setSelectedDestination: (selectedDestination) => set({ selectedDestination }),
  updateAccessibility: (profile) => set((state) => ({ accessibility: { ...state.accessibility, ...profile } })),
}));
