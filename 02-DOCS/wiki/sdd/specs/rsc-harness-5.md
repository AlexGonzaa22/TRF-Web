---
type: spec
title: Spec — Actualizar el harness rsc a la versión 5
description: Qué y por qué de pasar el harness rsc del proyecto de 4.2.2 a 5.1.6, y qué cambia en el día a día.
tags: [sdd, spec, harness]
timestamp: 2026-12-29T00:00:00Z
topic: sdd
slug: rsc-harness-5
branch: claude/trusting-einstein-a5rpy3
status: approved
---

# Spec — Actualizar el harness rsc a la versión 5

> Slug: `rsc-harness-5` · Status: approved (usuario, 2026-12-29: «Apruebo la spec») · Created: 2026-12-29
> Inherits: [constitution](../constitution.md)

## Problem & why
El proyecto declara el harness rsc 4.2.2 (el conjunto de skills, controles y
avisos que guían a los asistentes en este repo). La versión publicada es la
5.1.6. El usuario pidió actualizarlo el 2026-12-29 para usar «rsc brain», el
cerebro compartido, que la versión instalada no ofrece igual.

**Objeción registrada antes de escribir la spec.** Es un salto de versión
mayor: no solo trae skills nuevas, cambia el comportamiento diario (ver
*Behaviour*). El usuario decidió seguir adelante; la duda queda escrita aquí.

## Cost of not building it
Poco a corto plazo: el harness 4.2.2 funciona y el trabajo sobre `/modern2`
no depende de él. El coste real es no poder conectar el proyecto a un cerebro
rsc y quedarse en una versión que ya no recibe correcciones.

## The cheapest alternative
Actualizar el harness solo en la máquina de quien lo necesite, sin tocar lo
que declara el repositorio. No basta: el repo seguiría declarando 4.2.2, y
cada asistente que lo abra vería que lo instalado no coincide con lo declarado
y lo trataría como un harness roto.

## Goals
- El repositorio declara la versión 5.1.6 y un harness sano en esa versión.
- Cualquier máquina que clone o actualice el repo llega a un harness sano con
  un único paso de sincronización.
- El código de la aplicación y sus instrucciones de proyecto no cambian.

## Non-goals / out of scope
- Conectar el proyecto al cerebro `trf-web`. Es un paso aparte, en la máquina
  donde corre el cerebro.
- Añadir, quitar o configurar skills, o cambiar el flujo de trabajo («main»
  abierto, constitución 9).
- Desactivar o relajar ninguno de los controles nuevos.
- Tocar backend, frontend, tests o documentación de la aplicación.
- Actualizar el harness en las otras máquinas (alexia, LAPTOP-SIS01): cada una
  se sincroniza al traer el cambio.

## Users & context
Quien trabaja en este repo con un asistente: el usuario en sus dos equipos y
las sesiones de asistente que abre (Claude en la nube y otra sesión que
también hace commits en `/modern2`).

## What the user can do
Con el repo actualizado, cualquier persona con el proyecto clonado puede
sincronizar su máquina a la versión declarada y trabajar con el harness 5. No
hace falta ningún permiso especial ni configuración previa.

## What result they get
Tras sincronizar, el chequeo de salud del harness responde literalmente:

```
Harness health: healthy
Onboarding readiness: ready
```

y su resumen indica la versión `5.1.6` para el proyecto. Esta salida se observó
en la máquina donde se preparó el cambio (2026-12-29).

## What it must respect
- **Constitución 9:** los cambios siguen entrando directos a la rama por
  defecto; la actualización no abre ni exige ramas.
- **Instrucciones del proyecto (`AGENTS.md`):** las secciones propias del
  proyecto (mapa del repositorio, arquitectura, convenciones) quedan intactas.
- **Constitución 2:** el control de sintaxis de la aplicación sigue pasando.
- **Decisiones previas:** el registro de decisiones no contiene ninguna que
  fije una versión del harness; no se pisa ninguna.
- La configuración de skills instaladas y de asistente destino se conserva.

