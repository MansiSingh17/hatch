// ALB. WebSockets work natively over ALB (it just keeps the conn open).
// We enable stickiness via a cookie so a given client stays pinned to
// one task. Cross-task fan-out for ops still happens via Redis pub/sub,
// but stickiness keeps presence simple.

resource "aws_lb" "app" {
  name               = "${var.project}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id

  // Long idle for WS. ALB max is 4000s.
  idle_timeout = 3600
}

resource "aws_lb_target_group" "app" {
  name        = "${var.project}-tg"
  port        = 3001
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    path                = "/health"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    interval            = 15
    timeout             = 5
    matcher             = "200"
  }

  stickiness {
    type            = "lb_cookie"
    cookie_duration = 86400
    enabled         = true
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.app.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}

// Add HTTPS listener once you've issued an ACM cert in `var.region` for the
// backend domain (e.g. api.yourdomain.com). Then attach it here.
