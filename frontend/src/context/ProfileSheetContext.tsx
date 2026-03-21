import React, { createContext, useContext, useMemo, useState } from "react";

type ProfileSheetContextValue = {
  isOpen: boolean;
  profileUserId: number | null;
  openProfile: (userId: number) => void;
  closeProfile: () => void;
};

const ProfileSheetContext = createContext<ProfileSheetContextValue | null>(null);

export function ProfileSheetProvider(props: { children: React.ReactNode }) {
  const [profileUserId, setProfileUserId] = useState<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const value = useMemo<ProfileSheetContextValue>(
    () => ({
      isOpen,
      profileUserId,
      openProfile: (userId: number) => {
        setProfileUserId(userId);
        setIsOpen(true);
      },
      closeProfile: () => {
        setIsOpen(false);
        setProfileUserId(null);
      },
    }),
    [isOpen, profileUserId],
  );

  return <ProfileSheetContext.Provider value={value}>{props.children}</ProfileSheetContext.Provider>;
}

export function useProfileSheet() {
  const ctx = useContext(ProfileSheetContext);
  if (!ctx) throw new Error("useProfileSheet must be used within ProfileSheetProvider");
  return ctx;
}

