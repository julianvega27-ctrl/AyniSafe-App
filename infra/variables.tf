variable "region" {
  description = "Región de los recursos regionales (la SCP de la cuenta solo permite us-east-2)."
  type        = string
  default     = "us-east-2"
}

variable "perfil_aws" {
  description = "Perfil de la AWS CLI con el que se aplica Terraform."
  type        = string
  default     = "aynisafe"
}

variable "dominio" {
  description = "Dominio del proyecto, delegado a Route 53."
  type        = string
}

variable "correo_alertas" {
  description = "Correo que recibe las alarmas (debe confirmar la suscripción de SNS)."
  type        = string
  default     = ""
}

variable "github_repo" {
  description = "Repositorio propietario/nombre autorizado a desplegar por OIDC."
  type        = string
}

variable "github_repo_inmutable" {
  description = "Sujeto inmutable del repositorio (propietario@id/repositorio@id), si GitHub lo usa en el token OIDC."
  type        = string
  default     = ""
}

variable "generador_carga" {
  description = "Crea la EC2 temporal del generador k6 (solo durante el ensayo)."
  type        = bool
  default     = false
}
