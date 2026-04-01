/**
 * Athlete portal task detail + evidence upload — /portal/tasks/[taskId]
 *
 * Shows a single task and:
 * - For MISSING_EVIDENCE tasks: a form to submit a file upload.
 *   The server issues a pre-signed PUT URL; the client uploads directly to S3.
 * - For APPROVAL_REQUIRED tasks: a single approve button.
 *
 * No direct Prisma calls here. All writes via server actions.
 */
"use client";

import { use, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { submitMissingItemEvidenceAction, approveAthleteActionAction } from "@/modules/portal/actions";

const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/png",
];

type PageProps = {
  params: Promise<{
    taskId: string;
  }>;
};

export default function TaskDetailPage({ params }: PageProps) {
  const { taskId } = use(params);
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";
  const dealId = searchParams.get("dealId") ?? "";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleEvidenceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !orgId || !dealId) return;
    setError(null);
    setStatus("Requesting upload URL...");
    setUploading(true);

    try {
      const result = await submitMissingItemEvidenceAction(
        orgId,
        taskId,
        dealId,
        file.name,
        file.type,
        file.size,
      );

      if (result.error || !result.data) {
        setError(result.error ?? "Failed to get upload URL.");
        setUploading(false);
        return;
      }

      setStatus("Uploading to storage...");

      const uploadResp = await fetch(result.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadResp.ok) {
        setError(`Upload failed with HTTP ${uploadResp.status}.`);
        setUploading(false);
        return;
      }

      setStatus("Submitted successfully.");
      setUploading(false);
      startTransition(() => {
        router.push(`/portal/tasks?orgId=${orgId}`);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
      setUploading(false);
    }
  }

  async function handleApprove() {
    setError(null);
    setStatus("Approving...");
    startTransition(async () => {
      const result = await approveAthleteActionAction(orgId, taskId, dealId);
      if (result.error) {
        setError(result.error);
        setStatus(null);
        return;
      }
      router.push(`/portal/tasks?orgId=${orgId}`);
    });
  }

  if (!orgId || !dealId) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        <p className="text-sm text-gray-500">Invalid portal link. Missing orgId or dealId.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <a href={`/portal/tasks?orgId=${orgId}`} className="text-xs text-gray-500 hover:text-gray-700">
          ← Back to tasks
        </a>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">Submit evidence</h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload a file that fulfills the requested item for this task.
          Accepted types: PDF, Word, plain text, JPEG, PNG (max 50 MB).
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {status && !error && (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3">
          <p className="text-sm text-blue-700">{status}</p>
        </div>
      )}

      {/* Evidence upload form */}
      <form onSubmit={handleEvidenceSubmit} className="rounded-lg border bg-white p-6 space-y-4">
        <div>
          <label htmlFor="file-upload" className="block text-sm font-medium text-gray-700">
            Select file
          </label>
          <input
            id="file-upload"
            type="file"
            accept={ALLOWED_TYPES.join(",")}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-2 block w-full text-sm text-gray-600 file:mr-4 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
            required
          />
        </div>

        {file && (
          <p className="text-xs text-gray-500">
            {file.name} · {(file.size / 1024).toFixed(1)} KB
          </p>
        )}

        <button
          type="submit"
          disabled={uploading || isPending || !file}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? "Uploading..." : "Submit evidence"}
        </button>
      </form>

      {/* Approve button for approval-required tasks */}
      <div className="rounded-lg border bg-white p-6">
        <p className="text-sm font-medium text-gray-900">Approve action</p>
        <p className="mt-1 text-sm text-gray-500">
          If this task requires your explicit approval instead of a file upload, use the button below.
        </p>
        <button
          onClick={handleApprove}
          disabled={isPending}
          className="mt-4 rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
        >
          {isPending ? "Approving..." : "Approve"}
        </button>
      </div>
    </div>
  );
}
