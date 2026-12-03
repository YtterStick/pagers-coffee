"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { shouldSuggestDarkModePht } from "@/lib/business-date";

interface ThemeContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  setTheme: (t: "light" | "dark") => void;
  isAfter6PmSuggestion: boolean;
  dismissSuggestion: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
  isAfter6PmSuggestion: false,
  dismissSuggestion: () => {},
});

const STORAGE_KEY = "pagers_midnight_theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<"light" | "dark">("dark");
  const [isAfter6PmSuggestion, setIsAfter6PmSuggestion] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as
      | "light"
      | "dark"
      | null;
    const isNightPht = shouldSuggestDarkModePht();

    if (saved === "light" || saved === "dark") {
      setThemeState(saved);
      document.documentElement.classList.toggle("dark", saved === "dark");
      if (saved === "light" && isNightPht) {
        setIsAfter6PmSuggestion(true);
      }
    } else {
      // Midnight Mode (Dark-First Default — 9:00 AM to 3:00 AM eye-comfort)
      setThemeState("dark");
      document.documentElement.classList.add("dark");
    }
  }, []);

  const setTheme = (next: "light" | "dark") => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.classList.toggle("dark", next === "dark");
    if (next === "dark") {
      setIsAfter6PmSuggestion(false);
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        isAfter6PmSuggestion,
        dismissSuggestion: () => setIsAfter6PmSuggestion(false),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
