import { describe, expect, it } from "vitest";
import {
  parseWindowState,
  placeWindow,
  type WindowState,
} from "../../desktop/window-state";

const main = { x: 0, y: 0, width: 1920, height: 1040 };
const left = { x: -1280, y: 0, width: 1280, height: 984 };
const saved: WindowState = {
  x: 100,
  y: 50,
  width: 900,
  height: 700,
  maximized: false,
};

const place = (state: WindowState | null, screens = [main, left]) =>
  placeWindow(state, screens, main);

describe("window placement", () => {
  it("opens centered on the main screen the first time", () => {
    expect(place(null)).toEqual({
      bounds: { x: 320, y: 120, width: 1280, height: 800 },
      maximized: false,
    });
  });

  it("restores the last size and position, also on another screen", () => {
    const elsewhere = { ...saved, x: -1200 };
    expect(place(saved).bounds).toEqual({
      x: 100,
      y: 50,
      width: 900,
      height: 700,
    });
    expect(place(elsewhere).bounds.x).toBe(-1200);
  });

  it("reopens a maximized window maximized", () => {
    expect(place({ ...saved, maximized: true }).maximized).toBe(true);
  });

  it("never goes below the minimum size", () => {
    const { bounds } = place({ ...saved, width: 100, height: 100 });
    expect(bounds).toMatchObject({ width: 375, height: 600 });
  });

  it("centers on the main screen when its screen is gone", () => {
    const gone = { ...saved, x: -1200, maximized: true };
    expect(place(gone, [main])).toEqual({
      bounds: { x: 510, y: 170, width: 900, height: 700 },
      maximized: true,
    });
  });

  it.each([
    ["off the right edge", { x: 1850 }],
    ["above the top", { y: -30 }],
    ["below the bottom", { y: 1030 }],
  ])("centers a barely visible window (%s)", (_, moved) => {
    expect(place({ ...saved, ...moved }).bounds).toMatchObject({
      x: 510,
      y: 170,
    });
  });

  it("leaves a partly visible window where it was", () => {
    expect(place({ ...saved, x: 1700 }).bounds.x).toBe(1700);
  });

  it("keeps a window on the screen that holds most of it", () => {
    const laptop = { x: 0, y: 0, width: 1366, height: 728 };
    const monitor = { x: 1366, y: 0, width: 1920, height: 1040 };
    const spanning = { ...saved, x: 1256, width: 1600 };
    expect(place(spanning, [laptop, monitor]).bounds).toEqual({
      x: 1256,
      y: 50,
      width: 1600,
      height: 700,
    });
  });

  it("shrinks a window larger than the screen to fit inside it", () => {
    const huge = { ...saved, width: 3000, height: 2000 };
    expect(place(huge).bounds).toEqual(main);
  });

  it("keeps the few extra pixels of a snapped window", () => {
    const snapped = { ...saved, x: -7, y: 0, width: 974, height: 1047 };
    expect(place(snapped, [main]).bounds).toMatchObject({
      x: -7,
      height: 1047,
    });
  });
});

describe("saved window state", () => {
  it("reads what was saved", () => {
    expect(parseWindowState(JSON.stringify(saved))).toEqual(saved);
  });

  it.each([
    "",
    "{",
    "null",
    "[]",
    '{"x":1,"y":1,"width":"900","height":700,"maximized":false}',
    '{"x":1,"y":1,"width":900,"height":700}',
  ])("ignores a damaged file (%j)", (text) => {
    expect(parseWindowState(text)).toBeNull();
  });
});
