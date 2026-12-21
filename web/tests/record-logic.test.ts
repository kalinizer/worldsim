import { expect, test } from "vitest";
import { videoName, videoType } from "../src/features/record-logic";

test("the best video type the browser supports", () => {
  expect(videoType((t) => t === "video/webm")).toBe("video/webm");
  expect(videoType(() => false)).toBeNull();
  expect(videoType(() => true)).toBe("video/webm;codecs=vp9");
});

test("video files are named for the world and the years", () => {
  expect(videoName("Ura", "500 BCE", "450 BCE", "video/webm")).toBe("Ura 500 BCE to 450 BCE.webm");
  expect(videoName("Ura", "1", "2", "video/mp4")).toBe("Ura 1 to 2.mp4");
});
