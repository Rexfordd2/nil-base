/**
 * Direct-to-storage upload attempt.
 * The browser or server sends bytes to a signed URL and must stop if storage
 * does not answer. A pending metadata row is abandoned by the caller.
 */
export const DOCUMENT_UPLOAD_TIMEOUT_MS = 8_000;

export function mimeTypeForFileName(filename: string, browserType: string): string {
  if (browserType) return browserType;
  const name = filename.toLowerCase();
  if (name.endsWith(".txt")) return "text/plain";
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".doc")) return "application/msword";
  if (name.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return "application/octet-stream";
}

export async function putDocumentBytes(
  url: string,
  mimeType: string,
  body: BodyInit,
  timeoutMs: number = DOCUMENT_UPLOAD_TIMEOUT_MS,
): Promise<Response> {
  return fetch(url, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
}
