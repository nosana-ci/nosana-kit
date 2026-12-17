import {
  S3_CREDENTIAL_VALIDATE,
  S3_ENDPOINT_URL_JSON_PATTERN,
  S3_ENDPOINT_URL_VALIDATE,
  S3_REGION_VALIDATE,
  S3_URI_JSON_PATTERN,
  S3_URI_VALIDATE,
  S3_VOLUME_BUCKET_JSON_PATTERN,
  S3_VOLUME_BUCKET_VALIDATE,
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

  describe("s3 volume patterns", () => {
    const bucketRe = new RegExp(S3_VOLUME_BUCKET_JSON_PATTERN);
    const endpointRe = new RegExp(S3_ENDPOINT_URL_JSON_PATTERN);
    const uriRe = new RegExp(S3_URI_JSON_PATTERN);
    const validateBucket = new Function("$input", `return ${S3_VOLUME_BUCKET_VALIDATE}`) as (i: unknown) => boolean;
    const validateEndpoint = new Function("$input", `return ${S3_ENDPOINT_URL_VALIDATE}`) as (i: unknown) => boolean;
    const validateUri = new Function("$input", `return ${S3_URI_VALIDATE}`) as (i: unknown) => boolean;
    const validateCred = new Function("$input", `return ${S3_CREDENTIAL_VALIDATE}`) as (i: unknown) => boolean;
    const validateRegion = new Function("$input", `return ${S3_REGION_VALIDATE}`) as (i: unknown) => boolean;

    it.each(["my-bucket", "my-bucket/checkpoints", "/my-bucket/prefix/"])(
      "accepts bucket %s",
      (input) => {
        expect(validateBucket(input)).toBe(true);
        expect(bucketRe.test(input)).toBe(true);
      },
    );

    it.each([
      "",
      "   ",
      "/",
      "///",
      " my-bucket",
      "my-bucket ",
      "my-bucket/../other",
      "my-bucket\n--flag",
      "%%global.variables.BUCKET%%",
    ])("rejects bucket %s", (input) => {
      expect(validateBucket(input)).toBe(false);
    });

    it.each([
      "http://local-s3:9000",
      "https://acct.r2.cloudflarestorage.com",
      "https://s3.us-west-2.amazonaws.com/custom",
    ])("accepts endpoint url %s", (input) => {
      expect(validateEndpoint(input)).toBe(true);
      expect(endpointRe.test(input)).toBe(true);
    });

    it.each([
      "",
      "s3://my-bucket",
      "HTTPS://example.com",
      "ftp://example.com",
      "https://",
      "http://bad host",
      "https://user:pass@example.com",
      "https://example.com?foo=bar",
      "https://example.com#frag",
      " https://example.com ",
    ])("rejects endpoint url %s", (input) => {
      expect(validateEndpoint(input)).toBe(false);
    });

    it.each(["s3://my-bucket", "s3://my-bucket/prefix/sub"])(
      "accepts s3 uri %s",
      (input) => {
        expect(validateUri(input)).toBe(true);
        expect(uriRe.test(input)).toBe(true);
      },
    );

    it.each([
      "",
      "s3://",
      "s3:///",
      "S3://my-bucket",
      "https://example.com/bucket",
      "s3://my-bucket/../other",
      "s3://my-bucket ",
      "s3://%%global.variables.B%%",
    ])("rejects s3 uri %s", (input) => {
      expect(validateUri(input)).toBe(false);
    });

    it("enforces volume name max length of 63 chars", () => {
      const pattern = new RegExp(VOLUME_NAME_JSON_PATTERN);
      expect(validateVolumeName("a".repeat(63))).toBe(true);
      expect(pattern.test("a".repeat(63))).toBe(true);
      expect(validateVolumeName("a".repeat(64))).toBe(false);
      expect(pattern.test("a".repeat(64))).toBe(false);
    });

    it("rejects whitespace, control chars, and literals in S3 credentials and region", () => {
      expect(validateCred("AKIA_KEY_123")).toBe(true);
      expect(validateCred(" leading")).toBe(false);
      expect(validateCred("trailing ")).toBe(false);
      expect(validateCred("a\nb")).toBe(false);
      expect(validateCred("%%ops.a.results.k%%")).toBe(false);
      expect(validateRegion("us-east-1")).toBe(true);
      expect(validateRegion("")).toBe(false);
      expect(validateRegion("us east")).toBe(false);
    });
  });
});
