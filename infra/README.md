# Infra

Terraform for AWS. Frontend bucket + CloudFront are meant to stay up. Backend (ECS Fargate + RDS + ALB) is the destroy/recreate part so you don't pay for idle.

## One-time setup

1. Install Terraform, AWS CLI. `aws configure` with a user that has admin or a least-privileged role.
2. Copy `terraform.tfvars.example` to `terraform.tfvars` and fill in.
3. Build and push the Docker image once (see `../scripts/push-image.sh`) so ECS has something to pull.

## Spin up before a demo

```bash
terraform init
terraform apply
```

Wait 5 to 8 minutes (RDS is the slow part). The output prints the ALB DNS name.

## Tear down after

```bash
terraform destroy
```

Keep the S3 frontend bucket and CloudFront. They're cheap and your domain stays live.

## Layout

- `providers.tf`    AWS provider, version pins
- `variables.tf`    inputs
- `networking.tf`   VPC, subnets, security groups
- `rds.tf`          Postgres (Aurora Serverless v2 by default to scale near zero)
- `ecs.tf`          Fargate cluster, task, service
- `alb.tf`          Application Load Balancer
- `s3-frontend.tf`  S3 bucket for the React build
- `cloudfront.tf`   CDN in front of S3 + custom domain
- `outputs.tf`      what to print after apply

## Cost while running

Roughly $0.10 to $0.25 per hour mostly from RDS + ALB + Fargate. Destroying brings that close to $0 except for the always-on frontend.

## Image push helper

See `../scripts/push-image.sh`. Run it once after the first `terraform apply` so the ECR repo exists.
