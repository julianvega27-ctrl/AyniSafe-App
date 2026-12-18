# Generador de carga k6 (design.md D14, tarea 11.3). Solo existe con generador_carga=true durante el
# ensayo: c7i-flex.large (apto para el plan gratuito) en subred pública, sin puertos de entrada, operado por SSM.

locals {
  k6_version = "v2.4.0"
}

resource "aws_iam_role" "generador" {
  count = var.generador_carga ? 1 : 0
  name  = "aynisafe-generador-carga"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "generador_ssm" {
  count      = var.generador_carga ? 1 : 0
  role       = aws_iam_role.generador[0].name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# Solo las credenciales de las cuentas de verificación sembradas (D13), no los secretos de la API.
resource "aws_iam_role_policy" "generador_credenciales" {
  count = var.generador_carga ? 1 : 0
  name  = "credenciales-verificacion"
  role  = aws_iam_role.generador[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "ssm:GetParameter"
        Resource = "arn:aws:ssm:${var.region}:${data.aws_caller_identity.actual.account_id}:parameter/aynisafe/prod/demostracion/*"
      },
      {
        Effect    = "Allow"
        Action    = "kms:Decrypt"
        Resource  = "*"
        Condition = { StringEquals = { "kms:ViaService" = "ssm.${var.region}.amazonaws.com" } }
      },
    ]
  })
}

resource "aws_iam_instance_profile" "generador" {
  count = var.generador_carga ? 1 : 0
  name  = "aynisafe-generador-carga"
  role  = aws_iam_role.generador[0].name
}

resource "aws_security_group" "generador" {
  count       = var.generador_carga ? 1 : 0
  name        = "aynisafe-generador-carga"
  description = "Generador k6: sin entrada, salida HTTPS"
  vpc_id      = module.red.vpc_id
  egress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

data "aws_ssm_parameter" "ami_generador" {
  count = var.generador_carga ? 1 : 0
  name  = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

resource "aws_instance" "generador" {
  count                       = var.generador_carga ? 1 : 0
  ami                         = data.aws_ssm_parameter.ami_generador[0].value
  instance_type               = "c7i-flex.large"
  subnet_id                   = module.red.subredes_publicas[0]
  vpc_security_group_ids      = [aws_security_group.generador[0].id]
  iam_instance_profile        = aws_iam_instance_profile.generador[0].name
  associate_public_ip_address = true

  metadata_options {
    http_tokens   = "required"
    http_endpoint = "enabled"
  }
  root_block_device {
    volume_size = 8
    volume_type = "gp3"
    encrypted   = true
  }

  user_data = <<-EOT
    #!/bin/bash
    set -euo pipefail
    cd /tmp
    curl -fsSL -o k6.tgz "https://github.com/grafana/k6/releases/download/${local.k6_version}/k6-${local.k6_version}-linux-amd64.tar.gz"
    tar -xzf k6.tgz
    install -m 0755 "k6-${local.k6_version}-linux-amd64/k6" /usr/local/bin/k6
    # Límite de descriptores para cientos de conexiones simultáneas.
    echo "* soft nofile 65535" >> /etc/security/limits.conf
    echo "* hard nofile 65535" >> /etc/security/limits.conf
  EOT

  tags = { Name = "aynisafe-generador-carga" }
}

output "generador_ip" {
  description = "IP pública del generador: añadir como <ip>/32 a ips_generador_carga durante el ensayo."
  value       = var.generador_carga ? aws_instance.generador[0].public_ip : null
}

output "generador_id" {
  value = var.generador_carga ? aws_instance.generador[0].id : null
}
