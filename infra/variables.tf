variable "project" {
  type    = string
  default = "whiteboard"
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "db_username" {
  type    = string
  default = "whiteboard"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "session_secret" {
  type      = string
  sensitive = true
}

variable "domain" {
  description = "Public domain for the frontend, e.g. whiteboard.example.com. Leave empty to skip ACM/CloudFront alias."
  type        = string
  default     = ""
}

variable "image_tag" {
  description = "ECR image tag to deploy"
  type        = string
  default     = "latest"
}
