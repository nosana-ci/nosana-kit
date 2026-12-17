import createClient from 'openapi-fetch';
import { Mock, vi } from 'vitest';

import { createMockClient } from '../../../../tests/mockFactory.js';
import { isNosanaApiError } from '../../../utils/errorFormatter.js';
import {
  JOB_RUNTIME_UNAVAILABLE_CODE,
  parseDispositionFilename,
} from '../actions/nodeJobFiles/request.js';
import { JOB, NODE, nodeApi } from './fixtures.js';

const NODE_URL = `https://${NODE}.node.k8s.dev.nos.ci`;
const SIDECAR_URL = `https://${JOB}.node.k8s.dev.nos.ci`;

let fetchMock: ReturnType<typeof vi.fn>;

function installFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
  sidecarPresent = true,
) {
  fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === `${SIDECAR_URL}/`) {
      return sidecarPresent
        ? new Response(JSON.stringify(JOB))
        : new Response('Not Found', { status: 404 });
    }
    return handler(url, init);
  });
  vi.stubGlobal('fetch', fetchMock);
}

beforeEach(() => {
  const clients: Record<string, ReturnType<typeof createMockClient>> = {
    [NODE_URL]: createMockClient(),
    [SIDECAR_URL]: createMockClient(),
  };
  (createClient as Mock).mockImplementation(({ baseUrl }: { baseUrl: string }) => {
    return clients[baseUrl] ?? createMockClient();
  });
});

