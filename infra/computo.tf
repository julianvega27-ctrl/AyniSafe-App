# Grupo de logs de la API: lo usa el controlador awslogs de Docker (D12).
resource "aws_cloudwatch_log_group" "api" {
  name              = "/aynisafe/api"
  retention_in_days = 7
}

# Cabecera que CloudFront agrega al origen y el ALB exige (D4). Vive en el estado cifrado,
# no en Git; se rota con `terraform apply -replace=random_password.cabecera_origen`.
resource "random_password" "cabecera_origen" {
  length  = 48
  special = false
}

module "computo" {
  source                 = "./modulos/computo"
  dominio                = var.dominio
  vpc_id                 = module.red.vpc_id
  subredes_publicas      = module.red.subredes_publicas
  sg_alb                 = module.red.sg_alb
  sg_api                 = module.red.sg_api
  certificado_origen_arn = aws_acm_certificate_validation.origen.certificate_arn
  cabecera_origen        = random_password.cabecera_origen.result
  registro               = local.registro
  repositorios_arn       = [for r in aws_ecr_repository.imagen : r.arn]
  grupo_logs             = aws_cloudwatch_log_group.api.name
  grupo_logs_arn         = aws_cloudwatch_log_group.api.arn
  bd_direccion           = module.datos.bd_direccion
  bd_puerto              = module.datos.bd_puerto
  bd_nombre              = module.datos.bd_nombre
  bd_secreto_arn         = module.datos.bd_secreto_arn
  cache_direccion        = module.datos.cache_direccion
  bucket_material        = aws_s3_bucket.material.bucket
}

# origen.<dominio> → ALB. Solo CloudFront lo usa; el SG del ALB rechaza el resto.
resource "aws_route53_record" "origen" {
  zone_id = aws_route53_zone.principal.zone_id
  name    = "origen.${var.dominio}"
  type    = "A"
  alias {
    name                   = module.computo.alb_dns
    zone_id                = module.computo.alb_zona
    evaluate_target_health = false
  }
}
