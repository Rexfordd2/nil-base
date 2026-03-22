/**
 * uploadArtifact — uploads a Buffer or string body directly to S3 from the server.
 *
 * Used by the exports service to store generated artifacts (CSV, PDF metadata)
 * without going through a pre-signed PUT URL. The server writes the bytes directly.
 *
 * Requires: S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY.
 * Optionally: S3_ENDPOINT for non-AWS providers.
 */
import { ServiceError } from "@/lib/errors";

export async function uploadArtifact(params: {
  storageKey: string;
  body: Buffer | string;
  mimeType: string;
}): Promise<void> {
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

  const client = new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });

  const body = typeof params.body === "string" ? Buffer.from(params.body, "utf-8") : params.body;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.storageKey,
      Body: body,
      ContentType: params.mimeType,
    }),
  );
}
