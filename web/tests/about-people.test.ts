import { expect, test } from "vitest";
import { aboutPeople } from "../src/ui/text";

test("head counts read the way people say them", () => {
  expect(aboutPeople(42)).toBe("42");
  expect(aboutPeople(12_400)).toBe("about 12,000");
  expect(aboutPeople(38_700)).toBe("about 39,000");
  expect(aboutPeople(1_234_567)).toBe("about 1.2 million");
  expect(aboutPeople(950)).toBe("about 950");
});
