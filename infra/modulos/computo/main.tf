# Cómputo de la API (design.md D2): ASG de EC2 arm64 con Docker detrás de un ALB que solo acepta
# tráfico de CloudFront (lista de prefijos en el SG) con la cabecera secreta de origen.

variable "dominio" { type = string }
variable "vpc_id" { type = string }
variable "subredes_publicas" { type = list(string) }
variable "sg_alb" { type = string }
variable "sg_api" { type = string }
variable "certificado_origen_arn" { type = string }
variable "cabecera_origen" {
  type      = string
  sensitive = true
}
variable "registro" { type = string }
variable "repositorios_arn" { type = list(string) }
variable "grupo_logs" { type = string }
variable "grupo_logs_arn" { type = string }
variable "bd_direccion" { type = string }
variable "bd_puerto" { type = number }
variable "bd_nombre" { type = string }
variable "bd_secreto_arn" { type = string }
variable "cache_direccion" { type = string }
variable "bucket_material" {
  type        = string
  description = "Bucket privado con las fotos de demostración (solo lectura del prefijo fotos-demostracion/)."
}
variable "tipo_instancia" {
  type    = string
  default = "t4g.small"
}
variable "minimo" {
  type    = number
  default = 2
}
variable "maximo" {
  type    = number
  default = 4
}

data "aws_region" "actual" {}
data "aws_caller_identity" "actual" {}

locals {
  region    = data.aws_region.actual.region
  cuenta    = data.aws_caller_identity.actual.account_id
  ruta_ssm  = "arn:aws:ssm:${local.region}:${local.cuenta}:parameter/aynisafe/prod/*"
  host_orig = "origen.${var.dominio}"
}

# --- Rol de instancia (mínimo privilegio) ---------------------------------------------------------

resource "aws_iam_role" "instancia" {
  name = "aynisafe-api-instancia"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Session Manager: operación sin puerto 22 ni llaves SSH.
resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instancia.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy" "instancia" {
  name = "aynisafe-api"
  role = aws_iam_role.instancia.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "Parametros"
        Effect   = "Allow"
        Action   = ["ssm:GetParameter", "ssm:GetParameters", "ssm:GetParametersByPath"]
        Resource = [local.ruta_ssm, "arn:aws:ssm:${local.region}:${local.cuenta}:parameter/aynisafe/prod"]
      },
      {
        Sid      = "SecretoBase"
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = var.bd_secreto_arn
      },
      {
        # Claves administradas por AWS de SSM y Secrets Manager, solo a través de esos servicios.
        Sid       = "Descifrar"
        Effect    = "Allow"
        Action    = "kms:Decrypt"
        Resource  = "*"
        Condition = { StringEquals = { "kms:ViaService" = ["ssm.${local.region}.amazonaws.com", "secretsmanager.${local.region}.amazonaws.com"] } }
      },
      {
        Sid      = "RegistroToken"
        Effect   = "Allow"
        Action   = "ecr:GetAuthorizationToken"
        Resource = "*"
      },
      {
        Sid      = "RegistroLectura"
        Effect   = "Allow"
        Action   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
        Resource = var.repositorios_arn
      },
      {
        Sid      = "Logs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
        Resource = ["${var.grupo_logs_arn}:*"]
      },
      {
        Sid       = "MaterialListar"
        Effect    = "Allow"
        Action    = "s3:ListBucket"
        Resource  = "arn:aws:s3:::${var.bucket_material}"
        Condition = { StringLike = { "s3:prefix" = ["fotos-demostracion/*", "fotos-demostracion/"] } }
      },
      {
        Sid      = "MaterialLeer"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "arn:aws:s3:::${var.bucket_material}/fotos-demostracion/*"
      },
    ]
  })
}

resource "aws_iam_instance_profile" "instancia" {
  name = "aynisafe-api-instancia"
  role = aws_iam_role.instancia.name
}

# --- Imagen desplegada (la actualiza el flujo de despliegue) ---------------------------------------

resource "aws_ssm_parameter" "imagen" {
  name        = "/aynisafe/prod/imagen"
  type        = "String"
  value       = "inicial"
  description = "Etiqueta (SHA) de la imagen de la API que arrancan las instancias."
  lifecycle { ignore_changes = [value] }
}

# --- Plantilla de lanzamiento ------------------------------------------------------------------------

