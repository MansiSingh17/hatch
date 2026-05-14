// ECR repo for the server image.

resource "aws_ecr_repository" "server" {
  name                 = "${var.project}-server"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
  image_scanning_configuration {
    scan_on_push = true
  }
}

// Secrets stored in SSM Parameter Store (cheaper than Secrets Manager).

resource "aws_ssm_parameter" "db_url" {
  name  = "/${var.project}/database_url"
  type  = "SecureString"
  value = "postgres://${var.db_username}:${var.db_password}@${aws_rds_cluster.pg.endpoint}:5432/whiteboard?sslmode=require"
}

resource "aws_ssm_parameter" "redis_url" {
  name  = "/${var.project}/redis_url"
  type  = "SecureString"
  value = "redis://${aws_elasticache_cluster.redis.cache_nodes[0].address}:6379"
}

resource "aws_ssm_parameter" "session_secret" {
  name  = "/${var.project}/session_secret"
  type  = "SecureString"
  value = var.session_secret
}

// IAM

data "aws_iam_policy_document" "ecs_task_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "task_exec" {
  name               = "${var.project}-task-exec"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume.json
}

resource "aws_iam_role_policy_attachment" "task_exec_managed" {
  role       = aws_iam_role.task_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

// Allow exec role to read our SSM params.
data "aws_iam_policy_document" "task_exec_ssm" {
  statement {
    actions = ["ssm:GetParameters", "ssm:GetParameter", "kms:Decrypt"]
    resources = [
      aws_ssm_parameter.db_url.arn,
      aws_ssm_parameter.redis_url.arn,
      aws_ssm_parameter.session_secret.arn,
    ]
  }
}

resource "aws_iam_role_policy" "task_exec_ssm" {
  role   = aws_iam_role.task_exec.id
  policy = data.aws_iam_policy_document.task_exec_ssm.json
}

resource "aws_iam_role" "task" {
  name               = "${var.project}-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume.json
}

resource "aws_cloudwatch_log_group" "server" {
  name              = "/ecs/${var.project}-server"
  retention_in_days = 7
}

// Cluster

resource "aws_ecs_cluster" "main" {
  name = "${var.project}-cluster"
}

// Task definition

resource "aws_ecs_task_definition" "server" {
  family                   = "${var.project}-server"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.task_exec.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([
    {
      name      = "server"
      image     = "${aws_ecr_repository.server.repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        { containerPort = 3001, hostPort = 3001, protocol = "tcp" }
      ]
      environment = [
        { name = "PORT", value = "3001" },
        { name = "NODE_ENV", value = "production" },
        { name = "CORS_ORIGIN", value = "https://${aws_cloudfront_distribution.frontend.domain_name}" },
        { name = "UPLOADS_BUCKET", value = aws_s3_bucket.frontend.bucket },
        { name = "AWS_REGION", value = var.region },
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = aws_ssm_parameter.db_url.arn },
        { name = "REDIS_URL", valueFrom = aws_ssm_parameter.redis_url.arn },
        { name = "SESSION_SECRET", valueFrom = aws_ssm_parameter.session_secret.arn },
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.server.name
          awslogs-region        = var.region
          awslogs-stream-prefix = "server"
        }
      }
    }
  ])
}

// Service

resource "aws_ecs_service" "server" {
  name            = "${var.project}-server"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.server.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.ecs.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.app.arn
    container_name   = "server"
    container_port   = 3001
  }

  depends_on = [aws_lb_listener.http]
}

// Allow the ECS task to mint presigned PUT URLs for uploads.
// Scoped to the uploads/ prefix of the frontend bucket.
data "aws_iam_policy_document" "task_uploads" {
  statement {
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.frontend.arn}/uploads/*"]
  }
}

resource "aws_iam_role_policy" "task_uploads" {
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task_uploads.json
}
