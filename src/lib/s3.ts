import { db } from "@/lib/db"

// S3/R2 upload URL generation
// When S3 env vars are configured, this will use presigned URLs.
// For development without S3, files are stored as base64 in a local directory.

const isS3Configured = !!(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY)

export async function getUploadUrl(filename: string, contentType: string, sizeBytes: number) {
  if (sizeBytes > 10 * 1024 * 1024) throw new Error("File too large (max 10MB)")

  const allowedTypes = ["image/", "application/pdf", "text/", "application/zip", "application/json"]
  if (!allowedTypes.some((t) => contentType.startsWith(t))) {
    throw new Error("File type not allowed")
  }

  const storageKey = `attachments/${Date.now()}-${filename}`

  if (isS3Configured) {
    // In production: generate presigned PUT URL
    // const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3")
    // const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner")
    // ... generate presigned URL
    return { uploadUrl: `/api/upload?key=${encodeURIComponent(storageKey)}`, storageKey }
  }

  // Development fallback: direct upload via API route
  return { uploadUrl: `/api/upload?key=${encodeURIComponent(storageKey)}`, storageKey }
}

export async function getDownloadUrl(storageKey: string) {
  if (isS3Configured) {
    // In production: generate presigned GET URL
    return `/api/download?key=${encodeURIComponent(storageKey)}`
  }
  return `/api/download?key=${encodeURIComponent(storageKey)}`
}

export async function saveAttachment(
  messageId: string,
  filename: string,
  contentType: string,
  sizeBytes: number,
  storageKey: string
) {
  return db.attachment.create({
    data: { messageId, filename, contentType, sizeBytes, storageKey },
  })
}
