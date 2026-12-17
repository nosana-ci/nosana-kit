import type { NodeJobRequestOptions } from './types.js';

export type NodeJobFileType = 'file' | 'directory' | 'symlink' | 'other';

export type NodeJobSymlinkTargetType = 'file' | 'directory' | 'other' | 'broken';

export type NodeJobFileChangeKind = 'added' | 'modified' | 'deleted';

export type NodeJobFileDownloadDisposition = 'attachment' | 'inline';

export interface NodeJobFileEntry {
  name: string;
  path: string;
  type: NodeJobFileType;
  size: number;
  /** Octal permission string (e.g. `'0644'`, `'0755'`). */
  mode: string;
  /** ISO 8601 UTC modification time, or `null` when unavailable. */
  mtime: string | null;
  symlinkTarget?: string;
  /** Kind of entry a symlink resolves to (`'directory'` opens as a folder). */
  symlinkTargetType?: NodeJobSymlinkTargetType;
  /** Layer diff badge relative to the base image, when `changes: true`. */
  change?: NodeJobFileChangeKind;
}

export interface NodeJobFileStat {
  name: string;
  path: string;
  type: NodeJobFileType;
  size: number;
  mode: string;
  mtime: string | null;
  symlinkTarget?: string;
}

export interface NodeJobFilesListResult {
  path: string;
  entries: NodeJobFileEntry[];
  truncated: boolean;
}

export interface NodeJobFileChange {
  path: string;
  kind: NodeJobFileChangeKind;
}

export interface NodeJobFilesChangesResult {
  changes: NodeJobFileChange[];
  truncated: boolean;
}

export interface NodeJobFileMount {
  destination: string;
  type: string;
  readonly: boolean;
}

export interface NodeJobFilesInfo {
  workingDir: string;
  /** Configured container user (`Config.User`, or `'root'` when unset). */
  user: string;
  mounts: NodeJobFileMount[];
}

export interface NodeJobFileDownloadToken {
  token: string;
  expiresAt: string;
}

export interface NodeJobFileDownloadLink extends NodeJobFileDownloadToken {
  /** Ready-to-use browser URL (`https://<job>.<domain>/files/download?token=...`). */
  url: string;
}

