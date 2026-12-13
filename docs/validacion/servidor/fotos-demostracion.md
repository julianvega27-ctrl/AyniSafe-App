# Fotos de los datos de demostración

Cambio OpenSpec `despliegue-aws`, tareas 9.1 y 9.2. Revisión del 13/12/2026.

## Procedencia

- **Origen:** 20 imágenes **generadas con IA**, aportadas por el responsable del proyecto. No son fotos reales ni de terceros. No muestran personas, lugares ni vehículos identificables.
- **Uso:** solo como evidencia de los incidentes sembrados en el entorno de exposición (`npm run demostracion -- sembrar`).
- **Dónde viven:**
  - En local, en `apps/api/data/demostracion/fotos/`. Esa carpeta está excluida en `.gitignore` y `apps/api/.dockerignore`: las fotos no entran al repositorio ni a ninguna imagen.
  - En el servidor, en el bucket privado `aynisafe-material-<cuenta>`, bajo el prefijo `fotos-demostracion/` (`infra/material.tf`). El bucket no tiene acceso público ni pasa por CloudFront. Solo el rol de las instancias puede leer ese prefijo.
  - `aynisafe-tarea` las sincroniza en el host y las monta en solo lectura en el contenedor `tareas` (`DEMOSTRACION_FOTOS`).
  - Desde ahí se suben a Cloudinary por el puerto de evidencias, como cualquier foto ciudadana.
- **Retiro:** `npm run demostracion -- retirar` borra las fotos del almacén de evidencias. `terraform destroy` vacía y elimina el bucket (`force_destroy`).

Comando para subirlas, una vez aplicado `infra/material.tf` (lo ejecuta el responsable con su perfil):

```powershell
aws s3 sync apps/api/data/demostracion/fotos "s3://$(terraform -chdir=infra output -raw bucket_material)/fotos-demostracion/" --profile aynisafe --region us-east-2
```

## Revisión

Criterios:

- **Rostros:** que no aparezca un rostro nítido de frente.
- **Matrículas:** que ninguna placa sea legible.
- **Textos:** que no haya rótulos ni marcas reales.
- **Coherencia:** que la escena concuerde con el texto del caso.

Como las imágenes son sintéticas, ningún rostro corresponde a una persona real. Aun así, se aplicó el mismo criterio que a una foto ciudadana.

| Archivo | Caso | Rostros | Matrículas | Observación |
|---|---|---|---|---|
| accidente-transito-1 | accidente-av-independencia | Difuminados o de espaldas | Ninguna legible | — |
| acoso-1 | acoso-paradero | Pixelados | Ninguna legible | Texto ajustado: el acoso ocurre en el paradero |
| actividad-sospechosa-1 | actividad-sospechosa-cochera | De espaldas, con capucha | Difuminadas | Texto del caso reescrito: la escena es una cochera de noche |
| agresion-1 | agresion-vereda | Difuminados | Ninguna legible | — |
| asalto-1 | asalto-plaza | Pasamontañas o pixelado | Ninguna | Texto reescrito: arma y joven en una banca, no cuchillo en el paradero |
| asalto-2 | asalto-anochecer | De espaldas o cubiertos | Ninguna | Texto reescrito: ya no es un asalto a un taxista |
| danos-sismo-1 | danos-sismo-pared | Peatones lejanos | Ninguna legible | Texto ajustado: caen ladrillos, no tejas |
| deslizamiento-1 | deslizamiento-ladera | Ninguno | Ninguna visible | «Trocha» cambiada por «carretera» |
| emergencia-medica-1 | emergencia-medica-vereda | Cubierto por el teléfono; la persona tendida, de espaldas | Difuminada | Texto ajustado: ocurre en la vereda, no en el mercado |
| incendio-1 | incendio-vivienda | Ninguno | Ninguna | Texto ajustado: vivienda de un piso |
| inundacion-1 | inundacion-jiron | De espaldas | Sumergidas o no visibles | — |
| inundacion-2 | inundacion-jiron | Ninguno | Lejanas, ilegibles | — |
| pelea-1 | pelea-discoteca | Perfiles parciales, sin rostro frontal | Ninguna | Es la imagen más expuesta del lote: se acepta por ser sintética |
| robo-1 | robo-cartera | Capucha; la víctima, de perfil y cubierta por el pelo | Ilegibles | Texto reescrito: robo de cartera en la vereda |
| robo-2 | robo-celular-moto | Casco y pasamontañas; la víctima, de perfil y cubierta | Ninguna visible | — |
| robo-3 | robo-celular-vereda | Casco; la víctima, de espaldas | Difuminadas o ilegibles | Texto reescrito: arrebato en moto, no una tienda forzada |
| vandalismo-1 | vandalismo-local | Ninguno | Ninguna | Texto reescrito: pintas y tacho volcado. Las firmas pintadas no son legibles |
| vandalismo-2 | vandalismo-parque | De espaldas, con capucha | Ninguna | Texto reescrito: pintas junto a las bancas |
| violencia-1 | violencia-calle | Gorra de perfil; la víctima, de espaldas | Ninguna | Texto reescrito: agresión en la calle, no dentro de una vivienda |
| violencia-2 | violencia-plaza | Lejanos y de perfil | Ninguna | Texto ajustado: ocurre en la plaza |

**Resultado:** las 20 imágenes se aceptan. Ninguna tiene una placa legible ni un rostro frontal nítido.

En 14 casos, el texto se reescribió o se ajustó para que describa la escena de la foto. Las claves internas de los casos cambiaron en consecuencia; aún no se había sembrado nada.

## Qué no se verificó

- **Fotos sembradas:** la siembra en el servidor (tarea 9.3) todavía no se ha ejecutado. Tampoco se ha comprobado en el panel que las fotos se muestren bien.
- **Recompresión:** la revisión fue visual, sobre los PNG originales. No se revisó si la recompresión de Cloudinary vuelve legible algún detalle difuminado; es improbable, porque reduce la resolución.
