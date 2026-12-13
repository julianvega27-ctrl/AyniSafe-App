# Registro de imágenes (tarea 4.3). `api` sirve tráfico; `tareas` ejecuta migraciones y semillas.
locals {
  repositorios = ["aynisafe-api", "aynisafe-tareas"]
  registro     = "${data.aws_caller_identity.actual.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

data "aws_caller_identity" "actual" {}

resource "aws_ecr_repository" "imagen" {
  for_each             = toset(local.repositorios)
  name                 = each.value
  image_tag_mutability = "IMMUTABLE"
  force_delete         = true # el entorno se destruye tras la exposición (D15)
  image_scanning_configuration { scan_on_push = true }
}

# Conserva las 10 imágenes más recientes (el almacenamiento de ECR se cobra por GB).
resource "aws_ecr_lifecycle_policy" "imagen" {
  for_each   = aws_ecr_repository.imagen
  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Conservar 10 imagenes"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

output "registro" { value = local.registro }
