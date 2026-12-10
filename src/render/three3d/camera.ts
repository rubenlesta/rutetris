import type { CameraPreset } from "../../settings/model";

export interface CameraVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CameraPose {
  readonly position: CameraVector;
  readonly up: CameraVector;
  readonly contentRotationX: number;
  readonly fov: number;
}

export const CAMERA_FOV_DEGREES = 42;
export const CAMERA_COMPOSITION_WIDTH = 20;
export const CAMERA_COMPOSITION_HEIGHT = 22;

export function cameraFitDistance(
  aspect: number,
  fovDegrees = CAMERA_FOV_DEGREES,
): number {
  if (!Number.isFinite(aspect) || aspect <= 0) {
    throw new RangeError("camera aspect must be positive and finite");
  }
  if (!Number.isFinite(fovDegrees) || fovDegrees <= 0 || fovDegrees >= 180) {
    throw new RangeError("camera FOV must be between 0 and 180 degrees");
  }

  const verticalFov = (fovDegrees * Math.PI) / 180;
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
  const fitHeight = CAMERA_COMPOSITION_HEIGHT / (2 * Math.tan(verticalFov / 2));
  const fitWidth = CAMERA_COMPOSITION_WIDTH / (2 * Math.tan(horizontalFov / 2));

  return Math.max(fitHeight, fitWidth) * 1.12;
}

export function cameraPoseForPreset(
  preset: CameraPreset,
  aspect: number,
): CameraPose {
  const distance = cameraFitDistance(aspect);
  switch (preset) {
    case "front":
      return {
        position: { x: 0, y: 0, z: distance },
        up: { x: 0, y: 1, z: 0 },
        contentRotationX: 0,
        fov: CAMERA_FOV_DEGREES,
      };
    case "top":
      return {
        position: { x: 0, y: distance, z: 0 },
        up: { x: 0, y: 0, z: -1 },
        contentRotationX: -Math.PI / 2,
        fov: CAMERA_FOV_DEGREES,
      };
    case "tilted":
      return {
        position: { x: 0, y: distance * 0.32, z: distance * 0.9474 },
        up: { x: 0, y: 1, z: 0 },
        contentRotationX: 0,
        fov: CAMERA_FOV_DEGREES,
      };
  }
}
