#!/usr/bin/env bash
# Build the server image and push to ECR.
#
# Run once after the first `terraform apply` (so the ECR repo exists)
# and again every time you change server code before re-applying.
#
# Usage: ./scripts/push-image.sh [tag]
set -euo pipefail

cd "$(dirname "$0")/.."

TAG="${1:-latest}"
REGION="$(cd infra && terraform output -raw -no-color 2>/dev/null | grep -E '^' >/dev/null; terraform -chdir=infra output -raw ecr_repo_url 2>/dev/null || true)"

if [ -z "${REGION:-}" ]; then
  echo "Couldn't read ecr_repo_url from terraform. Did you run 'terraform apply' yet?"
  exit 1
fi

REPO_URL="$(terraform -chdir=infra output -raw ecr_repo_url)"
AWS_REGION="$(terraform -chdir=infra output -raw -no-color 2>/dev/null; echo)"
AWS_REGION="$(grep -E '^region' infra/terraform.tfvars 2>/dev/null | awk -F'"' '{print $2}' || echo us-east-1)"

echo "Logging in to ECR ($REPO_URL)..."
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "${REPO_URL%/*}"

echo "Building image..."
docker build -t whiteboard-server -f apps/server/Dockerfile .

echo "Tagging and pushing..."
docker tag whiteboard-server:latest "${REPO_URL}:${TAG}"
docker push "${REPO_URL}:${TAG}"

echo "Done. To deploy, run: terraform -chdir=infra apply -var image_tag=${TAG}"
echo "If the tag is already 'latest', force the service to pull: "
echo "  aws ecs update-service --cluster whiteboard-cluster --service whiteboard-server --force-new-deployment --region $AWS_REGION"
