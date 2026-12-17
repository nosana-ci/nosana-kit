import {
  errorFormatter,
  type ApiError,
} from '../../../../utils/errorFormatter.js';
import { SIDECAR_RECHECK_MS } from '../../jobRuntime.js';
import { requireNodeAuthorization } from '../authorization.js';
import { getXhrConstructor, sendXhrUpload } from './xhrUpload.js';

import type { ClientConnection } from '../../../../client/type.utils.js';
import type {
  NodeJobContext,
  NodeJobFileTransferProgress,
  NodeJobFileUploadBody,
} from '../../types.js';

export const JOB_RUNTIME_UNAVAILABLE_CODE = 'JOB_RUNTIME_UNAVAILABLE';

type QueryValue = string | number | boolean | undefined;
type FetchInit = NonNullable<Parameters<typeof fetch>[1]>;
type DuplexFetchInit = FetchInit & { duplex?: 'half' };

export interface JobFilesRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  query?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  body?: NodeJobFileUploadBody;
  signal?: AbortSignal;
  errorPrefix: string;
}

/** Builds a Job-API URL with query parameters, omitting `undefined` entries. */
export function buildFilesUrl(
  baseUrl: string,
  routePath: string,
  query?: Record<string, QueryValue>,
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${base}${routePath}?${qs}` : `${base}${routePath}`;
}

/** Sends an authenticated request to the job sidecar and returns the raw Response. */
export async function fetchJobFilesRaw(
  context: NodeJobContext,
  options: JobFilesRequestOptions,
): Promise<{ response: Response; baseUrl: string }> {
  const { connection, authHeaders } = await prepareSidecarRequest(
    context,
    options.signal,
  );
  const url = buildFilesUrl(connection.baseUrl, options.path, options.query);
  const init: DuplexFetchInit = {
    method: options.method,
    headers: { ...authHeaders, ...options.headers },
    body: options.body as FetchInit['body'],
    signal: options.signal,
    ...(isReadableStream(options.body) ? { duplex: 'half' as const } : {}),
  };

  const response = await fetch(url, init);
  if (!response.ok) {
    const errorPayload = await readErrorPayload(response);
    throw errorFormatter(options.errorPrefix, errorPayload, response);
  }

  return { response, baseUrl: connection.baseUrl };
}

/** Sends an authenticated JSON request to the job sidecar and parses its JSON response. */
export async function fetchJobFilesJson<T>(
  context: NodeJobContext,
  options: Omit<JobFilesRequestOptions, 'body'> & { jsonBody?: unknown },
): Promise<{ data: T; baseUrl: string }> {
  const hasBody = options.jsonBody !== undefined;
  const { response, baseUrl } = await fetchJobFilesRaw(context, {
    ...options,
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    body: hasBody ? JSON.stringify(options.jsonBody) : undefined,
  });
  return { data: (await response.json()) as T, baseUrl };
}

/**
 * Uploads via `XMLHttpRequest` in browsers when `onProgress` is supplied, so
 * large file uploads report real byte progress. Falls back to `fetch` when
 * `XMLHttpRequest` is unavailable or `body` is a `ReadableStream`.
 */
export async function uploadJobFileWithProgress(
  context: NodeJobContext,
  options: {
    path: string;
    query: Record<string, QueryValue>;
    headers?: Record<string, string>;
    body: NodeJobFileUploadBody;
    signal?: AbortSignal;
    onProgress?: (progress: NodeJobFileTransferProgress) => void;
    errorPrefix: string;
  },
): Promise<Response> {
  const XhrCtor = getXhrConstructor();
  if (!options.onProgress || !XhrCtor || isReadableStream(options.body)) {
    const { response } = await fetchJobFilesRaw(context, {
      method: 'PUT',
      ...options,
    });
    return response;
  }

  const { connection, authHeaders } = await prepareSidecarRequest(
    context,
    options.signal,
  );
  const url = buildFilesUrl(connection.baseUrl, options.path, options.query);
  return sendXhrUpload(XhrCtor, url, {
    headers: { ...authHeaders, ...options.headers },
    body: options.body,
    signal: options.signal,
    onProgress: options.onProgress,
    errorPrefix: options.errorPrefix,
  });
}

/** Wraps a download stream to emit byte progress while preserving backpressure. */
export function wrapDownloadProgress(
  body: ReadableStream<Uint8Array> | null,
  total: number | undefined,
  onProgress: ((progress: NodeJobFileTransferProgress) => void) | undefined,
): ReadableStream<Uint8Array> | null {
  if (!body || !onProgress) return body;
  let loaded = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        onProgress({ loaded, total });
        controller.enqueue(chunk);
      },
    }),
  );
}

/**
 * Extracts and sanitizes a download basename from `Content-Disposition`
 * (supports RFC 5987 with optional language tag, quoted, and unquoted forms).
 * Strips directory components and control characters so untrusted node
 * operators cannot direct local writes outside a target folder.
 */
export function parseDispositionFilename(
  header: string | null,
  fallbackPath: string,
): string {
  const raw = extractRawDispositionFilename(header);
  const sanitized = raw ? sanitizeBasename(raw) : undefined;
  if (sanitized) return sanitized;

  const fallback = sanitizeBasename(fallbackPath);
  return fallback ?? 'download';
}

/** Parses an optional non-negative integer response header. */
export function parseOptionalHeaderInt(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  return Number.parseInt(value.trim(), 10);
}

async function prepareSidecarRequest(
  context: NodeJobContext,
  signal?: AbortSignal,
): Promise<{ connection: ClientConnection; authHeaders: Record<string, string> }> {
  signal?.throwIfAborted();
  requireNodeAuthorization(context);

  const connection = await resolveSidecarConnection(context);
  signal?.throwIfAborted();

  const authHeaders = await connection.headers();
  signal?.throwIfAborted();

  return { connection, authHeaders };
}

async function resolveSidecarConnection(
  context: NodeJobContext,
): Promise<ClientConnection> {
  const runtime = await context.runtimeClient();
  if (runtime.connection.baseUrl === context.client.connection.baseUrl) {
    const err = new Error(
      'Container file browser unavailable: job runtime sidecar is not available on this node',
    ) as ApiError;
    err.statusCode = 503;
    err.code = JOB_RUNTIME_UNAVAILABLE_CODE;
    err.retryAfter = Math.ceil(SIDECAR_RECHECK_MS / 1000);
    throw err;
  }
  return runtime.connection;
}

function isReadableStream(
  value: unknown,
): value is ReadableStream<Uint8Array> {
  return typeof ReadableStream !== 'undefined' && value instanceof ReadableStream;
}

function extractRawDispositionFilename(header: string | null): string | undefined {
  if (!header) return undefined;
  const extMatch = /filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(header);
  if (extMatch?.[1]) {
    try {
      return decodeURIComponent(extMatch[1].trim());
    } catch {
      // fall through to plain filename
    }
  }
  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(header);
  if (quotedMatch?.[1]) return quotedMatch[1];

  const unquotedMatch = /filename\s*=\s*([^;\s]+)/i.exec(header);
  return unquotedMatch?.[1];
}

function sanitizeBasename(raw: string): string | undefined {
  let cleaned = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) cleaned += raw[i];
  }
  const segments = cleaned.split(/[\\/]/).filter(Boolean);
  const last = segments[segments.length - 1]?.trim();
  if (!last || last === '.' || last === '..') return undefined;
  return last;
}

async function readErrorPayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return response.json().catch(() => undefined);
  }
  const text = await response.text().catch(() => '');
  return text || undefined;
}
