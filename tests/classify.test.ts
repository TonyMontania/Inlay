import { describe, expect, it } from "vitest";
import { classifyByName, classifyByShape, expectedSize, formatById, sizeWarning, type Family } from "../src/lib/cases";

const scan = (path: string, aspect = 1) => {
  const parts = path.split("/");
  return { name: parts.pop()!, folders: parts.join("/"), w: Math.round(1000 * aspect), h: 1000, discLike: false };
};
const slot = (path: string, aspect = 1, family: Family = "cd") => classifyByName(scan(path, aspect), family);

describe("file names", () => {
  it.each([
    ["Front.jpg", 1, "front"],
    ["front cover.png", 1, "front"],
    ["Portada.jpg", 1, "front"],
    ["Back.jpg", 1.28, "back"],
    ["contratapa.jpg", 1.28, "back"],
    ["Back Tray.jpg", 1.17, "trayInside"],
    ["Front, Spine.jpg", 1.28, "frontCard"],
    ["Front Tray.jpg", 1.28, "frontCardInside"],
    ["Disc 2.jpg", 1, "disc2"],
    ["Disc 2 Matrix.jpg", 1, "matrix2"],
    ["Obi.jpg", 0.5, "obi"],
    ["Obi Back.jpg", 0.5, "obiBack"],
    ["Booklet Page 03.jpg", 1, "booklet"],
    ["Booklet Back.jpg", 1, "bookletBack"],
    ["Insert 1 Front.jpg", 0.7, "extra"],
    ["Slipcase Front.jpg", 1, "slipFront"],
    ["scan0001.jpg", 1, null],
  ])("%s", (name, aspect, want) => expect(slot(name, aspect)).toBe(want));

  it("takes the disc number from the folder", () => {
    expect(slot("CD2/Disc.jpg")).toBe("disc2");
    expect(slot("CD2/Matrix.jpg")).toBe("matrix2");
    expect(slot("Booklet/01.jpg")).toBe("booklet");
  });

  it("reads the sides of records and tapes", () => {
    expect(slot("Side B.jpg", 1, "vinyl")).toBe("matrix1");
    expect(slot("Lado A.jpg", 1, "vinyl")).toBe("disc1");
    expect(slot("J-Card.jpg", 1.2, "cassette")).toBe("cover");
  });

  it("takes a wide cover as the whole wrap", () => {
    expect(slot("Cover.jpg", 1.49, "dvd")).toBe("cover");
    expect(slot("Cover.jpg", 0.72, "dvd")).toBe("front");
  });
});

describe("shapes", () => {
  it("fills the free part that fits", () => {
    const taken = new Set<string>();
    const guess = (aspect: number, discLike = false) => classifyByShape({ ...scan("x.jpg", aspect), discLike }, "cd", (s) => !taken.has(s));
    expect(guess(1)).toBe("front");
    taken.add("front");
    expect(guess(1)).toBe("booklet");
    expect(guess(1.28)).toBe("back");
    expect(guess(1, true)).toBe("disc1");
  });
});

describe("sizes", () => {
  const jewel = formatById("cd-jewel");
  it("knows real sizes in mm, for the print template", () => {
    expect(expectedSize(jewel, "back")?.sizes).toEqual([[151, 118], [138, 118]]);
  });
  it("warns about a scan of the wrong shape only", () => {
    expect(sizeWarning(jewel, "back", 1510, 1180)).toBeNull();
    expect(sizeWarning(jewel, "back", 1000, 1000)).toContain("1.00");
  });
});
