module "datos" {
  source            = "./modulos/datos"
  subredes_privadas = module.red.subredes_privadas
  sg_bd             = module.red.sg_bd
  sg_cache          = module.red.sg_cache
}
