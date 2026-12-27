import { readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join, posix, resolve, sep } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

export interface StaticFile {
  body: Buffer;
  contentType: string;
  cacheControl: string;
  size: number;
}

export type StaticLookup = { kind: "file"; file: StaticFile } | { kind: "invalid" };

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const IMMUTABLE_ASSET_CACHE = "public, max-age=31536000, immutable";
const HTML_CACHE = "no-cache";

export function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

export function cacheControlFor(pathname: string): string {
  return pathname.startsWith("/assets/") ? IMMUTABLE_ASSET_CACHE : HTML_CACHE;
}

function rawPathname(rawUrl: string): string {
  const queryIndex = rawUrl.indexOf("?");

  return queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
}

export function isApiPath(rawUrl: string): boolean {
  const raw = rawPathname(rawUrl);
  let decoded: string;

  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return false;
  }

  if (!decoded.startsWith("/")) {
    return false;
  }

  const pathname = posix.normalize(decoded);

  return (
    pathname === "/v1" ||
    pathname.startsWith("/v1/") ||
    pathname === "/health" ||
    pathname.startsWith("/health/")
  );
}

function decodeStaticPath(pathname: string): string | null {
  if (!pathname.startsWith("/")) {
    return null;
  }

  let decoded: string;

  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  if (decoded.includes("\0") || decoded.includes("\\")) {
    return null;
  }

  if (decoded.split("/").includes("..")) {
    return null;
  }

  return decoded;
}

function fileErrorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

function sendStaticFile(
  request: FastifyRequest,
  reply: FastifyReply,
  file: StaticFile,
): FastifyReply {
  reply.header("content-type", file.contentType);
  reply.header("cache-control", file.cacheControl);
  reply.header("content-length", String(file.size));

  if (request.method === "HEAD") {
    return reply.code(200).send();
  }

  return reply.code(200).send(file.body);
}

/**
 * Resolves a request path against a built client directory. Missing files fall back to the
 * SPA's index.html; traversal attempts and symlinks that leave the root are rejected.
 */
export class StaticSite {
  readonly root: string;
  private readonly indexBody: Buffer;

  constructor(rootDirectory: string) {
    this.root = realpathSync(resolve(rootDirectory));

    const indexPath = join(this.root, "index.html");
    let realIndexPath: string;

    try {
      realIndexPath = realpathSync(indexPath);
    } catch (error) {
      throw new Error(`The static client directory must contain index.html: ${this.root}`, {
        cause: error,
      });
    }

    if (realIndexPath !== this.root && !realIndexPath.startsWith(this.root + sep)) {
      throw new Error(
        `The static client's index.html must stay inside the client directory: ${realIndexPath}`,
      );
    }

    if (!statSync(realIndexPath).isFile()) {
      throw new Error(`The static client directory must contain index.html: ${this.root}`);
    }

    this.indexBody = readFileSync(realIndexPath);
  }

  lookup(rawUrl: string): StaticLookup {
    const pathname = rawPathname(rawUrl);
    const decoded = decodeStaticPath(pathname);

    if (decoded === null) {
      return { kind: "invalid" };
    }

    const relative = decoded.replace(/^\/+/, "");
    const candidate = resolve(this.root, relative);

    if (candidate !== this.root && !candidate.startsWith(this.root + sep)) {
      return { kind: "invalid" };
    }

    const result = this.readFile(candidate, pathname);

    if (result === "invalid") {
      return { kind: "invalid" };
    }

    if (result === null) {
      return { kind: "file", file: this.indexFile() };
    }

    return { kind: "file", file: result };
  }

  private readFile(candidate: string, pathname: string): StaticFile | "invalid" | null {
    let info;

    try {
      info = statSync(candidate);
    } catch (error) {
      const code = fileErrorCode(error);

      if (code === "ENOENT" || code === "ENOTDIR") {
        return null;
      }

      throw error;
    }

    if (!info.isFile()) {
      return null;
    }

    let realPath: string;

    try {
      realPath = realpathSync(candidate);
    } catch (error) {
      const code = fileErrorCode(error);

      if (code === "ENOENT" || code === "ENOTDIR") {
        return null;
      }

      throw error;
    }

    if (realPath !== this.root && !realPath.startsWith(this.root + sep)) {
      return "invalid";
    }

    const body = readFileSync(realPath);
    return {
      body,
      contentType: contentTypeFor(realPath),
      cacheControl: cacheControlFor(pathname),
      size: body.length,
    };
  }

  private indexFile(): StaticFile {
    return {
      body: this.indexBody,
      contentType: "text/html; charset=utf-8",
      cacheControl: HTML_CACHE,
      size: this.indexBody.length,
    };
  }
}

/**
 * Installs the static client as the not-found handler. Registered API routes (including their
 * 404s) keep Fastify's normal JSON behavior; only unmatched non-API GET/HEAD requests get files
 * or the SPA fallback.
 */
export function installStaticSite(app: FastifyInstance, site: StaticSite): void {
  app.setNotFoundHandler((request, reply) => {
    const rawUrl = request.raw.url ?? request.url;
    const isRead = request.method === "GET" || request.method === "HEAD";

    if (isRead && !isApiPath(rawUrl)) {
      const result = site.lookup(rawUrl);

      if (result.kind === "invalid") {
        return reply.code(400).send({
          error: "The request path is invalid.",
          code: "invalid_path",
        });
      }

      return sendStaticFile(request, reply, result.file);
    }

    return reply.code(404).send({
      message: `Route ${request.method}:${rawUrl} not found`,
      error: "Not Found",
      statusCode: 404,
    });
  });
}
