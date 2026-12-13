# Observabilidad (design.md D10): filtros de métricas sobre los logs JSON de la API, panel único y
# cinco alarmas con aviso por correo. Sin agente en las EC2.

variable "region" { type = string }
variable "grupo_logs" { type = string }
variable "alb_sufijo" { type = string }
variable "grupo_destino_sufijo" { type = string }
variable "asg_nombre" { type = string }
variable "bd_identificador" { type = string }
variable "cache_id" { type = string }
variable "distribucion_id" { type = string }
variable "web_acl_nombre" { type = string }
variable "correo_alertas" {
  type    = string
  default = ""
}

locals {
  espacio = "AyniSafe"
  nodo    = "${var.cache_id}-001" # único nodo del grupo de replicación
  filtros = {
    CacheAcierto   = { patron = "{ $.evento = \"cache\" && $.resultado = \"acierto\" }", dimensiones = {} }
    CacheFallo     = { patron = "{ $.evento = \"cache\" && $.resultado = \"fallo\" }", dimensiones = {} }
    CacheError     = { patron = "{ $.evento = \"cache\" && $.resultado = \"error\" }", dimensiones = {} }
    ErrorInterno   = { patron = "{ $.evento = \"error_interno\" }", dimensiones = {} }
    Solicitudes5xx = { patron = "{ $.evento = \"solicitud\" && $.estado >= 500 }", dimensiones = {} }
    Asistente      = { patron = "{ $.evento = \"asistente\" }", dimensiones = { Resultado = "$.resultado" } }
  }
  alb = { LoadBalancer = var.alb_sufijo }
}

resource "aws_cloudwatch_log_metric_filter" "api" {
  for_each       = local.filtros
  name           = "aynisafe-${each.key}"
  log_group_name = var.grupo_logs
  pattern        = each.value.patron
  metric_transformation {
    name       = each.key
    namespace  = local.espacio
    value      = "1"
    unit       = "Count"
    dimensions = length(each.value.dimensiones) > 0 ? each.value.dimensiones : null
  }
}

# --- Avisos ----------------------------------------------------------------------------------------

resource "aws_sns_topic" "alertas" {
  name = "aynisafe-alertas"
}

# El correo no se versiona: llega por TF_VAR_correo_alertas. El responsable confirma la suscripción.
resource "aws_sns_topic_subscription" "correo" {
  count     = var.correo_alertas == "" ? 0 : 1
  topic_arn = aws_sns_topic.alertas.arn
  protocol  = "email"
  endpoint  = var.correo_alertas
}

