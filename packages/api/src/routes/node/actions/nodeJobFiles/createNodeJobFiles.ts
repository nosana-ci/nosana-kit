import {
  buildFilesUrl,
  fetchJobFilesJson,
  fetchJobFilesRaw,
  parseDispositionFilename,
  parseOptionalHeaderInt,
  uploadJobFileWithProgress,
  wrapDownloadProgress,
} from './request.js';

import type {
  NodeJobContext,
  NodeJobFileDownload,
  NodeJobFileDownloadLink,
  NodeJobFileDownloadToken,
  NodeJobFileMkdirResult,
  NodeJobFileMoveResult,
  NodeJobFileRemoveResult,
  NodeJobFiles,
  NodeJobFilesChangesOptions,
  NodeJobFilesChangesResult,
  NodeJobFilesDownloadOptions,
  NodeJobFilesInfo,
  NodeJobFilesListOptions,
  NodeJobFilesListResult,
  NodeJobFilesMkdirOptions,
  NodeJobFilesMoveOptions,
  NodeJobFilesOpOptions,
  NodeJobFilesRemoveOptions,
  NodeJobFileStat,
  NodeJobFileUploadBody,
  NodeJobFileUploadResult,
  NodeJobFilesUploadOptions,
} from '../../types.js';

/**
 * Creates the `job.files` client for a running job's container filesystem.
 * All requests go directly to the job runtime sidecar (`https://<job>.<domain>/files*`)
 * using the job's signed owner authorization header.
 */
export function createNodeJobFiles(context: NodeJobContext): NodeJobFiles {
  return {
    info: (options) => getFilesInfo(context, options),
    list: (options) => listFiles(context, options),
    stat: (path, options) => statFile(context, path, options),
    changes: (options) => getFilesChanges(context, options),
    createDownloadUrl: (path, options) => createDownloadUrl(context, path, options),
    download: (path, options) => downloadContainerFile(context, path, options),
    upload: (path, content, options) => uploadContainerFile(context, path, content, options),
    mkdir: (path, options) => createDirectory(context, path, options),
    move: (from, to, options) => moveContainerPath(context, from, to, options),
    remove: (path, options) => removeContainerPath(context, path, options),
  };
}

async function getFilesInfo(
  context: NodeJobContext,
  options: NodeJobFilesOpOptions = {},
): Promise<NodeJobFilesInfo> {
  const { data } = await fetchJobFilesJson<NodeJobFilesInfo>(context, {
    method: 'GET',
    path: '/files/info',
    query: { op: options.op },
    signal: options.signal,
    errorPrefix: 'Failed to get container file info',
  });
  return data;
}

async function listFiles(
  context: NodeJobContext,
  options: NodeJobFilesListOptions = {},
): Promise<NodeJobFilesListResult> {
  const { data } = await fetchJobFilesJson<NodeJobFilesListResult>(context, {
    method: 'GET',
    path: '/files',
    query: {
      op: options.op,
      path: options.path,
      limit: options.limit,
      changes: options.changes,
    },
    signal: options.signal,
    errorPrefix: 'Failed to list container directory',
  });
  return data;
}

async function statFile(
  context: NodeJobContext,
  path: string,
  options: NodeJobFilesOpOptions = {},
): Promise<NodeJobFileStat> {
  const { data } = await fetchJobFilesJson<{ entry: NodeJobFileStat }>(context, {
    method: 'GET',
    path: '/files/stat',
    query: { op: options.op, path },
    signal: options.signal,
    errorPrefix: 'Failed to stat container path',
  });
  return data.entry;
}

async function getFilesChanges(
  context: NodeJobContext,
  options: NodeJobFilesChangesOptions = {},
): Promise<NodeJobFilesChangesResult> {
  const { data } = await fetchJobFilesJson<NodeJobFilesChangesResult>(context, {
    method: 'GET',
    path: '/files/changes',
    query: {
      op: options.op,
      fresh: options.fresh,
      prefix: options.prefix,
      limit: options.limit,
    },
    signal: options.signal,
    errorPrefix: 'Failed to get container filesystem changes',
  });
  return data;
}

