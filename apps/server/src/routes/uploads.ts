// Image uploads via S3 presigned URLs.
//
// Flow:
//   1. Browser sends file metadata (type, size) to POST /documents/:id/upload-url
//   2. Server validates user has edit access and metadata is acceptable,
//      then mints a short-lived presigned PUT URL scoped to a fresh S3 key
//   3. Browser PUTs the file bytes directly to S3 using the URL
//   4. Browser creates an image shape referencing the s3Key
//   5. Reads happen via CloudFront's default behavior, which serves the
//      `uploads/*` prefix of the same S3 bucket
//
// Why this shape: server never handles the bytes, so it scales independently
// of upload volume. Pre-signed URLs are the textbook S3 pattern.

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { query } from "../db/pool.js";
import { COOKIE_NAME, getSessionUser } from "../auth/session.js";

const BUCKET = process.env.UPLOADS_BUCKET ?? "";
const REGION = process.env.AWS_REGION ?? "us-east-1";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

const s3 = new S3Client({ region: REGION });

async function requireUser(req: { cookies: Record<string, string | undefined> }) {
  const sid = req.cookies[COOKIE_NAME];
  if (!sid) return null;
  return getSessionUser(sid);
}

export async function uploadsRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>("/documents/:id/upload-url", async (req, reply) => {
    if (!BUCKET) {
      app.log.error("UPLOADS_BUCKET env var is not set");
      return reply.code(500).send({ error: "uploads_not_configured" });
    }

    const user = await requireUser(req);
    if (!user) return reply.code(401).send({ error: "no_session" });

    // Same access check as the WS handler: owner or member.
    const access = await query(
      `SELECT 1 FROM documents d
        WHERE d.id = $1
          AND (d.owner_id = $2
               OR EXISTS (SELECT 1 FROM document_members
                          WHERE document_id = d.id AND user_id = $2))`,
      [req.params.id, user.id],
    );
    if (access.rows.length === 0) return reply.code(403).send({ error: "forbidden" });

    const body = z
      .object({
        contentType: z.string(),
        contentLength: z.number().int().positive(),
      })
      .parse(req.body);

    if (body.contentLength > MAX_BYTES) {
      return reply.code(413).send({ error: "too_large", max: MAX_BYTES });
    }
    const ext = ALLOWED[body.contentType];
    if (!ext) {
      return reply.code(415).send({ error: "unsupported_type", allowed: Object.keys(ALLOWED) });
    }

    // Key format: uploads/<docId>/<uuid>.<ext>
    // CloudFront's default behavior serves /uploads/* from this same bucket,
    // so the URL the browser uses to read this back is just `/${s3Key}`.
    const s3Key = `uploads/${req.params.id}/${crypto.randomUUID()}.${ext}`;
    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
      ContentType: body.contentType,
      ContentLength: body.contentLength,
    });

    const url = await getSignedUrl(s3, command, { expiresIn: 300 });

    return { url, s3Key };
  });
}
