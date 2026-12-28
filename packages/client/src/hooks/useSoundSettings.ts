import { useState } from "react";

const STORAGE_KEY = "bodobako_muted";

export function savedMuteSetting() {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === null ? null : value === "true";
}

export function useSoundSettings(mutedByDefault = false) {
  const [preference, setPreference] = useState(savedMuteSetting);
  const muted = preference ?? mutedByDefault;

  const toggleMute = () => {
    localStorage.setItem(STORAGE_KEY, String(!muted));
    setPreference(!muted);
  };

  return { muted, toggleMute };
}
