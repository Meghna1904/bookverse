import type { IncomingMessage, ServerResponse } from "node:http";

const origin = "https://api.bigbookapi.com";
const allowed = /^\/(search-books|search-authors|\d{1,10}(\/similar)?)$/;

export const isAllowedPath = (path: string) => allowed.test(path);

/** Build the upstream URL without the local `path` parameter, so the API key never reaches the browser. */
export function upstreamUrl(path: string, parameters: URLSearchParams) {
  const target = new URL(`${origin}${path}`);
  parameters.forEach((value, name) => { if (name !== "path") target.searchParams.append(name, value); });
  return target;
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.setHeader("cache-control", "no-store");
  response.end(JSON.stringify(body));
}

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== "GET") return send(response, 405, { error: "Use GET." });
  const key = process.env.BIGBOOK_API_KEY;
  if (!key) return send(response, 500, { error: "BIGBOOK_API_KEY is not set." });
  const url = new URL(request.url ?? "/", "http://localhost");
  const path = url.searchParams.get("path") ?? "/search-books";
  if (!isAllowedPath(path)) return send(response, 400, { error: "Unsupported path." });
  try {
    const upstream = await fetch(upstreamUrl(path, url.searchParams), {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(9000),
    });
    const body = await upstream.text();
    response.statusCode = upstream.status;
    response.setHeader("content-type", "application/json");
    // Book records are cached on the edge for 30 minutes, well inside the free daily quota.
    response.setHeader("cache-control", upstream.ok ? "public, s-maxage=1800, stale-while-revalidate=600" : "no-store");
    const left = upstream.headers.get("x-api-quota-left");
    if (left) response.setHeader("x-api-quota-left", left);
    response.end(body);
  } catch {
    send(response, 502, { error: "Big Book API is unavailable." });
  }
}
