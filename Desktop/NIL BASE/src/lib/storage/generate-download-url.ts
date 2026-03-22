/**
 * generateDownloadUrl — returns a short-lived signed S3 GET URL (15-minute TTL).
 *
 * Always generate these server-side. Never expose the raw storage key to the client.
 *
 * Throws ServiceError if the bucket is not configured.
 */
import { ServiceError } from "@/lib/errors";

export async function generateDownloadUrl(storageKey: string): Promise<string> {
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

  const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");

  const client = new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });

  const command = new GetObjectCommand({ Bucket: bucket, Key: storageKey });

  return getSignedUrl(client, command, { expiresIn: 900 });
}
