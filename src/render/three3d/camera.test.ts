import { describe, expect, it } from "vitest";
import {
  CAMERA_COMPOSITION_HEIGHT,
  CAMERA_COMPOSITION_WIDTH,
  CAMERA_FOV_DEGREES,
  cameraFitDistance,
  cameraPoseForPreset,
} from "./camera";
import type { CameraPreset } from "../../settings/model";

describe("3D camera presets", () => {
  const aspects = [0.42, 0.75, 1, 1.8];
  const presets: CameraPreset[] = ["front", "top", "tilted"];

  it.each(presets)("fits the full composition for the %s preset", (preset) => {
    for (const aspect of aspects) {
      const pose = cameraPoseForPreset(preset, aspect);
      const distance = cameraFitDistance(aspect);
      const halfVerticalFov = (CAMERA_FOV_DEGREES * Math.PI) / 360;
      const halfHorizontalFov = Math.atan(Math.tan(halfVerticalFov) * aspect);

      expect(pose.fov).toBe(CAMERA_FOV_DEGREES);
      expect(pose.position).toEqual(expect.objectContaining({ x: 0 }));
      expect(distance * Math.tan(halfVerticalFov) * 2).toBeGreaterThanOrEqual(
        CAMERA_COMPOSITION_HEIGHT,
      );
      expect(distance * Math.tan(halfHorizontalFov) * 2).toBeGreaterThanOrEqual(
        CAMERA_COMPOSITION_WIDTH,
      );
    }
  });
});
