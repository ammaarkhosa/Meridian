import "server-only";

type BodyFailure = { ok: false; status: 400 | 413 | 415; message: string };
type BodyResult = { ok: true; value: unknown; text: string } | BodyFailure;

/** Bound actual bytes, including chunked requests with no Content-Length. */
export async function readJsonBody(
  request: Request | Response,
  maxBytes: number,
): Promise<BodyResult> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    return { ok: false, status: 415, message: "Expected application/json." };
  }
  const oversized: BodyFailure = { ok: false, status: 413, message: "JSON payload too large." };
  const invalid: BodyFailure = { ok: false, status: 400, message: "Invalid JSON request payload." };
  if (Number(request.headers.get("content-length")) > maxBytes) return oversized;
  const body = request.body;
  if (!body || body.locked) return invalid;
  const reader = body.getReader();
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return oversized;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, value: JSON.parse(text) as unknown, text };
  } catch {
    return invalid;
  } finally {
    reader.releaseLock();
  }
}
