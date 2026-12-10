import type { Locale } from "../i18n";

export function formatKeyCode(code: string, locale: Locale): string {
  const special: Readonly<Record<string, string>> = {
    ArrowLeft: "←",
    ArrowRight: "→",
    ArrowUp: "↑",
    ArrowDown: "↓",
    Space: locale === "es" ? "Espacio" : "Space",
    Escape: "Esc",
    ShiftLeft: "Shift",
    ShiftRight: "Shift",
  };
  if (special[code]) return special[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}
