import { describe, expect, it } from "vitest";
import {
  backLenses,
  formatZoom,
  lensNames,
  preferredLens,
  zoomPresets,
} from "./camera-lens";

const camera = (deviceId: string, label: string) => ({
  kind: "videoinput" as const,
  deviceId,
  label,
});

const names = { ultra: "0,5×", main: "1×", tele: "Tele", multi: "Auto" };

describe("backLenses", () => {
  it("lists an iPhone's back lenses and prefers the wide one", () => {
    const lenses = backLenses([
      camera("f", "Front Camera"),
      camera("t", "Back Triple Camera"),
      camera("tele", "Back Telephoto Camera"),
      camera("u", "Back Ultra Wide Camera"),
      camera("w", "Back Camera"),
      { kind: "audioinput", deviceId: "m", label: "iPhone Microphone" },
    ]);
    expect(lenses.map((l) => [l.deviceId, l.kind])).toEqual([
      ["t", "multi"],
      ["tele", "tele"],
      ["u", "ultra"],
      ["w", "main"],
    ]);
    expect(preferredLens(lenses)?.deviceId).toBe("w");
    expect(lensNames(lenses, names)).toEqual(["Auto", "Tele", "0,5×", "1×"]);
  });

  it("understands Czech iOS labels", () => {
    const lenses = backLenses([
      camera("f", "Přední fotoaparát"),
      camera("tele", "Zadní teleobjektiv"),
      camera("u", "Zadní ultraširokoúhlý fotoaparát"),
      camera("w", "Zadní fotoaparát"),
    ]);
    expect(lenses.map((l) => l.kind)).toEqual(["tele", "ultra", "main"]);
    expect(preferredLens(lenses)?.deviceId).toBe("w");
  });

  it("prefers the lowest-numbered Android back camera", () => {
    const lenses = backLenses([
      camera("c3", "camera2 3, facing back"),
      camera("c1", "camera2 1, facing front"),
      camera("c0", "camera2 0, facing back"),
      camera("c2", "camera2 2, facing back"),
    ]);
    expect(lenses.map((l) => l.deviceId)).toEqual(["c0", "c2", "c3"]);
    expect(preferredLens(lenses)?.deviceId).toBe("c0");
    // Android does not say which lens is which: number them.
    expect(lensNames(lenses, names)).toEqual(["1", "2", "3"]);
  });

  it("is empty while labels are hidden", () => {
    expect(backLenses([camera("", ""), camera("x", "")])).toEqual([]);
    expect(preferredLens([])).toBeUndefined();
  });
});

describe("zoomPresets", () => {
  it("offers the widest step and common ones within range", () => {
    expect(zoomPresets({ min: 1, max: 10 })).toEqual([1, 2, 3, 5]);
    expect(zoomPresets({ min: 0.5, max: 2.5 })).toEqual([0.5, 1, 2]);
    expect(zoomPresets({ min: 1, max: 1 })).toEqual([]);
  });

  it("formats steps in the app language", () => {
    expect(formatZoom(0.5, "cs")).toBe("0,5×");
    expect(formatZoom(2, "cs")).toBe("2×");
  });
});
