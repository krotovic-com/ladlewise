import { expect, test } from "@playwright/test";
import { E2E_VIEWERS, signInWithEmailLink } from "./fixtures";

// Runs in the "phone" project. The test browser has no camera, so this fakes
// a phone whose browser opens the telephoto lens for facingMode "environment".
// Like many phones, it streams from one camera at a time: a camera opened
// while another one is still on gives a muted track with no picture.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const lenses = [
      { deviceId: "tele", label: "Back Telephoto Camera" },
      { deviceId: "wide", label: "Back Camera" },
      { deviceId: "front", label: "Front Camera" },
    ];
    const log = {
      opened: [] as string[],
      zoom: [] as number[],
      black: 0,
    };
    const live = new Set<MediaStreamTrack>();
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
      const black = live.size > 0;
      if (black) log.black++;
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const context = canvas.getContext("2d")!;
      const draw = () => {
        context.fillStyle = id === "wide" ? "#5a7d3a" : "#b33";
        context.fillRect(0, 0, 640, 480);
      };
      const stream = canvas.captureStream(10);
      const track = stream.getVideoTracks()[0];
      if (black) {
        Object.defineProperty(track, "muted", { get: () => true });
      } else {
        draw();
        setInterval(draw, 100);
      }
      live.add(track);
      const stop = track.stop.bind(track);
      track.stop = () => {
        live.delete(track);
        stop();
      };
      window.cameraTrack = track;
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
  // The telephoto camera is closed before the wide one opens.
  expect(await page.evaluate(() => window.cameraLog)).toMatchObject({
    opened: ["tele", "wide"],
    black: 0,
  });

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
    black: 0,
  });

  // The telephoto lens has no zoom range here.
  await lens.getByRole("radio", { name: "Tele" }).click();
  await expect(lens.getByRole("radio", { name: "Tele" })).toBeChecked();
  await expect(zoom).toHaveCount(0);
});

test("reopens a camera the phone took away", async ({ page }) => {
  await signInWithEmailLink(page, E2E_VIEWERS.phone.email);
  await page.goto("/inventory/photo");
  const shutter = page.getByRole("button", { name: "Vyfotit" });
  await expect(shutter).toBeEnabled();

  // E.g. after the app was in the background, the camera has ended.
  await page.evaluate(() => {
    const track = window.cameraTrack;
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await expect
    .poll(() => page.evaluate(() => window.cameraLog.opened))
    .toEqual(["tele", "wide", "wide"]);
  await expect(shutter).toBeEnabled();
  expect(
    await page.evaluate(
      () => (document.querySelector("video")?.videoWidth ?? 0) > 0,
    ),
  ).toBe(true);
});

declare global {
  interface Window {
    cameraLog: { opened: string[]; zoom: number[]; black: number };
    cameraTrack: MediaStreamTrack;
  }
}
