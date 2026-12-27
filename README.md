# AulaClara

Sistema de gestión escolar liviano con control de roles (`docente`, `direccion`, `familia`) y persistencia en Firestore.

## Estructura principal
- `index.html`: acceso institucional y modo demo local.
- `panel.html`: panel operativo para `docente` (edición) y `direccion` (solo lectura).
- `familia.html`: vista de seguimiento en solo lectura para familias.
- `firebase-config.js`: inicialización de Auth/Firestore y helpers de sesión.
- `firestore.rules`: reglas de seguridad por rol y esquema mínimo.