## Resumen

<!-- Qué cambia y por qué. Enlaza el requisito del PRD si aplica (FR-xx / CMS-xx). -->

## Tipo de cambio

- [ ] Funcionalidad
- [ ] Corrección
- [ ] Esquema de contenido (Sanity o Supabase)
- [ ] Documentación / configuración

## Verificación

- [ ] `npm run check` (lint, tipos, formato y pruebas unitarias)
- [ ] `npm run build && npm run test:e2e`
- [ ] Si cambió el esquema o una consulta GROQ: `npm run typegen` y tipos subidos; si cambió la migración SQL, validar el esquema en Supabase local
