import {
  VOLUME_DEST_JSON_PATTERN,
  VOLUME_DEST_VALIDATE,
  VOLUME_NAME_JSON_PATTERN,
  VOLUME_NAME_VALIDATE,
} from "../volumes.js";

const validateVolumeName = new Function(
  "$input",
  `return ${VOLUME_NAME_VALIDATE}`,
) as (input: unknown) => boolean;

const validateVolumeDest = new Function(
  "$input",
  `return ${VOLUME_DEST_VALIDATE}`,
) as (input: unknown) => boolean;

const validNames = ["cache", "model-cache", "shared_data", "v1.0", "A1_b-2.c"];

const invalidNames: unknown[] = [
  "",
  "-leading-dash",
  ".leading-dot",
  "_leading-underscore",
  "has space",
  "has/slash",
  "has:colon",
  "a::b",
  "../escape",
  "%%global.variables.VOL%%",
  123,
  null,
  undefined,
];

const validDests = ["/cache", "/data/models", "/a", "/var/lib/my cache", "/mnt/v1.0_data-1"];

const invalidDests: unknown[] = [
  "",
  "/",
  "cache",
  "relative/path",
  "./cache",
  "/data\0evil",
  123,
  null,
  undefined,
];

describe("volume validation rules", () => {
  describe("volume name", () => {
    it.each(validNames)("accepts %s", (input) => {
      expect(validateVolumeName(input)).toBe(true);
      expect(new RegExp(VOLUME_NAME_JSON_PATTERN).test(input)).toBe(true);
    });

    it.each(invalidNames)("rejects %s", (input) => {
      expect(validateVolumeName(input)).toBe(false);
      if (typeof input === "string") {
        expect(new RegExp(VOLUME_NAME_JSON_PATTERN).test(input)).toBe(false);
      }
    });
  });

  describe("volume dest", () => {
    it.each(validDests)("accepts %s", (input) => {
      expect(validateVolumeDest(input)).toBe(true);
      expect(new RegExp(VOLUME_DEST_JSON_PATTERN).test(input)).toBe(true);
    });

    it.each(invalidDests)("rejects %s", (input) => {
      expect(validateVolumeDest(input)).toBe(false);
      if (typeof input === "string" && !input.includes("\0")) {
        expect(new RegExp(VOLUME_DEST_JSON_PATTERN).test(input)).toBe(false);
      }
    });
  });
});