async function createDownloadUrl(
  context: NodeJobContext,
  path: string,
  options: Omit<NodeJobFilesDownloadOptions, 'onProgress'> = {},
): Promise<NodeJobFileDownloadLink> {
  const { data, baseUrl } = await fetchJobFilesJson<NodeJobFileDownloadToken>(
    context,
    {
      method: 'POST',
      path: '/files/download-token',
      jsonBody: {
        op: options.op,
        path,
        disposition: options.disposition,
        maxBytes: options.maxBytes,
      },
      signal: options.signal,
      errorPrefix: 'Failed to create container download URL',
    },
  );
  return {
    ...data,
    url: buildFilesUrl(baseUrl, '/files/download', { token: data.token }),
  };
}

async function downloadContainerFile(
  context: NodeJobContext,
  path: string,
  options: NodeJobFilesDownloadOptions = {},
): Promise<NodeJobFileDownload> {
  const { response } = await fetchJobFilesRaw(context, {
    method: 'GET',
    path: '/files/download',
    query: {
      op: options.op,
      path,
      disposition: options.disposition,
      maxBytes: options.maxBytes,
    },
    signal: options.signal,
    errorPrefix: 'Failed to download container path',
  });

  const size = parseOptionalHeaderInt(response.headers.get('content-length'));
  const body = wrapDownloadProgress(response.body, size, options.onProgress);
  const progressResponse =
    body && body !== response.body
      ? new Response(body, { status: response.status, headers: response.headers })
      : response;

  return {
    response: progressResponse,
    filename: parseDispositionFilename(
      response.headers.get('content-disposition'),
      path,
    ),
    contentType:
      response.headers.get('content-type') ?? 'application/octet-stream',
    size,
    totalSize: parseOptionalHeaderInt(response.headers.get('x-file-total-size')),
    truncated: response.headers.get('x-file-truncated') === 'true',
    body: progressResponse.body,
    text: () => progressResponse.text(),
    blob: () => progressResponse.blob(),
    arrayBuffer: () => progressResponse.arrayBuffer(),
  };
}

async function uploadContainerFile(
  context: NodeJobContext,
  path: string,
  content: NodeJobFileUploadBody,
  options: NodeJobFilesUploadOptions = {},
): Promise<NodeJobFileUploadResult> {
  const response = await uploadJobFileWithProgress(context, {
    path: '/files/upload',
    query: {
      op: options.op,
      path,
      overwrite: options.overwrite,
    },
    headers: options.contentType
      ? { 'Content-Type': options.contentType }
      : undefined,
    body: content,
    signal: options.signal,
    onProgress: options.onProgress,
    errorPrefix: 'Failed to upload container file',
  });
  return (await response.json()) as NodeJobFileUploadResult;
}

async function createDirectory(
  context: NodeJobContext,
  path: string,
  options: NodeJobFilesMkdirOptions = {},
): Promise<NodeJobFileMkdirResult> {
  const { data } = await fetchJobFilesJson<NodeJobFileMkdirResult>(context, {
    method: 'POST',
    path: '/files/mkdir',
    jsonBody: {
      op: options.op,
      path,
      recursive: options.recursive,
    },
    signal: options.signal,
    errorPrefix: 'Failed to create container directory',
  });
  return data;
}

async function moveContainerPath(
  context: NodeJobContext,
  from: string,
  to: string,
  options: NodeJobFilesMoveOptions = {},
): Promise<NodeJobFileMoveResult> {
  const { data } = await fetchJobFilesJson<NodeJobFileMoveResult>(context, {
    method: 'POST',
    path: '/files/move',
    jsonBody: {
      op: options.op,
      from,
      to,
      overwrite: options.overwrite,
    },
    signal: options.signal,
    errorPrefix: 'Failed to move container path',
  });
  return data;
}

async function removeContainerPath(
  context: NodeJobContext,
  path: string,
  options: NodeJobFilesRemoveOptions = {},
): Promise<NodeJobFileRemoveResult> {
  const { data } = await fetchJobFilesJson<NodeJobFileRemoveResult>(context, {
    method: 'DELETE',
    path: '/files',
    query: {
      op: options.op,
      path,
      recursive: options.recursive,
    },
    signal: options.signal,
    errorPrefix: 'Failed to delete container path',
  });
  return data;
}
