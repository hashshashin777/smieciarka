import { createContext, useContext } from "react";

export const DarkMode = createContext(false);
const surfaces: Record<string, string> = {
  "#fff": "#17332E",
  "#ffffff": "#17332E",
  white: "#17332E",
  "#f8fafc": "#102622",
  "#f1f5f9": "#112923",
  "#f2f4f5": "#0B211D",
  "#f0fdf4": "#153D32",
  "#ecfdf5": "#154337",
  "#f9fafb": "#102622",
  "#e2e8f0": "#35554C",
  "#e5e7eb": "#35554C",
  "#f3f4f6": "#223D37",
};
const ink: Record<string, string> = {
  "#0f172a": "#F0FDF4",
  "#111827": "#F0FDF4",
  "#1e293b": "#E6F4EF",
  "#334155": "#D6E8E1",
  "#475569": "#C9DED7",
  "#64748b": "#B7D1C8",
  "#6b7280": "#B7D1C8",
  "#374151": "#D6E8E1",
  "#065f46": "#A7F3D0",
  "#064e3b": "#D1FAE5",
  "#047857": "#6EE7B7",
  "#059669": "#6EE7B7",
};
const cache = new WeakMap<object, object>();
export function themed<T extends object>(sheet: T, dark: boolean): T {
  if (!dark) return sheet;
  if (cache.has(sheet)) return cache.get(sheet) as T;
  const result = Object.fromEntries(
    Object.entries(sheet).map(([key, style]) => {
      const next = { ...style };
      for (const prop of [
        "backgroundColor",
        "borderColor",
        "borderBottomColor",
        "borderTopColor",
        "color",
      ]) {
        const value = style[prop];
        if (typeof value === "string")
          next[prop] =
            (prop === "color" ? ink : surfaces)[value.toLowerCase()] ?? value;
      }
      return [key, next];
    }),
  );
  cache.set(sheet, result);
  return result as T;
}
export function useThemeStyles<T extends object>(sheet: T) {
  return themed(sheet, useContext(DarkMode));
}
