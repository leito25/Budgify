import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { useEffect } from "react";
import type { ResolvedTheme } from "../theme/theme";
import { isAndroidApp } from "./platform";

/** Keeps the status and navigation bar icons readable on the chosen theme. */
export function useSystemBars(theme: ResolvedTheme): void {
  useEffect(() => {
    if (!isAndroidApp()) return;
    // "Dark" means a dark background, so the icons are light.
    const style =
      theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
    void SystemBars.setStyle({ style }).catch(() => undefined);
  }, [theme]);
}
