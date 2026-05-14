// Aurora Serverless v2 Postgres. Scales down to 0.5 ACU when idle,
// so a destroyed-then-recreated cluster doesn't burn money between demos.
//
// For pure tear-down-and-rebuild, regular RDS db.t4g.micro is also fine
// and cheaper at the low end. Swap if you prefer.

resource "aws_db_subnet_group" "main" {
  name       = "${var.project}-db-subnets"
  subnet_ids = aws_subnet.private[*].id
  tags       = { Name = "${var.project}-db-subnets" }
}

resource "aws_rds_cluster" "pg" {
  cluster_identifier   = "${var.project}-pg"
  engine               = "aurora-postgresql"
  engine_mode          = "provisioned"
  engine_version       = "16.13"
  database_name        = "whiteboard"
  master_username      = var.db_username
  master_password      = var.db_password
  db_subnet_group_name = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  skip_final_snapshot  = true
  apply_immediately    = true

  serverlessv2_scaling_configuration {
    min_capacity = 0.5
    max_capacity = 2.0
  }
}

resource "aws_rds_cluster_instance" "pg" {
  identifier         = "${var.project}-pg-1"
  cluster_identifier = aws_rds_cluster.pg.id
  instance_class     = "db.serverless"
  engine             = aws_rds_cluster.pg.engine
  engine_version     = aws_rds_cluster.pg.engine_version
}

// ElastiCache Redis (single node; for prod use multi-AZ + replicas)

resource "aws_elasticache_subnet_group" "main" {
  name       = "${var.project}-redis-subnets"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "${var.project}-redis"
  engine               = "redis"
  node_type            = "cache.t4g.micro"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  subnet_group_name    = aws_elasticache_subnet_group.main.name
  security_group_ids   = [aws_security_group.redis.id]
  port                 = 6379
}