export interface NodeJobFileDownload {
  /** Underlying fetch Response for full header/stream control. */
  response: Response;
  filename: string;
  contentType: string;
  size?: number;
  /** Full file size when `maxBytes` truncated the response stream. */
  totalSize?: number;
  truncated: boolean;
  body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
  blob(): Promise<Blob>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * Browser and Node body types accepted for raw file uploads.
 * Prefer `File`/`Blob` (or `fs.openAsBlob` in Node) for universal streaming
 * uploads; `ReadableStream` bodies require `duplex: 'half'` (set automatically)
 * and are only supported in Node 18+ and Chromium over HTTP/2.
 * @group @nosana/api
 */
export type NodeJobFileUploadBody =
  | Blob
  | ArrayBuffer
  | ArrayBufferView
  | ReadableStream<Uint8Array>
  | string;

/**
 * Byte progress snapshot reported by `upload` and `download` `onProgress` callbacks.
 * @group @nosana/api
 */
export interface NodeJobFileTransferProgress {
  loaded: number;
  total?: number;
}

export interface NodeJobFileUploadResult {
  uploaded: true;
  path: string;
  bytesWritten: number;
}

export interface NodeJobFileMkdirResult {
  created: true;
  path: string;
}

export interface NodeJobFileMoveResult {
  moved: true;
  from: string;
  to: string;
}

export interface NodeJobFileRemoveResult {
  deleted: true;
  path: string;
}

export interface NodeJobFilesOpOptions extends NodeJobRequestOptions {
  /** Operation id within the job; required when multiple containers run. */
  op?: string;
}

export interface NodeJobFilesListOptions extends NodeJobFilesOpOptions {
  /** Absolute POSIX directory path inside the container (defaults to `'/'`). */
  path?: string;
  /** Maximum entries to return (1..5000, defaults to 1000). */
  limit?: number;
  /** Include writable-layer `added` / `modified` diff badges. */
  changes?: boolean;
}

export interface NodeJobFilesChangesOptions extends NodeJobFilesOpOptions {
  /** Bypass the sidecar's short TTL diff cache. */
  fresh?: boolean;
  /** Limit diff entries to a path prefix (e.g. `'/app'`). */
  prefix?: string;
  /** Maximum diff entries to return (default `5000`, max `20000`). */
  limit?: number;
}

export interface NodeJobFilesDownloadOptions extends NodeJobFilesOpOptions {
  /** `'attachment'` (default) or `'inline'` for safe in-browser previews. */
  disposition?: NodeJobFileDownloadDisposition;
  /** Byte cap for previewing large files without transferring the whole file. */
  maxBytes?: number;
  /** Optional byte-progress callback invoked as download chunks are read. */
  onProgress?: (progress: NodeJobFileTransferProgress) => void;
}

export interface NodeJobFilesUploadOptions extends NodeJobFilesOpOptions {
  /** Replace an existing file when `true` (defaults to `false`, returning `409`). */
  overwrite?: boolean;
  /** Optional `Content-Type` header sent with the upload body. */
  contentType?: string;
  /**
   * Optional byte-progress callback. Uses `XMLHttpRequest` in browsers when
   * supplied; falls back to `fetch` in environments without `XMLHttpRequest`.
   */
  onProgress?: (progress: NodeJobFileTransferProgress) => void;
}

export interface NodeJobFilesMkdirOptions extends NodeJobFilesOpOptions {
  /** Create missing parent directories (`mkdir -p`); defaults to `false`. */
  recursive?: boolean;
}

export interface NodeJobFilesMoveOptions extends NodeJobFilesOpOptions {
  /** Replace an existing destination file; defaults to `false` (`409`). */
  overwrite?: boolean;
}

export interface NodeJobFilesRemoveOptions extends NodeJobFilesOpOptions {
  /** Recursively remove a non-empty directory; defaults to `false`. */
  recursive?: boolean;
}

/**
 * Container filesystem browser and transfer API served directly by a running
 * job's runtime sidecar (`https://<job>.<domain>/files*`). Never falls back to
 * the node host.
 * @group @nosana/api
 */
export interface NodeJobFiles {
  /** Container filesystem context (`workingDir`, `user`, `mounts`). */
  info(options?: NodeJobFilesOpOptions): Promise<NodeJobFilesInfo>;
  /** Lists entries in a container directory (`path` defaults to `'/'`). */
  list(options?: NodeJobFilesListOptions): Promise<NodeJobFilesListResult>;
  /** Returns metadata for a single container path (works on distroless images). */
  stat(path: string, options?: NodeJobFilesOpOptions): Promise<NodeJobFileStat>;
  /** Returns writable-layer filesystem diff entries (`added`/`modified`/`deleted`). */
  changes(options?: NodeJobFilesChangesOptions): Promise<NodeJobFilesChangesResult>;
  /**
   * Issues a 60-second, single-use download token and returns a ready-to-use
   * browser URL so large downloads stream natively without JS Blob buffering.
   * Generate on click — tokens expire after 60 s and cannot be replayed (for
   * inline previews such as images/text, prefer {@link download} with
   * `disposition: 'inline'` and `maxBytes`).
   */
  createDownloadUrl(
    path: string,
    options?: Omit<NodeJobFilesDownloadOptions, 'onProgress'>,
  ): Promise<NodeJobFileDownloadLink>;
  /** Downloads a file (raw stream) or directory (`.tar.gz`) directly with auth headers. */
  download(
    path: string,
    options?: NodeJobFilesDownloadOptions,
  ): Promise<NodeJobFileDownload>;
  /** Uploads raw bytes / `File` / `Blob` / `string` to `path` inside the container. */
  upload(
    path: string,
    content: NodeJobFileUploadBody,
    options?: NodeJobFilesUploadOptions,
  ): Promise<NodeJobFileUploadResult>;
  /** Creates a directory (`recursive` defaults to `false`). */
  mkdir(path: string, options?: NodeJobFilesMkdirOptions): Promise<NodeJobFileMkdirResult>;
  /** Renames or moves a file or directory (`overwrite` defaults to `false`). */
  move(
    from: string,
    to: string,
    options?: NodeJobFilesMoveOptions,
  ): Promise<NodeJobFileMoveResult>;
  /** Removes a file, empty directory, or subtree (`recursive` defaults to `false`). */
  remove(path: string, options?: NodeJobFilesRemoveOptions): Promise<NodeJobFileRemoveResult>;
}
