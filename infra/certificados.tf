# Certificados ACM validados por DNS en la zona de Route 53 (D5).
# - us-east-1: el de CloudFront (apex y www).
# - us-east-2: el del oyente HTTPS del ALB (origen.<dominio>).

resource "aws_acm_certificate" "cdn" {
  provider                  = aws.use1
  domain_name               = var.dominio
  subject_alternative_names = ["www.${var.dominio}"]
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_acm_certificate" "origen" {
  domain_name       = "origen.${var.dominio}"
  validation_method = "DNS"
  lifecycle { create_before_destroy = true }
}

locals {
  # Registros de validación de ambos certificados, sin duplicados por nombre.
  validaciones = {
    for o in concat(
      tolist(aws_acm_certificate.cdn.domain_validation_options),
      tolist(aws_acm_certificate.origen.domain_validation_options),
    ) : o.resource_record_name => o...
  }
}

resource "aws_route53_record" "validacion" {
  for_each        = local.validaciones
  zone_id         = aws_route53_zone.principal.zone_id
  name            = each.key
  type            = each.value[0].resource_record_type
  records         = [each.value[0].resource_record_value]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "cdn" {
  provider                = aws.use1
  certificate_arn         = aws_acm_certificate.cdn.arn
  validation_record_fqdns = [for o in aws_acm_certificate.cdn.domain_validation_options : o.resource_record_name]
  depends_on              = [aws_route53_record.validacion]
}

resource "aws_acm_certificate_validation" "origen" {
  certificate_arn         = aws_acm_certificate.origen.arn
  validation_record_fqdns = [for o in aws_acm_certificate.origen.domain_validation_options : o.resource_record_name]
  depends_on              = [aws_route53_record.validacion]
}
