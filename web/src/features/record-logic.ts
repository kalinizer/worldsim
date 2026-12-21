/** 0884: video types to try, best first. */
export const VIDEO_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"] as const;

/** The first video type the browser can record, or null. */
export function videoType(supported: (type: string) => boolean): string | null {
  return VIDEO_TYPES.find((type) => supported(type)) ?? null;
}

/** Seconds a recording runs. */
export const RECORD_SECONDS = 12;

/** The file name for a recording: world, first and last year. */
export function videoName(world: string, from: string, to: string, type: string): string {
  return `${world} ${from} to ${to}.${type.startsWith("video/mp4") ? "mp4" : "webm"}`;
}
