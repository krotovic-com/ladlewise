import { expect, test } from "@playwright/test";
import { E2E_VIEWERS, signInWithEmailLink } from "./fixtures";

// Runs in the "phone" project. The test browser has no camera, so this fakes
// a phone whose browser opens the telephoto lens for facingMode "environment".
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const lenses = [
      { deviceId: "tele", label: "Back Telephoto Camera" },
      { deviceId: "wide", label: "Back Camera" },
      { deviceId: "front", label: "Front Camera" },
    ];
    const log = { opened: [] as string[], zoom: [] as number[] };
    window.cameraLog = log;
    const devices = navigator.mediaDevices;
    devices.enumerateDevices = async () =>
      lenses.map(
        (lens) =>
          ({ ...lens, kind: "videoinput", groupId: "" }) as MediaDeviceInfo,
      );
    devices.getUserMedia = async (constraints) => {
      const video = constraints?.video as MediaTrackConstraints;
      const exact = (video.deviceId as ConstrainDOMStringParameters)?.exact;
      const id = typeof exact === "string" ? exact : "tele";
      log.opened.push(id);
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const context = canvas.getContext("2d")!;
      const draw = () => {
        context.fillStyle = id === "wide" ? "#5a7d3a" : "#b33";
        context.fillRect(0, 0, 640, 480);
      };
      draw();
      setInterval(draw, 100);
      const stream = canvas.captureStream(10);
      const track = stream.getVideoTracks()[0];
      let zoom = 1;
      track.getSettings = () => ({ deviceId: id, zoom }) as MediaTrackSettings;
      track.getCapabilities = () =>
        (id === "wide" ? { zoom: { min: 1, max: 4 } } : {}) as never;
      track.applyConstraints = async (c) => {
        zoom = (c?.advanced?.[0] as { zoom: number }).zoom;
        log.zoom.push(zoom);
      };
      return stream;
    };
  });
});

test("opens the main lens and lets the person change lens and zoom", async ({
  page,
}) => {
  await signInWithEmailLink(page, E2E_VIEWERS.phone.email);
  await page.goto("/inventory/photo");
  await expect(page.getByRole("button", { name: "Vyfotit" })).toBeEnabled();

  // The browser opened the telephoto lens; the app switches to the wide one.
  const lens = page.getByRole("radiogroup", { name: "Objektiv" });
  await expect(lens.getByRole("radio")).toHaveText(["Tele", "1×"]);
  await expect(lens.getByRole("radio", { name: "1×" })).toBeChecked();
  expect(await page.evaluate(() => window.cameraLog.opened)).toEqual([
    "tele",
    "wide",
  ]);

  const zoom = page.getByRole("radiogroup", { name: "Přiblížení" });
  await expect(zoom.getByRole("radio")).toHaveText(["1×", "2×", "3×"]);
  await zoom.getByRole("radio", { name: "2×" }).click();
  await expect(zoom.getByRole("radio", { name: "2×" })).toBeChecked();
  // Set E2E_SHOTS=<dir> to save a screenshot for review.
  if (process.env.E2E_SHOTS) {
    await page.screenshot({
      path: `${process.env.E2E_SHOTS}/phone-camera.png`,
    });
  }

  // The choice is remembered.
  await page.reload();
  await expect(zoom.getByRole("radio", { name: "2×" })).toBeChecked();
  expect(await page.evaluate(() => window.cameraLog)).toEqual({
    opened: ["wide"],
    zoom: [2],
  });

  // The telephoto lens has no zoom range here.
  await lens.getByRole("radio", { name: "Tele" }).click();
  await expect(lens.getByRole("radio", { name: "Tele" })).toBeChecked();
  await expect(zoom).toHaveCount(0);
});

declare global {
  interface Window {
    cameraLog: { opened: string[]; zoom: number[] };
  }
}
