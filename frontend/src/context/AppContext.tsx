import React, { createContext, useContext, useMemo } from "react";
import type { Room, User } from "../types";

export type ToastType = "success" | "error" | "info";

export type ToastPayload = {
  id: string;
  message: string;
  type: ToastType;
};

export type AppContextValue = {
  users: User[];
  rooms: Room[];
  selectedUserId: number | null;
  selectedUser: User | null;
  setSelectedUserId: (userId: number) => void;
  activeRoomId: number | null;
  setActiveRoomId: (roomId: number | null) => void;
  isUserSelectorOpen: boolean;
  setIsUserSelectorOpen: (open: boolean) => void;
  pushToast: (message: string, type?: ToastType) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}

export function AppProvider(props: AppContextValue & { children: React.ReactNode }) {
  const value = useMemo(() => props, [props]);
  return <AppContext.Provider value={value}>{props.children}</AppContext.Provider>;
}

