# Material de operación que no se versiona ni entra en las imágenes (design.md D13): las fotos de los
# datos de demostración, generadas con IA. Bucket privado, sin acceso público ni distribución por
# CloudFront; solo lo leen las instancias de la API (`aynisafe-tarea` lo sincroniza antes de sembrar).
# El operador sube las fotos con `aws s3 sync apps/api/data/demostracion/fotos s3://<bucket>/fotos-demostracion/`.

resource "aws_s3_bucket" "material" {
  bucket        = "aynisafe-material-${data.aws_caller_identity.actual.account_id}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "material" {
  bucket                  = aws_s3_bucket.material.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "material" {
  bucket = aws_s3_bucket.material.id
  rule { object_ownership = "BucketOwnerEnforced" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "material" {
  bucket = aws_s3_bucket.material.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

output "bucket_material" { value = aws_s3_bucket.material.bucket }
