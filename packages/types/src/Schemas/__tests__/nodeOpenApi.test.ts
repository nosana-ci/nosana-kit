/**
 * Runs against the built OpenAPI document: typia only transforms
 * `nodeOpenApiDocument` in the `tsc` build, not under vitest.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { nodeOpenApiDocument } from "../../../dist/Schemas/nodeOpenApi.js";

describe("nodeOpenApiDocument volume routes", () => {
  it("exposes flat /volumes and /volumes/{name} routes and volume schemas", () => {
    const doc = nodeOpenApiDocument();

    expect(doc.tags.some((t) => t.name === "Volumes")).toBe(true);
    expect(doc.paths["/volumes"]?.get?.operationId).toBe("listJobVolumes");
    expect(doc.paths["/volumes"]?.post?.operationId).toBe("mountJobVolume");
    expect(doc.paths["/volumes/{name}"]?.delete?.operationId).toBe("unmountJobVolume");

    expect(doc.components.schemas.S3VolumeDefinition).toBeDefined();
    expect(doc.components.schemas.MountedVolumeView).toBeDefined();
    expect(doc.components.schemas.MountVolumeRequest).toBeDefined();
    expect(doc.components.schemas.UnmountVolumeResponse).toBeDefined();
    expect(
      (doc.components.schemas.VolumeDefinitions as { propertyNames?: { maxLength?: number } })
        ?.propertyNames?.maxLength,
    ).toBe(63);
  });

  it("keeps checked-in openapi/node.openapi.json in sync with volume routes", () => {
    const jsonPath = resolve(import.meta.dirname, "../../../openapi/node.openapi.json");
    const checkedIn = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };

    expect(checkedIn.paths["/volumes"]).toBeDefined();
    expect(checkedIn.paths["/volumes/{name}"]).toBeDefined();
    expect(checkedIn.components.schemas.S3VolumeDefinition).toBeDefined();
    expect(checkedIn.components.schemas.MountedVolumeView).toBeDefined();
  });
});
