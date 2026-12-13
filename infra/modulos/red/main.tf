# Red sin NAT (design.md D3): subredes publicas para ALB y EC2 (salida a Internet por su IP publica),
# subredes privadas sin ruta a Internet para RDS y ElastiCache. Grupos de seguridad encadenados.

data "aws_availability_zones" "disponibles" {
  state = "available"
}

locals {
  zonas = slice(data.aws_availability_zones.disponibles.names, 0, 2)
}

resource "aws_vpc" "principal" {
  cidr_block           = "10.20.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "aynisafe" }
}

resource "aws_internet_gateway" "principal" {
  vpc_id = aws_vpc.principal.id
  tags   = { Name = "aynisafe" }
}

resource "aws_subnet" "publica" {
  count                   = 2
  vpc_id                  = aws_vpc.principal.id
  availability_zone       = local.zonas[count.index]
  cidr_block              = cidrsubnet(aws_vpc.principal.cidr_block, 8, count.index)
  map_public_ip_on_launch = true
  tags                    = { Name = "aynisafe-publica-${count.index + 1}", Nivel = "publica" }
}

resource "aws_subnet" "privada" {
  count             = 2
  vpc_id            = aws_vpc.principal.id
  availability_zone = local.zonas[count.index]
  cidr_block        = cidrsubnet(aws_vpc.principal.cidr_block, 8, 10 + count.index)
  tags              = { Name = "aynisafe-privada-${count.index + 1}", Nivel = "privada" }
}

resource "aws_route_table" "publica" {
  vpc_id = aws_vpc.principal.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.principal.id
  }
  tags = { Name = "aynisafe-publica" }
}

resource "aws_route_table_association" "publica" {
  count          = 2
  subnet_id      = aws_subnet.publica[count.index].id
  route_table_id = aws_route_table.publica.id
}

# Sin rutas a Internet: solo la ruta local de la VPC.
resource "aws_route_table" "privada" {
  vpc_id = aws_vpc.principal.id
  tags   = { Name = "aynisafe-privada" }
}

resource "aws_route_table_association" "privada" {
  count          = 2
  subnet_id      = aws_subnet.privada[count.index].id
  route_table_id = aws_route_table.privada.id
}

# --- Grupos de seguridad -----------------------------------------------------------------------------

data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "aws_security_group" "alb" {
  name        = "aynisafe-alb"
  description = "ALB: solo HTTPS desde CloudFront"
  vpc_id      = aws_vpc.principal.id
  tags        = { Name = "aynisafe-alb" }
}

resource "aws_vpc_security_group_ingress_rule" "alb_https_cloudfront" {
  security_group_id = aws_security_group.alb.id
  description       = "HTTPS desde los origenes de CloudFront"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
}

resource "aws_vpc_security_group_egress_rule" "alb_a_api" {
  security_group_id            = aws_security_group.alb.id
  description                  = "Hacia la API"
  ip_protocol                  = "tcp"
  from_port                    = 3000
  to_port                      = 3000
  referenced_security_group_id = aws_security_group.api.id
}

resource "aws_security_group" "api" {
  name        = "aynisafe-api"
  description = "EC2 de la API: solo trafico del ALB, sin SSH"
  vpc_id      = aws_vpc.principal.id
  tags        = { Name = "aynisafe-api" }
}

resource "aws_vpc_security_group_ingress_rule" "api_desde_alb" {
  security_group_id            = aws_security_group.api.id
  description                  = "HTTP de la API desde el ALB"
  ip_protocol                  = "tcp"
  from_port                    = 3000
  to_port                      = 3000
  referenced_security_group_id = aws_security_group.alb.id
}

# Salida: ECR, SSM, CloudWatch, Gmail, Cloudinary, FCM y Gemini (HTTPS); base y cache en la VPC.
resource "aws_vpc_security_group_egress_rule" "api_https" {
  security_group_id = aws_security_group.api.id
  description       = "HTTPS hacia servicios externos y de AWS"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "api_http" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP para los repositorios de paquetes del sistema al arrancar"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "api_a_bd" {
  security_group_id            = aws_security_group.api.id
  description                  = "PostgreSQL"
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  referenced_security_group_id = aws_security_group.bd.id
}

resource "aws_vpc_security_group_egress_rule" "api_a_cache" {
  security_group_id            = aws_security_group.api.id
  description                  = "Valkey"
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
  referenced_security_group_id = aws_security_group.cache.id
}

resource "aws_security_group" "bd" {
  name        = "aynisafe-bd"
  description = "RDS: solo desde la API"
  vpc_id      = aws_vpc.principal.id
  tags        = { Name = "aynisafe-bd" }
}

resource "aws_vpc_security_group_ingress_rule" "bd_desde_api" {
  security_group_id            = aws_security_group.bd.id
  description                  = "PostgreSQL desde la API"
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  referenced_security_group_id = aws_security_group.api.id
}

resource "aws_security_group" "cache" {
  name        = "aynisafe-cache"
  description = "ElastiCache: solo desde la API"
  vpc_id      = aws_vpc.principal.id
  tags        = { Name = "aynisafe-cache" }
}

resource "aws_vpc_security_group_ingress_rule" "cache_desde_api" {
  security_group_id            = aws_security_group.cache.id
  description                  = "Valkey desde la API"
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
  referenced_security_group_id = aws_security_group.api.id
}
