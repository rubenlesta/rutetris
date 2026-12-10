import { en } from "./en";
import { es } from "./es";

export const translations = { es, en } as const;
export type Locale = keyof typeof translations;
export type MessageKey = keyof typeof es;
export type MessageValues = Readonly<Record<string, number | string>>;

export function t(
  locale: Locale,
  key: MessageKey,
  values: MessageValues = {},
): string {
  return translations[locale][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => String(values[name] ?? placeholder),
  );
}