afterEach(() => {
  (createClient as Mock).mockImplementation(() => global.TEST_MOCK_CLIENT);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const files = () => nodeApi().job(JOB).files;

describe('node job files', () => {
  it('rejects with 503 NosanaApiError when the job has no runtime sidecar', async () => {
    installFetch(() => new Response('should not be called'), false);

    try {
      await files().info();
      expect.unreachable('Expected 503 error');
    } catch (error) {
      expect(isNosanaApiError(error)).toBe(true);
      if (isNosanaApiError(error)) {
        expect(error.statusCode).toBe(503);
        expect(error.code).toBe(JOB_RUNTIME_UNAVAILABLE_CODE);
        expect(error.retryAfter).toBe(30);
        expect(error.message).toContain('sidecar');
      }
    }

    // Only the sidecar liveness probe ran; no /files request reached the node host.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`${SIDECAR_URL}/`, expect.anything());
  });

  it('fetches info, list, stat, and changes from the flat Job API with job-bound auth', async () => {
    installFetch((url, init) => {
      expect((init?.headers as Record<string, string>)['Authorization']).toBe(`${JOB}:signed`);
      if (url.startsWith(`${SIDECAR_URL}/files/info`)) {
        return Response.json({
          workingDir: '/workspace',
          user: 'node',
          mounts: [{ destination: '/mnt/data', type: 'bind', readonly: false }],
        });
      }
      if (url.startsWith(`${SIDECAR_URL}/files/stat`)) {
        return Response.json({
          entry: {
            name: 'train.py',
            path: '/app/train.py',
            type: 'file',
            size: 42,
            mode: '0644',
            mtime: '2026-12-17T12:00:00.000Z',
          },
        });
      }
      if (url.startsWith(`${SIDECAR_URL}/files/changes`)) {
        return Response.json({
          changes: [{ path: '/app/out.bin', kind: 'added' }],
          truncated: true,
        });
      }
      return Response.json({
        path: '/app',
        truncated: false,
        entries: [
          {
            name: 'train.py',
            path: '/app/train.py',
            type: 'file',
            size: 42,
            mode: '0644',
            mtime: '2026-12-17T12:00:00.000Z',
            change: 'modified',
          },
        ],
      });
    });

    const jobFiles = files();
    expect(await jobFiles.info({ op: 'trainer' })).toEqual({
      workingDir: '/workspace',
      user: 'node',
      mounts: [{ destination: '/mnt/data', type: 'bind', readonly: false }],
    });
    expect(
      await jobFiles.list({ op: 'trainer', path: '/app', limit: 50, changes: true }),
    ).toMatchObject({ path: '/app', entries: [{ name: 'train.py', change: 'modified' }] });
    expect(await jobFiles.stat('/app/train.py', { op: 'trainer' })).toMatchObject({
      name: 'train.py',
      size: 42,
    });
    expect(
      await jobFiles.changes({ op: 'trainer', fresh: true, prefix: '/app', limit: 10 }),
    ).toEqual({
      changes: [{ path: '/app/out.bin', kind: 'added' }],
      truncated: true,
    });

    const requestedUrls = fetchMock.mock.calls.slice(1).map(([url]) => url);
    expect(requestedUrls).toEqual([
      `${SIDECAR_URL}/files/info?op=trainer`,
      `${SIDECAR_URL}/files?op=trainer&path=%2Fapp&limit=50&changes=true`,
      `${SIDECAR_URL}/files/stat?op=trainer&path=%2Fapp%2Ftrain.py`,
      `${SIDECAR_URL}/files/changes?op=trainer&fresh=true&prefix=%2Fapp&limit=10`,
    ]);
  });

  it('creates ready-to-use browser download URLs and streams inline/truncated previews', async () => {
    installFetch((url, init) => {
      if (url === `${SIDECAR_URL}/files/download-token`) {
        expect(init?.method).toBe('POST');
        expect(JSON.parse(String(init?.body))).toEqual({
          op: 'trainer',
          path: '/app/model.pt',
          disposition: 'attachment',
        });
        return Response.json(
          { token: 'tok+123/abc', expiresAt: '2026-12-17T14:01:00.000Z' },
          { status: 201 },
        );
      }
      return new Response('hello', {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition':
            "inline; filename=\"report.log\"; filename*=UTF-8''report%20%281%29.log",
          'Content-Length': '5',
          'X-File-Truncated': 'true',
          'X-File-Total-Size': '1024',
        },
      });
    });

    const jobFiles = files();
    const link = await jobFiles.createDownloadUrl('/app/model.pt', {
      op: 'trainer',
      disposition: 'attachment',
    });
    expect(link).toEqual({
      token: 'tok+123/abc',
      expiresAt: '2026-12-17T14:01:00.000Z',
      url: `${SIDECAR_URL}/files/download?token=tok%2B123%2Fabc`,
    });

    const preview = await jobFiles.download('/app/report (1).log', {
      op: 'trainer',
      disposition: 'inline',
      maxBytes: 5,
    });
    expect(preview.filename).toBe('report (1).log');
    expect(preview.contentType).toBe('text/plain; charset=utf-8');
    expect(preview.size).toBe(5);
    expect(preview.totalSize).toBe(1024);
    expect(preview.truncated).toBe(true);
    expect(await preview.text()).toBe('hello');
  });

  it('uploads raw bytes, creates dirs, moves paths, deletes paths, and formats API errors', async () => {
    installFetch((url, init) => {
      if (url.startsWith(`${SIDECAR_URL}/files/upload`)) {
        expect(init?.method).toBe('PUT');
        expect(init?.body).toBe('{"ok":true}');
        expect((init?.headers as Record<string, string>)['Content-Type']).toBe(
          'application/json',
        );
        return Response.json(
          { uploaded: true, path: '/app/config.json', bytesWritten: 11 },
          { status: 201 },
        );
      }
      if (url === `${SIDECAR_URL}/files/mkdir`) {
        expect(JSON.parse(String(init?.body))).toEqual({
          op: 'trainer',
          path: '/app/out',
          recursive: true,
        });
        return Response.json({ created: true, path: '/app/out' }, { status: 201 });
      }
      if (url === `${SIDECAR_URL}/files/move`) {
        expect(JSON.parse(String(init?.body))).toEqual({
          from: '/app/a.txt',
          to: '/app/b.txt',
          overwrite: true,
        });
        return Response.json({
          moved: true,
          from: '/app/a.txt',
          to: '/app/b.txt',
        });
      }
      if (init?.method === 'DELETE') {
        return Response.json(
          { error: "Cannot delete '/mnt' because it contains mount '/mnt/data'" },
          { status: 409 },
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const jobFiles = files();
    expect(
      await jobFiles.upload('/app/config.json', '{"ok":true}', {
        op: 'trainer',
        overwrite: true,
        contentType: 'application/json',
      }),
    ).toEqual({ uploaded: true, path: '/app/config.json', bytesWritten: 11 });

    expect(
      await jobFiles.mkdir('/app/out', { op: 'trainer', recursive: true }),
    ).toEqual({ created: true, path: '/app/out' });

    expect(
      await jobFiles.move('/app/a.txt', '/app/b.txt', { overwrite: true }),
    ).toEqual({ moved: true, from: '/app/a.txt', to: '/app/b.txt' });

    try {
      await jobFiles.remove('/mnt', { recursive: true });
      expect.unreachable('Expected 409 error');
    } catch (error) {
      expect(isNosanaApiError(error)).toBe(true);
      if (isNosanaApiError(error)) {
        expect(error.statusCode).toBe(409);
        expect(error.message).toContain('/mnt/data');
      }
    }
  });

  it('sets duplex: half for ReadableStream uploads and validates Node Request acceptance', async () => {
    installFetch((url, init) => {
      // Prove Node 22 Request accepts the exact init without throwing a duplex error.
      const req = new Request(url, init);
      expect(req.method).toBe('PUT');
      expect((init as { duplex?: string })?.duplex).toBe('half');
      return Response.json(
        { uploaded: true, path: '/app/stream.bin', bytesWritten: 6 },
        { status: 201 },
      );
    });

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3, 4, 5, 6]));
        controller.close();
      },
    });
    const res = await files().upload('/app/stream.bin', stream);
    expect(res).toEqual({
      uploaded: true,
      path: '/app/stream.bin',
      bytesWritten: 6,
    });
  });

  it('fails fast on missing signer or pre-aborted AbortSignal without probing sidecar', async () => {
    installFetch(() => new Response('should not be called'));

    await expect(nodeApi(null).job(JOB).files.info()).rejects.toThrow(
      'wallet or authorization provider',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const ac = new AbortController();
    ac.abort(new Error('cancelled'));
    await expect(files().list({ signal: ac.signal })).rejects.toThrow('cancelled');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards maxBytes in createDownloadUrl, reports download progress, and formats plain-text 401', async () => {
    installFetch((url, init) => {
      if (url === `${SIDECAR_URL}/files/download-token`) {
        expect(JSON.parse(String(init?.body))).toEqual({
          op: 'trainer',
          path: '/app/train.log',
          disposition: 'inline',
          maxBytes: 1024,
        });
        return Response.json(
          { token: 'tok', expiresAt: '2026-12-17T14:01:00.000Z' },
          { status: 201 },
        );
      }
      if (url.includes('expired')) {
        return new Response('Unauthorized Request', { status: 401 });
      }
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('abc'));
          controller.enqueue(new TextEncoder().encode('defg'));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain',
          'Content-Length': '7',
        },
      });
    });

    const jobFiles = files();
    const link = await jobFiles.createDownloadUrl('/app/train.log', {
      op: 'trainer',
      disposition: 'inline',
      maxBytes: 1024,
    });
    expect(link.url).toBe(`${SIDECAR_URL}/files/download?token=tok`);

    const progressEvents: Array<{ loaded: number; total?: number }> = [];
    const dl = await jobFiles.download('/app/train.log', {
      onProgress: (p) => progressEvents.push(p),
    });
    expect(await dl.text()).toBe('abcdefg');
    expect(progressEvents).toEqual([
      { loaded: 3, total: 7 },
      { loaded: 7, total: 7 },
    ]);

    try {
      await jobFiles.download('/app/expired');
      expect.unreachable('Expected 401 error');
    } catch (error) {
      expect(isNosanaApiError(error)).toBe(true);
      if (isNosanaApiError(error)) {
        expect(error.statusCode).toBe(401);
        expect(error.message).toContain('Unauthorized Request');
      }
    }
  });

  it('sanitizes hostile, language-tagged, unquoted, and missing Content-Disposition filenames', () => {
    expect(
      parseDispositionFilename(
        "attachment; filename*=UTF-8''..%2F..%2Fetc%2Fpasswd",
        '/app/safe.txt',
      ),
    ).toBe('passwd');
    expect(
      parseDispositionFilename(
        'attachment; filename="..\\..\\evil\r\n.txt"',
        '/app/safe.txt',
      ),
    ).toBe('evil.txt');
    expect(
      parseDispositionFilename(
        "inline; filename*=UTF-8'en'hello%20world.txt",
        '/app/fallback.txt',
      ),
    ).toBe('hello world.txt');
    expect(
      parseDispositionFilename('attachment; filename=plain.log', '/app/x'),
    ).toBe('plain.log');
    expect(
      parseDispositionFilename('attachment; filename=".."', '/app/fallback.bin'),
    ).toBe('fallback.bin');
    expect(parseDispositionFilename(null, '/')).toBe('download');
  });
});
