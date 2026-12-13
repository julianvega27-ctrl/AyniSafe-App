# Datos (design.md D4): RDS PostgreSQL una zona y ElastiCache Valkey, ambos en subredes privadas.

variable "subredes_privadas" { type = list(string) }
variable "sg_bd" { type = string }
variable "sg_cache" { type = string }

resource "aws_db_subnet_group" "bd" {
  name       = "aynisafe-bd"
  subnet_ids = var.subredes_privadas
}

resource "aws_db_parameter_group" "pg18" {
  name   = "aynisafe-pg18"
  family = "postgres18"
  # Solo conexiones cifradas (spec despliegue-nube, «Datos en red privada»).
  parameter {
    name  = "rds.force_ssl"
    value = "1"
    # RDS lo registra así (ya viene activo en PG 18); declararlo igual evita una diferencia perpetua.
    apply_method = "pending-reboot"
  }
}

resource "aws_db_instance" "principal" {
  identifier     = "aynisafe"
  engine         = "postgres"
  engine_version = "18"
  instance_class = "db.t4g.micro"

  db_name  = "aynisafe"
  username = "aynisafe_admin"
  # La contrasena la genera y guarda RDS en Secrets Manager: no entra en el estado de Terraform.
  manage_master_user_password = true

  allocated_storage     = 20
  max_allocated_storage = 0
  storage_type          = "gp3"
  storage_encrypted     = true

  db_subnet_group_name   = aws_db_subnet_group.bd.name
  vpc_security_group_ids = [var.sg_bd]
  parameter_group_name   = aws_db_parameter_group.pg18.name
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 1
  # Antes del retiro se exporta con pg_dump; una instantanea final seguiria cobrando tras el destroy.
  skip_final_snapshot = true
  deletion_protection = false
  apply_immediately   = true

  auto_minor_version_upgrade = true
  copy_tags_to_snapshot      = true
}

resource "aws_elasticache_subnet_group" "cache" {
  name       = "aynisafe-cache"
  subnet_ids = var.subredes_privadas
}

# Un nodo con cifrado en transito (rediss://) y en reposo. Sin token AUTH: solo alcanzable desde el SG
# de la API en subred privada (limite declarado en design.md D4).
resource "aws_elasticache_replication_group" "cache" {
  replication_group_id       = "aynisafe-cache"
  description                = "AyniSafe: cache de aplicacion y limitadores compartidos"
  engine                     = "valkey"
  engine_version             = "8.1"
  node_type                  = "cache.t4g.micro"
  num_cache_clusters         = 1
  automatic_failover_enabled = false
  port                       = 6379
  subnet_group_name          = aws_elasticache_subnet_group.cache.name
  security_group_ids         = [var.sg_cache]
  transit_encryption_enabled = true
  at_rest_encryption_enabled = true
  apply_immediately          = true
  snapshot_retention_limit   = 0
}

output "bd_direccion" { value = aws_db_instance.principal.address }
output "bd_puerto" { value = aws_db_instance.principal.port }
output "bd_nombre" { value = aws_db_instance.principal.db_name }
output "bd_secreto_arn" { value = aws_db_instance.principal.master_user_secret[0].secret_arn }
output "bd_identificador" { value = aws_db_instance.principal.identifier }
output "cache_direccion" { value = aws_elasticache_replication_group.cache.primary_endpoint_address }
output "cache_id" { value = aws_elasticache_replication_group.cache.id }
