"use client";

import { create } from "zustand";

export interface CanvasHistorySnapshot {
  nodes: unknown[];
  edges: unknown[];
}

interface CanvasUIState {
  snapToGrid: boolean;
  showMinimap: boolean;
  showSnapshotsPanel: boolean;
  showBoardsPanel: boolean;
  highlightedNodeId: string | null;
  selectedEdgeId: string | null;
  saveStatus: "saved" | "saving" | "unsaved" | "error";
  clipboard: unknown[];
  past: CanvasHistorySnapshot[];
  future: CanvasHistorySnapshot[];
  setSnapToGrid: (v: boolean) => void;
  setShowMinimap: (v: boolean) => void;
  setShowSnapshotsPanel: (v: boolean) => void;
  setShowBoardsPanel: (v: boolean) => void;
  setHighlightedNodeId: (id: string | null) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setSaveStatus: (s: "saved" | "saving" | "unsaved" | "error") => void;
  setClipboard: (items: unknown[]) => void;
  pushHistory: (snap: CanvasHistorySnapshot) => void;
  undo: (current: CanvasHistorySnapshot) => CanvasHistorySnapshot | null;
  redo: (current: CanvasHistorySnapshot) => CanvasHistorySnapshot | null;
  resetHistory: () => void;
}

export const useCanvasStore = create<CanvasUIState>((set, get) => ({
  snapToGrid: true,
  showMinimap: true,
  showSnapshotsPanel: false,
  showBoardsPanel: true,
  highlightedNodeId: null,
  selectedEdgeId: null,
  saveStatus: "saved",
  clipboard: [],
  past: [],
  future: [],
  setSnapToGrid: (snapToGrid) => set({ snapToGrid }),
  setShowMinimap: (showMinimap) => set({ showMinimap }),
  setShowSnapshotsPanel: (showSnapshotsPanel) => set({ showSnapshotsPanel }),
  setShowBoardsPanel: (showBoardsPanel) => set({ showBoardsPanel }),
  setHighlightedNodeId: (highlightedNodeId) => set({ highlightedNodeId }),
  setSelectedEdgeId: (selectedEdgeId) => set({ selectedEdgeId }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
  setClipboard: (clipboard) => set({ clipboard }),
  pushHistory: (snap) =>
    set((state) => ({
      past: [...state.past.slice(-39), snap],
      future: [],
    })),
  undo: (current) => {
    const { past, future } = get();
    if (past.length === 0) return null;
    const prev = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      future: [current, ...future.slice(0, 39)],
    });
    return prev;
  },
  redo: (current) => {
    const { past, future } = get();
    if (future.length === 0) return null;
    const next = future[0];
    set({
      past: [...past.slice(-39), current],
      future: future.slice(1),
    });
    return next;
  },
  resetHistory: () => set({ past: [], future: [] }),
}));
