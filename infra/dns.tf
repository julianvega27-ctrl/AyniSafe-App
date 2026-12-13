# Zona del dominio (tarea 3.5). El responsable delega estos NS en el registrador.
resource "aws_route53_zone" "principal" {
  name    = var.dominio
  comment = "AyniSafe: dominio del proyecto"
}

output "nameservers" {
  description = "Servidores de nombres que se configuran como Custom DNS en el registrador."
  value       = aws_route53_zone.principal.name_servers
}
