output "alb_dns" {
  value       = aws_lb.app.dns_name
  description = "Point your backend domain (or VITE_API_BASE/VITE_WS_BASE) at this"
}

output "frontend_bucket" {
  value = aws_s3_bucket.frontend.bucket
}

output "frontend_cdn_domain" {
  value = aws_cloudfront_distribution.frontend.domain_name
}

output "ecr_repo_url" {
  value = aws_ecr_repository.server.repository_url
}

output "rds_endpoint" {
  value     = aws_rds_cluster.pg.endpoint
  sensitive = true
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].address
}