data "aws_ssm_parameter" "ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_launch_template" "api" {
  name_prefix   = "aynisafe-api-"
  image_id      = data.aws_ssm_parameter.ami.value
  instance_type = var.tipo_instancia

  iam_instance_profile { arn = aws_iam_instance_profile.instancia.arn }

  # IMDSv2 obligatorio; límite de saltos 1 para que los contenedores no lleguen a las credenciales.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  network_interfaces {
    associate_public_ip_address = true # subred pública sin NAT (D1)
    security_groups             = [var.sg_api]
  }

  block_device_mappings {
    device_name = "/dev/xvda"
    ebs {
      volume_size           = 20
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }

  monitoring { enabled = false }

  user_data = base64encode(templatefile("${path.module}/arranque.sh.tftpl", {
    region          = local.region
    registro        = var.registro
    dominio         = var.dominio
    grupo_logs      = var.grupo_logs
    bd_direccion    = var.bd_direccion
    bd_puerto       = var.bd_puerto
    bd_nombre       = var.bd_nombre
    bd_secreto_arn  = var.bd_secreto_arn
    cache_direccion = var.cache_direccion
    bucket_material = var.bucket_material
  }))

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = "aynisafe-api" }
  }
  tag_specifications {
    resource_type = "volume"
    tags          = { Name = "aynisafe-api" }
  }
}

# --- Balanceador -------------------------------------------------------------------------------------

resource "aws_lb" "api" {
  name                       = "aynisafe-api"
  load_balancer_type         = "application"
  internal                   = false
  subnets                    = var.subredes_publicas
  security_groups            = [var.sg_alb]
  drop_invalid_header_fields = true
  idle_timeout               = 60
}

resource "aws_lb_target_group" "api" {
  name                 = "aynisafe-api"
  port                 = 3000
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  target_type          = "instance"
  deregistration_delay = 30

  health_check {
    path                = "/api/v1/salud"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.api.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.certificado_origen_arn

  # Sin la cabecera secreta (acceso directo al ALB) no hay respuesta útil.
  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/plain"
      message_body = "Forbidden"
      status_code  = "403"
    }
  }
}

resource "aws_lb_listener_rule" "cloudfront" {
  listener_arn = aws_lb_listener.https.arn
  priority     = 10

  condition {
    host_header { values = [local.host_orig] }
  }
  condition {
    http_header {
      http_header_name = "X-Origen-Verificado"
      values           = [var.cabecera_origen]
    }
  }

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

# --- Auto Scaling -----------------------------------------------------------------------------------

resource "aws_autoscaling_group" "api" {
  name                      = "aynisafe-api"
  min_size                  = var.minimo
  max_size                  = var.maximo
  desired_capacity          = var.minimo
  vpc_zone_identifier       = var.subredes_publicas
  target_group_arns         = [aws_lb_target_group.api.arn]
  health_check_type         = "ELB"
  health_check_grace_period = 300
  default_instance_warmup   = 180

  launch_template {
    id      = aws_launch_template.api.id
    version = aws_launch_template.api.latest_version
  }

  # Reemplazo sin perder capacidad: arranca la nueva antes de retirar la vieja (D10).
  instance_refresh {
    strategy = "Rolling"
    preferences {
      min_healthy_percentage = 100
      max_healthy_percentage = 150
      instance_warmup        = 180
    }
  }

  enabled_metrics = ["GroupInServiceInstances", "GroupDesiredCapacity", "GroupTotalInstances"]

  tag {
    key                 = "Name"
    value               = "aynisafe-api"
    propagate_at_launch = true
  }

  # El flujo de despliegue y la política de escalado cambian la capacidad deseada.
  lifecycle { ignore_changes = [desired_capacity] }
}

resource "aws_autoscaling_policy" "cpu" {
  name                   = "aynisafe-api-cpu-50"
  autoscaling_group_name = aws_autoscaling_group.api.name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }
    target_value = 50
  }
}

output "alb_dns" { value = aws_lb.api.dns_name }
output "alb_zona" { value = aws_lb.api.zone_id }
output "alb_sufijo" { value = aws_lb.api.arn_suffix }
output "grupo_destino_sufijo" { value = aws_lb_target_group.api.arn_suffix }
output "asg_nombre" { value = aws_autoscaling_group.api.name }
output "rol_instancia_arn" { value = aws_iam_role.instancia.arn }
output "parametro_imagen" { value = aws_ssm_parameter.imagen.name }
