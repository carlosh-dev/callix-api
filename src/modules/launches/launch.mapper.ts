import type { Ll2Launch } from './ll2.types.js';

export interface LaunchDTO {
  id: string;
  name: string;
  net: string | null;
  status: { id: number; name: string; abbrev: string } | null;
  rocket: string | null;
  pad: { name: string; location: string | null } | null;
  mission: {
    name: string;
    description: string | null;
    orbit: string | null;
  } | null;
  image: string | null;
  webcastLive: boolean;
}

function imageUrl(image: Ll2Launch['image']): string | null {
  if (!image) return null;
  if (typeof image === 'string') return image;
  return image.image_url ?? null;
}

export function toLaunchDTO(launch: Ll2Launch): LaunchDTO {
  return {
    id: launch.id,
    name: launch.name,
    net: launch.net,
    status: launch.status
      ? {
          id: launch.status.id,
          name: launch.status.name,
          abbrev: launch.status.abbrev,
        }
      : null,
    rocket: launch.rocket?.configuration?.name ?? null,
    pad: launch.pad
      ? { name: launch.pad.name, location: launch.pad.location?.name ?? null }
      : null,
    mission: launch.mission
      ? {
          name: launch.mission.name,
          description: launch.mission.description ?? null,
          orbit: launch.mission.orbit?.name ?? null,
        }
      : null,
    image: imageUrl(launch.image),
    webcastLive: Boolean(launch.webcast_live),
  };
}
