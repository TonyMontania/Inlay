// The app's languages. `t("key")` gives the text in the current one; it is reactive, so the
// whole interface changes at once when the language does.
import { en } from "./lang/en";
import { es } from "./lang/es";

export type Key = keyof typeof en;
export type Texts = Record<Key, string>;

const LANGS = { en, es } satisfies Record<string, Texts>;
export type Lang = keyof typeof LANGS;

/** Spanish on Spanish systems, English everywhere else. */
export const systemLang = (): Lang => (/^es\b/i.test(navigator.language) ? "es" : "en");

const current = $state<{ lang: Lang }>({ lang: systemLang() });

export const lang = (): Lang => current.lang;

/** Changes the language; anything unknown (an old or empty setting) means the system's. */
export function setLang(l: string) {
  current.lang = l in LANGS ? (l as Lang) : systemLang();
  document.documentElement.lang = current.lang;
}

type Vars = Record<string, string | number>;

export function t(key: Key, vars?: Vars): string {
  const text: string = LANGS[current.lang][key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;
}

type Unit = Key extends infer K ? (K extends `n.${infer U}.one` ? U : never) : never;

/** "1 image", "3 images"… */
export const count = (n: number, unit: Unit) => t(`n.${unit}.${n === 1 ? "one" : "other"}`, { n });
