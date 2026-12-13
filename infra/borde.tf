variable "ips_generador_carga" {
  description = "IPv4/32 del generador k6 durante el ensayo (tarea 11.2). Vacío fuera del ensayo."
  type        = list(string)
  default     = []
}

module "borde" {
  source = "./modulos/borde"
  providers = {
    aws      = aws
    aws.use1 = aws.use1
  }
  dominio             = var.dominio
  zona_id             = aws_route53_zone.principal.zone_id
  certificado_cdn_arn = aws_acm_certificate_validation.cdn.certificate_arn
  cabecera_origen     = random_password.cabecera_origen.result
  ips_generador_carga = var.ips_generador_carga
}

output "bucket_web" { value = module.borde.bucket_web }
output "distribucion_id" { value = module.borde.distribucion_id }
