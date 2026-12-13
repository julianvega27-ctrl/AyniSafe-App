module "observabilidad" {
  source               = "./modulos/observabilidad"
  region               = var.region
  grupo_logs           = aws_cloudwatch_log_group.api.name
  alb_sufijo           = module.computo.alb_sufijo
  grupo_destino_sufijo = module.computo.grupo_destino_sufijo
  asg_nombre           = module.computo.asg_nombre
  bd_identificador     = module.datos.bd_identificador
  cache_id             = module.datos.cache_id
  distribucion_id      = module.borde.distribucion_id
  web_acl_nombre       = module.borde.web_acl_nombre
  correo_alertas       = var.correo_alertas
}
