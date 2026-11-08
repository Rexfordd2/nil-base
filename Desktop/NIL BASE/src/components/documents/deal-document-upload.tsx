"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mimeTypeForFileName, putDocumentBytes } from "@/lib/storage/upload-attempt";
import {
  abandonPendingUploadAction,
  confirmUploadAction,
  requestUploadUrlAction,
} from "@/modules/deal-documents/actions";

export function DealDocumentUpload({
  orgId,
  dealId,
  athleteId,
}: {
  orgId: string;
  dealId: string;
  athleteId: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || file.size === 0) {
      setMessage("Choose a file.");
      return;
    }
    setPending(true);
    setMessage(null);
    const mimeType = mimeTypeForFileName(file.name, file.type);
    const payload = new FormData();
    payload.set("filename", file.name);
    payload.set("mimeType", mimeType);
    payload.set("sizeBytes", String(file.size));
    payload.set("athleteId", athleteId);
    payload.set("dealId", dealId);
    const requested = await requestUploadUrlAction(orgId, payload);
    if (!requested.data) {
      setPending(false);
      setMessage(requested.error ?? "Upload was rejected.");
      return;
    }
    let stored: Response;
    try {
      stored = await putDocumentBytes(requested.data.uploadUrl, mimeType, file);
    } catch {
      await abandonPendingUploadAction(orgId, requested.data.documentId);
      setPending(false);
      setMessage("The file was not stored. The deal record was not changed.");
      return;
    }
    if (!stored.ok) {
      await abandonPendingUploadAction(orgId, requested.data.documentId);
      setPending(false);
      setMessage("The file was not stored. The deal record was not changed.");
      return;
    }
    const confirmed = await confirmUploadAction(orgId, requested.data.documentId);
    setPending(false);
    if (!confirmed.data) {
      setMessage(confirmed.error ?? "The file was stored, but confirmation did not finish.");
      return;
    }
    setMessage("Document stored for this organization.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-2">
      <label htmlFor="deal-document" className="block text-xs font-medium text-gray-700">
        Supporting document
      </label>
      <input id="deal-document" name="file" type="file" required className="block text-sm" />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 disabled:text-gray-400"
      >
        {pending ? "Uploading" : "Upload document"}
      </button>
      {message ? <p className="text-sm text-gray-600">{message}</p> : null}
    </form>
  );
}
