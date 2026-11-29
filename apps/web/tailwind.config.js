import syncroPreset from "@syncro/ui/tailwind-preset";

/** @type {import('tailwindcss').Config} */
export default {
  presets: [syncroPreset],
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
    "../../packages/platform-web/src/**/*.{ts,tsx}",
    "../../lib/syncro/packages/ui/src/**/*.{ts,tsx}",
  ],
};
