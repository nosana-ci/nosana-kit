import type { tags } from "typia";
import type { LiteralString, SpreadMarker } from "./literals.js";

// Concrete port range like "8000-8010", with start < end
export type PortRangeString = string &
  tags.TagBase<{
    kind: 'portRange';
    target: 'string';
    value: 'portRange';
    validate: `
      typeof $input === "string" &&
      (() => {
        const match = /^([0-9]+)-([0-9]+)$/.exec($input);
        if (!match) return false;
        const a = Number(match[1]), b = Number(match[2]);
        return a < b;
      })()
    `;
    message: "Port range must be in the format 'start-end' with start < end";
  }>;

export type UniqueExposedPorts = Array<ExposeBase> &
  tags.TagBase<{
    kind: 'uniqueExposedPorts';
    target: 'array';
    value: 'uniqueExposedPorts';
    validate: `
      (() => {
       if (!Array.isArray($input)) return true;
        const numbers = new Set();
        const ranges = [];
        for (const el of $input) {
          // Skip dynamic placeholders and spread markers for uniqueness check
          if (typeof el === "string" && /^%%(ops|global).[^%]+%%$/.test(el)) continue;
          if (el && typeof el === "object" && !Array.isArray(el) && el.__spread__) continue;

          const port = typeof el === "object" ? el.port : el;
          if (typeof port === "number") {
            if (numbers.has(port)) return false;
            numbers.add(port);
          } else if (typeof port === "string") {
            // Enforce range format for concrete range strings
            const match = /^([0-9]+)-([0-9]+)$/.exec(port);
            if (!match) return false;
            const start = Number(match[1]), end = Number(match[2]);
            for (const [rStart, rEnd] of ranges) {
              if (start <= rEnd && end >= rStart) return false;
            }
            ranges.push([start, end]);
          }
        }
        for (const port of numbers) {
          for (const [start, end] of ranges) {
            if (port >= start && port <= end) return false;
          }
        }
        return true;
      })()
    `;
    message: 'Exposed ports must be unique, number ports must not fall within any defined port range, and port ranges must not overlap or be adjacent.';
  }>;

export const ServiceType = {
  WEB: 'web',
  API: 'api',
  WEBAPI: 'webapi',
  WEBSOCKET: 'websocket',
  NONE: 'none',
  TCP: 'tcp',
} as const;

// Union type for all service types
export type ServiceType = typeof ServiceType[keyof typeof ServiceType];

export const HealthCheckType = {
  HTTP: 'http',
  WEBSOCKET: 'websocket',
} as const;

// Union type for all health check types
export type HealthCheckType = typeof HealthCheckType[keyof typeof HealthCheckType];

type PositiveInteger = number & tags.Type<"uint32"> & tags.Minimum<1>;

/** A check that only gates startup: it stops probing once the service is up. */
export type StartupProbe = {
  continuous: false;
};

/**
 * A check that keeps probing once every check on the port has passed at
 * startup. Each setting left out keeps the runtime's default.
 */
export type ContinuousProbe = {
  continuous: true;
  /** Seconds between probes. */
  interval_seconds?: PositiveInteger;
  /** Seconds one probe may take before it counts as failed. */
  timeout_seconds?: PositiveInteger;
  /**
   * Probes in a row that must fail before the service counts as down, so a
   * single slow answer or network blip does not take it offline.
   */
  failure_threshold?: PositiveInteger;
  /** Restart the container once the service counts as down. */
  restart_on_failure?: boolean;
  /** Most health-triggered restarts of the container; no limit when left out. */
  max_restarts?: number & tags.Type<"uint32">;
};

// Define HealthCheck structure based on HealthCheckType
export type HttpHealthCheck = {
  type: typeof HealthCheckType.HTTP;
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  expected_status: number;
  headers?: Record<string, string>;
  body?: unknown;
} & (StartupProbe | ContinuousProbe);

export type WebSocketHealthCheck = {
  type: typeof HealthCheckType.WEBSOCKET;
  expected_response: string;
} & (StartupProbe | ContinuousProbe);

// Union type for health checks
export type HealthCheck = HttpHealthCheck | WebSocketHealthCheck;

export type Port = number;
export type ExposedPort = {
  port: Port | PortRangeString;
  type?: ServiceType;
  health_checks?: HealthCheck[];
};
export type ExposeBase = Port | PortRangeString | ExposedPort | LiteralString | SpreadMarker;
export type Expose = ExposeBase | UniqueExposedPorts;