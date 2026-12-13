output "vpc_id" { value = aws_vpc.principal.id }
output "subredes_publicas" { value = aws_subnet.publica[*].id }
output "subredes_privadas" { value = aws_subnet.privada[*].id }
output "sg_alb" { value = aws_security_group.alb.id }
output "sg_api" { value = aws_security_group.api.id }
output "sg_bd" { value = aws_security_group.bd.id }
output "sg_cache" { value = aws_security_group.cache.id }
