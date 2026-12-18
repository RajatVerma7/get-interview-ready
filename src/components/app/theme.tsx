"use client";
import * as React from "react";
import type { Theme } from "@/lib/types";

const KEY = "dsa-theme";

/** Runs before paint (inlined in <head>) to avoid a flash of the wrong theme. Dark is the default. */
export const themeScript = `(function(){try{var t=localStorage.getItem('${KEY}')||'dark';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){document.documentElement.classList.add('dark');}})();`;

export function applyTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* storage unavailable */
  }
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function readTheme(): Theme {
  try {
    return (localStorage.getItem(KEY) as Theme) || "dark";
  } catch {
    return "dark";
  }
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = React.useState<Theme>("dark");
  React.useEffect(() => setTheme(readTheme()), []);
  return [
    theme,
    (t: Theme) => {
      applyTheme(t);
      setTheme(t);
    },
  ];
}
