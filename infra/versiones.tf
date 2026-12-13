terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
  # Bucket creado por infra/arranque. Bloqueo nativo de S3 (sin DynamoDB).
  backend "s3" {
    bucket       = "aynisafe-tfstate-163957215926"
    key          = "produccion/terraform.tfstate"
    region       = "us-east-2"
    profile      = "aynisafe"
    encrypt      = true
    use_lockfile = true
  }
}

locals {
  etiquetas = { Proyecto = "AyniSafe", Entorno = "produccion" }
}

# Región permitida por la SCP del plan gratuito (D1).
provider "aws" {
  region  = var.region
  profile = var.perfil_aws
  default_tags { tags = local.etiquetas }
}

# Solo para el certificado de CloudFront y el WAF de alcance CLOUDFRONT (D1).
provider "aws" {
  alias   = "use1"
  region  = "us-east-1"
  profile = var.perfil_aws
  default_tags { tags = local.etiquetas }
}