## How it proves it
- El chequeo de salud del harness, ejecutado tras la actualización, con su
  salida copiada en el archivo de verificación.
- La lista de archivos cambiados por la rama, que demuestra que nada fuera del
  harness se ha tocado.
- Una sincronización sobre un clon limpio, con el estado del repositorio antes
  y después.

## Behaviour
- Main path: el repo declara 5.1.6; al sincronizar, el harness queda sano y
  las mismas skills que había siguen disponibles.
- Cambios visibles en el día a día respecto a la versión 4:
  - Los archivos internos del harness pasan a ser **locales de cada máquina**
    y dejan de viajar con el repositorio.
  - Un control nuevo **impide subir** una rama clasificada de riesgo alto
    (toca secretos o autenticación) sin una spec aprobada enlazada a esa rama
    y sin una revisión de tres agentes registrada. Una rama que solo toca el
    harness **no** se rechaza.
  - El compartido automático de documentación queda **apagado** en este
    proyecto (ver *Revisions*).
- Edge cases: una máquina que trae el cambio y aún no ha sincronizado tiene el
  harness «sin construir» hasta que lo haga; el asistente lo avisa una vez.
- Error paths: si la sincronización falla, el repo sigue utilizable y existe
  una copia recuperable del estado anterior.

## Acceptance criteria
- Given el repo en esta rama, When se ejecuta el chequeo de salud del harness,
  Then responde «Harness health: healthy» y versión 5.1.6.
- Given la rama comparada con la rama por defecto, When se listan los archivos
  cambiados por esta actualización, Then ninguno pertenece a backend, frontend
  ni tests.
- Given `AGENTS.md` antes y después, When se comparan sus secciones de
  proyecto (desde «Project overview»), Then son idénticas.
- Given un clon limpio de la rama, When se sincroniza a la versión declarada,
  Then el chequeo de salud responde «healthy» y el repositorio no muestra
  ningún archivo versionado modificado.
- Given una rama clasificada de riesgo alto (secretos o autenticación) sin
  spec enlazada, When se intenta subir, Then la subida se rechaza con un
  mensaje que nombra la spec que falta.

## Points to clarify
- **suposición tomada** — los archivos internos del harness y los enlaces a
  las skills dejan de estar versionados en este repo. *Base:* la versión 5 los
  marca como locales de máquina, y las instrucciones del proyecto ya tratan
  «declaración sin harness construido» como un clon normal que se sincroniza.
  *Riesgo:* si se quiere seguir versionándolos, cada sincronización en otra
  máquina ensuciará el repositorio y el cuarto criterio no se cumple.
- **suposición tomada** — (revertida, ver *Revisions*) el compartido
  automático de documentación quedaba activado. *Base:* venía por defecto.
  *Qué pasó:* publicaba solo en un repositorio público; se apagó.
- **decisión diferida** — tras actualizar, tres comandos de sesión (guardar,
  reanudar y aprender) quedan sin skill detrás. El chequeo de salud dice que no
  vuelve el harness insano. Restaurarlos o retirarlos queda fuera de este
  ciclo.
- **área no formulable** — cómo convive el control nuevo de subida con la otra
  sesión que hace commits en `/modern2` sin specs; aún no se ha visto chocar.

## Revisions
- **2026-12-29 — tras la revisión de tres agentes (después de la aprobación;
  pendiente de que el usuario confirme estos dos cambios).**
  - *Criterio 5 corregido.* Decía que se rechaza «una rama que toca el
    harness». Es falso: el control deja pasar las ramas que solo tocan el
    harness. Esta rama se rechazó porque, al dejar de versionar 1227 archivos,
    algunos se clasifican como secretos o autenticación. El criterio ahora dice
    lo que el control hace de verdad.
  - *Compartido automático apagado.* Se aprobó dejarlo activado. Al revisarlo
    se vio que había subido por su cuenta la rama `rsc/knowledge` (tres
    commits de documentación) a un repositorio **público**, sin que nadie
    pidiera subir nada. Se apagó con la orden del propio harness. La rama ya
    subida sigue en el remoto: borrarla es decisión del usuario.
