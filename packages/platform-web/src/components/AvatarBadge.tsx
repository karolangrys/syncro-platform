import { AVATAR_COLORS, AVATAR_PRESETS, type PlayerCosmetics } from "../types.js";

export interface AvatarBadgeProps {
  cosmetics?: PlayerCosmetics | null;
  fallbackName?: string | null;
  size?: "sm" | "md" | "lg";
}

export function AvatarBadge({ cosmetics, fallbackName, size = "md" }: AvatarBadgeProps) {
  const preset = AVATAR_PRESETS.find((a) => a.id === cosmetics?.avatarId);
  const color =
    AVATAR_COLORS.find((c) => c.id === cosmetics?.avatarColor) ?? AVATAR_COLORS[0];

  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-base"
      : size === "lg"
        ? "h-12 w-12 text-2xl"
        : "h-10 w-10 text-xl";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-sm ${color.bg} ${sizeClass}`}
      aria-hidden="true"
    >
      {preset ? preset.emoji : (fallbackName?.trim()?.[0]?.toUpperCase() ?? "🎮")}
    </span>
  );
}
