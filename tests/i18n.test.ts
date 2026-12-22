import { beforeEach, describe, expect, it } from "vitest";
import { slotsFor, formatById } from "../src/lib/cases";
import { count, setLang, t } from "../src/lib/i18n.svelte";
import { en } from "../src/lib/lang/en";
import { es } from "../src/lib/lang/es";

const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("languages", () => {
  beforeEach(() => setLang("en"));

  it("have the same texts with the same marks", () => {
    expect(Object.keys(es)).toEqual(Object.keys(en));
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(marks(es[k]), k).toEqual(marks(en[k]));
  });

  it("switch everything, and fill in values", () => {
    setLang("en");
    expect(count(1, "image")).toBe("1 image");
    expect(count(3, "disc")).toBe("3 discs");
    expect(formatById("cd-sleeve").label).toBe("Card sleeve");
    setLang("es");
    expect(t("msg.reading")).toBe("Leyendo carpeta…");
    expect(formatById("cd-sleeve").label).toBe("Sobre de cartón");
  });

  it("keep part names in English, so scans are named the same way", () => {
    const names = () => slotsFor(formatById("cd-jewel"), 2).map((s) => s.label);
    setLang("en");
    const before = names();
    setLang("es");
    expect(names()).toEqual(before);
  });
});
