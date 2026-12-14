import type { CapacitorConfig } from "@capacitor/cli";

// App Android (spec 004). O appId não muda depois de publicado na Play Store: confirmar antes de publicar.
const config: CapacitorConfig = {
  appId: "com.catsofwar.game",
  appName: "Cats of War",
  webDir: "dist",
};

export default config;
