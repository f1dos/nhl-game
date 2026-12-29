/** Extra lenses are reserved for offline screenshots and legacy replay tools. */
export type CameraMode = "broadcast" | "overhead" | "follow" | "close" | "stands" | "venue";
export const CAMERA_MODES: { value: CameraMode; ru: string; en: string }[] = [
  { value: "broadcast", ru: "Трансляция", en: "Broadcast" },
  { value: "overhead", ru: "Тактическая", en: "Tactical" },
  { value: "stands", ru: "Угол трибуны", en: "Corner stands" },
];