locals {
  alarmas = {
    alb-5xx = {
      descripcion = "Mas de 5 respuestas 5xx de la API en 5 minutos."
      espacio     = "AWS/ApplicationELB", metrica = "HTTPCode_Target_5XX_Count", dims = local.alb
      estadistica = "Sum", periodo = 300, periodos = 1, umbral = 5, comparacion = "GreaterThanThreshold"
    }
    alb-p95 = {
      descripcion = "Latencia p95 de la API sobre 1,5 s durante 3 minutos."
      espacio     = "AWS/ApplicationELB", metrica = "TargetResponseTime", dims = local.alb
      estadistica = "p95", periodo = 60, periodos = 3, umbral = 1.5, comparacion = "GreaterThanThreshold"
    }
    hosts-sanos = {
      descripcion = "Menos de 2 instancias sanas durante 3 minutos."
      espacio     = "AWS/ApplicationELB", metrica = "HealthyHostCount"
      dims        = { LoadBalancer = var.alb_sufijo, TargetGroup = var.grupo_destino_sufijo }
      estadistica = "Minimum", periodo = 60, periodos = 3, umbral = 2, comparacion = "LessThanThreshold"
    }
    bd-cpu = {
      descripcion = "CPU de la base sobre 80 % durante 10 minutos."
      espacio     = "AWS/RDS", metrica = "CPUUtilization", dims = { DBInstanceIdentifier = var.bd_identificador }
      estadistica = "Average", periodo = 300, periodos = 2, umbral = 80, comparacion = "GreaterThanThreshold"
    }
    bd-almacenamiento = {
      descripcion = "Menos de 2 GB libres en la base."
      espacio     = "AWS/RDS", metrica = "FreeStorageSpace", dims = { DBInstanceIdentifier = var.bd_identificador }
      estadistica = "Minimum", periodo = 300, periodos = 1, umbral = 2147483648, comparacion = "LessThanThreshold"
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "alarma" {
  for_each            = local.alarmas
  alarm_name          = "aynisafe-${each.key}"
  alarm_description   = each.value.descripcion
  namespace           = each.value.espacio
  metric_name         = each.value.metrica
  dimensions          = each.value.dims
  statistic           = contains(["Sum", "Average", "Minimum", "Maximum", "SampleCount"], each.value.estadistica) ? each.value.estadistica : null
  extended_statistic  = contains(["Sum", "Average", "Minimum", "Maximum", "SampleCount"], each.value.estadistica) ? null : each.value.estadistica
  period              = each.value.periodo
  evaluation_periods  = each.value.periodos
  threshold           = each.value.umbral
  comparison_operator = each.value.comparacion
  treat_missing_data  = each.key == "hosts-sanos" ? "breaching" : "notBreaching"
  alarm_actions       = [aws_sns_topic.alertas.arn]
  ok_actions          = [aws_sns_topic.alertas.arn]
}

# --- Panel -----------------------------------------------------------------------------------------

locals {
  widget = { type = "metric", width = 8, height = 6 }
  paneles = [
    { titulo = "CloudFront: solicitudes y errores", region = "us-east-1", stat = "Sum", metricas = [
      ["AWS/CloudFront", "Requests", "DistributionId", var.distribucion_id, "Region", "Global"],
      [".", "4xxErrorRate", ".", ".", ".", ".", { stat = "Average", yAxis = "right" }],
      [".", "5xxErrorRate", ".", ".", ".", ".", { stat = "Average", yAxis = "right" }],
    ] },
    { titulo = "WAF: permitidas y bloqueadas", region = "us-east-1", stat = "Sum", metricas = [
      ["AWS/WAFV2", "AllowedRequests", "WebACL", var.web_acl_nombre, "Rule", "ALL"],
      [".", "BlockedRequests", ".", ".", ".", "."],
    ] },
    { titulo = "ALB: solicitudes y errores", region = var.region, stat = "Sum", metricas = [
      ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_sufijo],
      [".", "HTTPCode_Target_4XX_Count", ".", "."],
      [".", "HTTPCode_Target_5XX_Count", ".", "."],
      [".", "HTTPCode_ELB_5XX_Count", ".", "."],
    ] },
    { titulo = "ALB: latencia (s)", region = var.region, stat = "p50", metricas = [
      ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_sufijo, { stat = "p50" }],
      ["...", { stat = "p95" }],
      ["...", { stat = "p99" }],
    ] },
    { titulo = "Instancias: sanas, en servicio y deseadas", region = var.region, stat = "Minimum", metricas = [
      ["AWS/ApplicationELB", "HealthyHostCount", "TargetGroup", var.grupo_destino_sufijo, "LoadBalancer", var.alb_sufijo],
      ["AWS/AutoScaling", "GroupInServiceInstances", "AutoScalingGroupName", var.asg_nombre],
      [".", "GroupDesiredCapacity", ".", "."],
    ] },
    { titulo = "Instancias: CPU (%)", region = var.region, stat = "Average", metricas = [
      ["AWS/EC2", "CPUUtilization", "AutoScalingGroupName", var.asg_nombre],
      ["...", { stat = "Maximum" }],
    ] },
    { titulo = "Base: CPU y conexiones", region = var.region, stat = "Average", metricas = [
      ["AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", var.bd_identificador],
      [".", "DatabaseConnections", ".", ".", { yAxis = "right" }],
    ] },
    { titulo = "Base: memoria libre y latencia", region = var.region, stat = "Average", metricas = [
      ["AWS/RDS", "FreeableMemory", "DBInstanceIdentifier", var.bd_identificador],
      [".", "ReadLatency", ".", ".", { yAxis = "right" }],
      [".", "WriteLatency", ".", ".", { yAxis = "right" }],
    ] },
    { titulo = "Valkey: aciertos, fallos y conexiones", region = var.region, stat = "Sum", metricas = [
      ["AWS/ElastiCache", "CacheHits", "CacheClusterId", local.nodo],
      [".", "CacheMisses", ".", "."],
      [".", "CurrConnections", ".", ".", { stat = "Maximum", yAxis = "right" }],
      [".", "DatabaseMemoryUsagePercentage", ".", ".", { stat = "Maximum", yAxis = "right" }],
    ] },
    { titulo = "API: cache de aplicacion", region = var.region, stat = "Sum", metricas = [
      [local.espacio, "CacheAcierto"],
      [".", "CacheFallo"],
      [".", "CacheError"],
    ] },
    { titulo = "API: errores", region = var.region, stat = "Sum", metricas = [
      [local.espacio, "ErrorInterno"],
      [".", "Solicitudes5xx"],
    ] },
    { titulo = "API: asistente por resultado", region = var.region, stat = "Sum", metricas = [
      [{ expression = "SEARCH('{${local.espacio},Resultado} MetricName=\"Asistente\"', 'Sum', 300)", id = "asistente" }],
    ] },
  ]
}

resource "aws_cloudwatch_dashboard" "produccion" {
  dashboard_name = "aynisafe-produccion"
  dashboard_body = jsonencode({
    widgets = [for i, p in local.paneles : merge(local.widget, {
      x = (i % 3) * 8
      y = floor(i / 3) * 6
      properties = {
        title   = p.titulo
        region  = p.region
        stat    = p.stat
        period  = 300
        view    = "timeSeries"
        metrics = p.metricas
      }
    })]
  })
}

output "tema_alertas" { value = aws_sns_topic.alertas.arn }
