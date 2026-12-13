# Borde (design.md D3 y D8): web estática en S3 privado servida por CloudFront con OAC; /api/* y
# /.well-known/* van al ALB por origen.<dominio> con la cabecera secreta. WAF en us-east-1.

terraform {
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      configuration_aliases = [aws.use1]
    }
  }
}

variable "dominio" { type = string }
variable "zona_id" { type = string }
variable "certificado_cdn_arn" { type = string }
variable "cabecera_origen" {
  type      = string
  sensitive = true
}
variable "ips_generador_carga" {
  description = "IPv4/32 del generador k6, exento solo de la regla de frecuencia."
  type        = list(string)
  default     = []
}

data "aws_caller_identity" "actual" {}

locals {
  origen_api = "origen.${var.dominio}"
  # Políticas administradas de CloudFront.
  cache_optimizada    = "658327ea-f89d-4fab-a63d-7e88639e58f6" # CachingOptimized
  cache_deshabilitada = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # CachingDisabled
  reenvio_sin_host    = "b689b0a8-53d0-40ab-baf2-68738e2966ac" # AllViewerExceptHostHeader
  csp                 = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
}

# --- Bucket web privado ----------------------------------------------------------------------------

resource "aws_s3_bucket" "web" {
  bucket        = "aynisafe-web-${data.aws_caller_identity.actual.account_id}"
  force_destroy = true # se vacía y destruye en el retiro (D15)
}

resource "aws_s3_bucket_public_access_block" "web" {
  bucket                  = aws_s3_bucket.web.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "web" {
  bucket = aws_s3_bucket.web.id
  rule { object_ownership = "BucketOwnerEnforced" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "web" {
  bucket = aws_s3_bucket.web.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "aynisafe-web"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Solo esta distribución puede leer el bucket.
resource "aws_s3_bucket_policy" "web" {
  bucket = aws_s3_bucket.web.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "LecturaCloudFront"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.web.arn}/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.principal.arn } }
    }]
  })
  depends_on = [aws_s3_bucket_public_access_block.web]
}

# --- Función y cabeceras ---------------------------------------------------------------------------

resource "aws_cloudfront_function" "spa" {
  name    = "aynisafe-spa"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/funcion-spa.js")
}

# Mismas cabeceras que vercel.json, más HSTS.
resource "aws_cloudfront_response_headers_policy" "web" {
  name = "aynisafe-web"
  security_headers_config {
    content_security_policy {
      content_security_policy = local.csp
      override                = true
    }
    content_type_options { override = true }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      override                   = true
    }
  }
  custom_headers_config {
    items {
      header   = "Permissions-Policy"
      value    = "camera=(), microphone=(), geolocation=(), payment=()"
      override = true
    }
    items {
      header   = "Cross-Origin-Opener-Policy"
      value    = "same-origin"
      override = true
    }
  }
}

# --- WAF (us-east-1, alcance CLOUDFRONT) -----------------------------------------------------------

resource "aws_wafv2_ip_set" "generador" {
  provider           = aws.use1
  name               = "generador-carga"
  scope              = "CLOUDFRONT"
  ip_address_version = "IPV4"
  addresses          = var.ips_generador_carga
}

resource "aws_wafv2_web_acl" "principal" {
  provider = aws.use1
  name     = "aynisafe"
  scope    = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "comunes"
    priority = 10
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        vendor_name = "AWS"
        name        = "AWSManagedRulesCommonRuleSet"
        # Las fotos de reportes superan el límite de 8 KB del cuerpo: se cuenta, no se bloquea.
        rule_action_override {
          name = "SizeRestrictions_BODY"
          action_to_use {
            count {}
          }
        }
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "comunes"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "entradas-maliciosas"
    priority = 20
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        vendor_name = "AWS"
        name        = "AWSManagedRulesKnownBadInputsRuleSet"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "entradas-maliciosas"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "inyeccion-sql"
    priority = 30
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        vendor_name = "AWS"
        name        = "AWSManagedRulesSQLiRuleSet"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "inyeccion-sql"
      sampled_requests_enabled   = true
    }
  }

  # 2000 peticiones por IP cada 5 minutos, salvo el generador de carga.
  rule {
    name     = "frecuencia"
    priority = 40
    action {
      block {}
    }
    statement {
      rate_based_statement {
        limit                 = 2000
        evaluation_window_sec = 300
        aggregate_key_type    = "IP"
        scope_down_statement {
          not_statement {
            statement {
              ip_set_reference_statement {
                arn = aws_wafv2_ip_set.generador.arn
              }
            }
          }
        }
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "frecuencia"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "aynisafe"
    sampled_requests_enabled   = true
  }
}

# --- Distribución ----------------------------------------------------------------------------------

resource "aws_cloudfront_distribution" "principal" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  price_class         = "PriceClass_100"
  default_root_object = "index.html"
  aliases             = [var.dominio, "www.${var.dominio}"]
  web_acl_id          = aws_wafv2_web_acl.principal.arn
  comment             = "AyniSafe"

  origin {
    origin_id                = "web"
    domain_name              = aws_s3_bucket.web.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  origin {
    origin_id   = "api"
    domain_name = local.origen_api
    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "https-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 60
      origin_keepalive_timeout = 5
    }
    custom_header {
      name  = "X-Origen-Verificado"
      value = var.cabecera_origen
    }
  }

  default_cache_behavior {
    target_origin_id           = "web"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = local.cache_optimizada
    response_headers_policy_id = aws_cloudfront_response_headers_policy.web.id
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa.arn
    }
  }

  ordered_cache_behavior {
    path_pattern             = "/api/*"
    target_origin_id         = "api"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = local.cache_deshabilitada
    origin_request_policy_id = local.reenvio_sin_host
  }

  ordered_cache_behavior {
    path_pattern             = "/.well-known/*"
    target_origin_id         = "api"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = local.cache_deshabilitada
    origin_request_policy_id = local.reenvio_sin_host
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    acm_certificate_arn      = var.certificado_cdn_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

# --- Registros alias -------------------------------------------------------------------------------

resource "aws_route53_record" "alias" {
  for_each = {
    for par in setproduct([var.dominio, "www.${var.dominio}"], ["A", "AAAA"]) : "${par[0]}-${par[1]}" => par
  }
  zone_id = var.zona_id
  name    = each.value[0]
  type    = each.value[1]
  alias {
    name                   = aws_cloudfront_distribution.principal.domain_name
    zone_id                = aws_cloudfront_distribution.principal.hosted_zone_id
    evaluate_target_health = false
  }
}

output "bucket_web" { value = aws_s3_bucket.web.bucket }
output "bucket_web_arn" { value = aws_s3_bucket.web.arn }
output "distribucion_id" { value = aws_cloudfront_distribution.principal.id }
output "distribucion_arn" { value = aws_cloudfront_distribution.principal.arn }
output "web_acl_nombre" { value = aws_wafv2_web_acl.principal.name }
