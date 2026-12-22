import { beforeEach, describe, expect, it } from "vitest";
import type { AlbumSetup } from "../src/lib/albums";
import { setLang } from "../src/lib/i18n.svelte";
import { planAlbum, remapSetup } from "../src/lib/organize";

const plan = () =>
  planAlbum(
    "/a", "A", ["cover.JPEG", "Back.jpg", "p1.png", "p2.png", "card.jpg", "odd/what.jpg", "Front2.jpg"],
    { front: "cover.JPEG", back: "Back.jpg" }, ["p1.png", "p2.png"], ["card.jpg"],
    { front: "Front", back: "Back" }, [{ rel: "Front2.jpg", slot: "front" }],
  );

describe("tidy folders", () => {
  beforeEach(() => setLang("en"));

  it("renames what it knows and sets the rest aside", () => {
    const p = plan();
    expect(p.renames).toEqual([
      { from: "cover.JPEG", to: "Front.jpg" },
      { from: "p1.png", to: "Booklet Page 01.png" },
      { from: "p2.png", to: "Booklet Page 02.png" },
      { from: "Front2.jpg", to: "Front (alt).jpg" },
    ]);
    expect(p.aside).toEqual([{ from: "odd/what.jpg", to: "Unrecognized/what.jpg" }]);
    expect(p.kept).toBe(2);
  });

  it("names the folder in the app's language", () => {
    setLang("es");
    expect(plan().aside[0].to).toBe("Sin reconocer/what.jpg");
  });

  it("points a saved setup at the new names", () => {
    const s = { assign: { cd: { front: "cover.JPEG" } }, pages: { cd: ["p1.png"] }, extras: {}, edits: { "p1.png": { turns: 1 } }, known: ["cover.JPEG", "p1.png"] } as unknown as AlbumSetup;
    const r = remapSetup(s, [["cover.JPEG", "Front.jpg"], ["p1.png", "Booklet Page 01.png"]]);
    expect(r.assign.cd).toEqual({ front: "Front.jpg" });
    expect(r.pages.cd).toEqual(["Booklet Page 01.png"]);
    expect(Object.keys(r.edits)).toEqual(["Booklet Page 01.png"]);
    expect(r.known).toEqual(["Front.jpg", "Booklet Page 01.png"]);
  });
});
