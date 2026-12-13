module "cicd" {
  source                = "./modulos/cicd"
  github_repo           = var.github_repo
  github_repo_inmutable = var.github_repo_inmutable
  repositorios_arn      = [for r in aws_ecr_repository.imagen : r.arn]
  asg_nombre            = module.computo.asg_nombre
  parametro_imagen      = module.computo.parametro_imagen
  bucket_web_arn        = module.borde.bucket_web_arn
  distribucion_arn      = module.borde.distribucion_arn
}

# Valores para las variables del repositorio en GitHub (no son secretos).
output "variables_github" {
  value = {
    AWS_ROL_DESPLIEGUE = module.cicd.rol_arn
    AWS_REGION         = var.region
    AWS_ASG            = module.computo.asg_nombre
    AWS_BUCKET_WEB     = module.borde.bucket_web
    AWS_DISTRIBUCION   = module.borde.distribucion_id
    AWS_REGISTRO       = local.registro
    DOMINIO            = var.dominio
  }
}
