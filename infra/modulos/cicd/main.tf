# Despliegue continuo por OIDC (design.md D9): GitHub Actions asume un rol sin llaves de larga vida,
# solo desde la rama main del repositorio indicado.

variable "github_repo" { type = string }
# Formato «immutable subject» de GitHub (propietario@id/repositorio@id). Vacío si el repositorio usa el clásico.
variable "github_repo_inmutable" {
  type    = string
  default = ""
}
variable "repositorios_arn" { type = list(string) }
variable "asg_nombre" { type = string }
variable "parametro_imagen" { type = string }
variable "bucket_web_arn" { type = string }
variable "distribucion_arn" { type = string }

data "aws_region" "actual" {}
data "aws_caller_identity" "actual" {}

locals {
  region = data.aws_region.actual.region
  cuenta = data.aws_caller_identity.actual.account_id
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "despliegue" {
  name                 = "aynisafe-despliegue"
  max_session_duration = 3600
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          # Solo main del repositorio, en cualquiera de los dos formatos de `sub` que emite GitHub.
          "token.actions.githubusercontent.com:sub" = compact([
            "repo:${var.github_repo}:ref:refs/heads/main",
            var.github_repo_inmutable == "" ? "" : "repo:${var.github_repo_inmutable}:ref:refs/heads/main",
          ])
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "despliegue" {
  name = "aynisafe-despliegue"
  role = aws_iam_role.despliegue.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "RegistroToken"
        Effect   = "Allow"
        Action   = "ecr:GetAuthorizationToken"
        Resource = "*"
      },
      {
        Sid    = "RegistroPublicar"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:DescribeImages",
          "ecr:GetDownloadUrlForLayer",
        ]
        Resource = var.repositorios_arn
      },
      {
        Sid      = "Imagen"
        Effect   = "Allow"
        Action   = ["ssm:GetParameter", "ssm:PutParameter"]
        Resource = "arn:aws:ssm:${local.region}:${local.cuenta}:parameter${var.parametro_imagen}"
      },
      {
        # Comandos solo en instancias del ASG y solo con el documento de shell de AWS.
        Sid       = "ComandoInstancias"
        Effect    = "Allow"
        Action    = "ssm:SendCommand"
        Resource  = "arn:aws:ec2:${local.region}:${local.cuenta}:instance/*"
        Condition = { StringEquals = { "ssm:resourceTag/aws:autoscaling:groupName" = var.asg_nombre } }
      },
      {
        Sid      = "ComandoDocumento"
        Effect   = "Allow"
        Action   = "ssm:SendCommand"
        Resource = "arn:aws:ssm:${local.region}::document/AWS-RunShellScript"
      },
      {
        Sid      = "ComandoResultado"
        Effect   = "Allow"
        Action   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"]
        Resource = "*"
      },
      {
        Sid      = "Renovar"
        Effect   = "Allow"
        Action   = ["autoscaling:StartInstanceRefresh", "autoscaling:CancelInstanceRefresh"]
        Resource = "arn:aws:autoscaling:${local.region}:${local.cuenta}:autoScalingGroup:*:autoScalingGroupName/${var.asg_nombre}"
      },
      {
        Sid      = "Consultar"
        Effect   = "Allow"
        Action   = ["autoscaling:DescribeAutoScalingGroups", "autoscaling:DescribeInstanceRefreshes", "ec2:DescribeInstances"]
        Resource = "*"
      },
      {
        Sid      = "WebListar"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = var.bucket_web_arn
      },
      {
        Sid      = "WebObjetos"
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"]
        Resource = "${var.bucket_web_arn}/*"
      },
      {
        Sid      = "Invalidar"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
        Resource = var.distribucion_arn
      },
    ]
  })
}

output "rol_arn" { value = aws_iam_role.despliegue.arn }
