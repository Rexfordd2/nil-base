import http from "node:http";
import { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import {
  DOCUMENT_UPLOAD_TIMEOUT_MS,
  mimeTypeForFileName,
  putDocumentBytes,
} from "@/lib/storage/upload-attempt";

describe("document upload attempt", () => {
  it("keeps the eight-second storage deadline", () => {
    expect(DOCUMENT_UPLOAD_TIMEOUT_MS).toBe(8_000);
  });

  it("infers an allowed type when the browser omits one and rejects unknown names", () => {
    expect(mimeTypeForFileName("note.txt", "")).toBe("text/plain");
    expect(mimeTypeForFileName("note.PDF", "")).toBe("application/pdf");
    expect(mimeTypeForFileName("note.txt", "text/plain")).toBe("text/plain");
    expect(mimeTypeForFileName("payload.exe", "")).toBe("application/octet-stream");
  });

  it("stops a hung storage request instead of leaving the attempt open", async () => {
    const server = http.createServer(() => {
      // Accept the connection and never answer. This is the outage that
      // previously left a pending document row in place.
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    const started = Date.now();
    await expect(
      putDocumentBytes(`http://127.0.0.1:${port}/hung`, "text/plain", "fictional", 200),
    ).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(1_000);
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });

  it("fails immediately when storage refuses the connection", async () => {
    const started = Date.now();
    await expect(
      putDocumentBytes("http://127.0.0.1:9/missing", "text/plain", "fictional", 2_000),
    ).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(1_500);
  });
});
