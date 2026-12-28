import type { CapacitorConfig } from "@capacitor/cli";

// No server.url: the screens ship inside the app.
const config: CapacitorConfig = {
  appId: "com.budgify.app",
  appName: "Budgify",
  webDir: "dist",
  plugins: {
    // Safe areas as CSS variables, for edge-to-edge screens.
    SystemBars: {
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
    },
    LocalNotifications: {
      smallIcon: "ic_stat_budgify",
      iconColor: "#073B4C",
    },
  },
};

export default config;
