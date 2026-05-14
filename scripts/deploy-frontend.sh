#!/usr/bin/env bash
# Build the React frontend and sync to S3, then invalidate CloudFront.
#
# Usage: ./scripts/deploy-frontend.sh
set -euo pipefail

cd "$(dirname "$0")/.."

BUCKET="$(terraform -chdir=infra output -raw frontend_bucket)"
CDN_DOMAIN="$(terraform -chdir=infra output -raw frontend_cdn_domain)"

echo "Building..."
npm run build -w @whiteboard/web

echo "Syncing to s3://${BUCKET}..."
aws s3 sync apps/web/dist "s3://${BUCKET}" --delete \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude index.html

# index.html stays uncached so deploys take effect immediately.
aws s3 cp apps/web/dist/index.html "s3://${BUCKET}/index.html" \
  --cache-control "public, max-age=0, must-revalidate"

DIST_ID="$(aws cloudfront list-distributions \
  --query "DistributionList.Items[?DomainName=='${CDN_DOMAIN}'].Id" \
  --output text)"

echo "Invalidating CloudFront distribution ${DIST_ID}..."
aws cloudfront create-invalidation --distribution-id "${DIST_ID}" --paths "/*" >/dev/null

echo "Done. https://${CDN_DOMAIN}/"
