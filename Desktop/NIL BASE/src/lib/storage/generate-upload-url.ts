/**
 * generateUploadUrl — returns a pre-signed S3 PUT URL.
 *
 * The client uploads the file directly to S3 using this URL.
 * The server never receives the file bytes.
 *
 * Requires environment variables: S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID,
 * AWS_SECRET_ACCESS_KEY. Optionally S3_ENDPOINT for non-AWS providers (MinIO/R2).
 *
 * Throws ServiceError if the bucket is not configured.
 */
import { ServiceError } from "@/lib/errors";

export async function generateUploadUrl(params: {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<{ uploadUrl: string; expiresAt: Date }> {
  const bucket = process.env.S3_BUCKET;
  const region = process.env.S3_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const endpoint = process.env.S3_ENDPOINT;

  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new ServiceError(
      "Storage",
      "Object storage is not configured. Set S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.",
    );
  }

  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");

  const client = new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });

  const expiresInSeconds = 900; // 15 minutes
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: params.storageKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
  });

  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  return { uploadUrl, expiresAt };
}
