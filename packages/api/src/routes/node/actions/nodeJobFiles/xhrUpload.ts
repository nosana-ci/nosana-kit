import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type {
  NodeJobFileTransferProgress,
  NodeJobFileUploadBody,
} from '../../types.js';

interface XhrProgressEvent {
  loaded: number;
  total: number;
  lengthComputable: boolean;
}

interface XhrInstance {
  status: number;
  responseText: string;
  upload: { onprogress: ((event: XhrProgressEvent) => void) | null };
  onabort: (() => void) | null;
  onerror: (() => void) | null;
  onload: (() => void) | null;
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  getResponseHeader(name: string): string | null;
  abort(): void;
  send(body: unknown): void;
}

type XhrConstructor = new () => XhrInstance;

export function getXhrConstructor(): XhrConstructor | undefined {
  return (globalThis as { XMLHttpRequest?: XhrConstructor }).XMLHttpRequest;
}

/**
 * Sends a PUT upload via browser `XMLHttpRequest` so large uploads report
 * real byte progress. Returns a standard `Response` matching `fetch`.
 */
export function sendXhrUpload(
  XhrCtor: XhrConstructor,
  url: string,
  options: {
    headers: Record<string, string>;
    body: Exclude<NodeJobFileUploadBody, ReadableStream<Uint8Array>>;
    signal?: AbortSignal;
    onProgress: (progress: NodeJobFileTransferProgress) => void;
    errorPrefix: string;
  },
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XhrCtor();
    xhr.open('PUT', url);
    for (const [key, value] of Object.entries(options.headers)) {
      xhr.setRequestHeader(key, value);
    }

    const onAbort = () => xhr.abort();
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const cleanup = () => options.signal?.removeEventListener('abort', onAbort);

    xhr.upload.onprogress = (event) => {
      options.onProgress({
        loaded: event.loaded,
        total: event.lengthComputable ? event.total : undefined,
      });
    };
    xhr.onabort = () => {
      cleanup();
      reject(options.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    xhr.onerror = () => {
      cleanup();
      reject(new TypeError('Network request failed'));
    };
    xhr.onload = () => {
      cleanup();
      handleXhrLoad(xhr, options.errorPrefix, resolve, reject);
    };

    xhr.send(options.body);
  });
}

function handleXhrLoad(
  xhr: XhrInstance,
  errorPrefix: string,
  resolve: (response: Response) => void,
  reject: (error: Error) => void,
): void {
  const contentType = xhr.getResponseHeader('content-type') ?? '';
  const response = new Response(xhr.responseText, {
    status: xhr.status,
    headers: contentType ? { 'content-type': contentType } : undefined,
  });
  if (response.ok) {
    resolve(response);
    return;
  }
  let payload: unknown = xhr.responseText || undefined;
  if (contentType.includes('application/json')) {
    try {
      payload = JSON.parse(xhr.responseText);
    } catch {
      // keep text payload
    }
  }
  reject(errorFormatter(errorPrefix, payload, response));
}
