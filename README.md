# Portafolio profesional y CMS · Diego Yeferson

**Big Data · Ciencia de Datos · IA Aplicada** — _Transformando datos en soluciones reales_

[![CI](https://github.com/dii-yeferson/Portafolio-/actions/workflows/ci.yml/badge.svg)](https://github.com/dii-yeferson/Portafolio-/actions/workflows/ci.yml)

Sitio público de alto rendimiento con un panel editorial propio en `/administrador`.
Supabase gestiona el contenido activo; Sanity, su Studio y los datos originales se conservan
para compatibilidad y migraciones controladas.

| Capa            | Tecnología                                                        |
| --------------- | ----------------------------------------------------------------- |
| Framework       | Next.js 16 (App Router, React 19, TypeScript estricto, Turbopack) |
| CMS activo      | Supabase Postgres, Auth, Storage, RLS y panel `/administrador`    |
| CMS conservado  | Sanity 6, esquemas, tipos, datos originales y webhook legado      |
| Diseño          | Tailwind CSS 4 · sistema Aurora Graphite (ADN de Qurri y Mikuy)   |
| Movimiento      | Motion, animaciones CSS por scroll y globo de datos en Canvas 2D  |
| Validación      | Zod 4 (API) y reglas de Sanity con mensajes en español            |
| Calidad         | ESLint 9 (`eslint-config-next`), Prettier, Vitest 5, Playwright   |
| Hosting y CI/CD | Vercel + GitHub Actions + Dependabot                              |

---

## Arquitectura

```text
                    Navegador
                        │
                        ▼
                   Next.js 16 · App Router
       ┌───────────────────┼──────────────────────┐
       ▼                   ▼                      ▼
 Sitio público      /administrador           Rutas API
       │              Supabase Auth          contenido/assets
       │                   │                      │
       └────────── Supabase Postgres/Auth/Storage ┘
                           │
                    RLS + políticas

 Sanity original ── importación manual y no destructiva ──► Supabase
       └──────── webhook legado ──► /api/revalidate
```

**Flujo editorial:**

1. El administrador inicia sesión en `/administrador`; la membresía está en `admin_users` y
   las políticas RLS restringen lecturas y escrituras.
2. Los registros pueden guardarse como borradores o publicarse; el guardado invalida las etiquetas
   de caché correspondientes.
3. Las imágenes, documentos y audio se guardan en `site-media`. Los MP4 de hasta 50 MB y 5–60
   segundos se cargan directamente a `project-videos` con TUS; la función de Supabase valida el
   archivo almacenado. Los videos más largos se enlazan desde YouTube o Vimeo.

Sin credenciales de Supabase, el sitio muestra el **contenido de demostración**
(`src/content/demo.ts`). Sanity no se modifica al habilitar Supabase; la importación disponible
funciona primero en modo de simulación y solo permite escribir con `--apply` a Supabase local.

## Interfaz

**Vidrio líquido + minimalismo** sobre el sistema «Aurora Graphite».

- **Dos temas:** grafito (oscuro, por defecto) y porcelana (claro). El botón sol / luna revela el
  tema nuevo en un círculo que nace del botón; la elección se recuerda y no hay parpadeo al
  cargar (script en `<head>`). El globo cambia de paleta con el tema.
- **Dos idiomas:** español en `/` e inglés en `/en`, con la misma página al cambiar (ES / EN),
  `hreflang`, sitemap bilingüe y textos del CMS en ambos idiomas (campos _English_; si un campo
  en inglés está vacío se usa el español).
- **Píldora de vidrio** en la barra superior con idioma y tema (también en el menú del celular).
- **Tipografía:** Nunito firme + **serif itálica de acento** (Instrument Serif) + mono en
  mayúsculas para anillos y etiquetas. En cualquier título del panel, lo que va entre asteriscos
  sale en serif itálica: `Proyectos que *resuelven algo.*`
- **Voz:** frases cortas en primera persona repartidas por la página. Sin rayas largas, sin
  comillas angulares y sin listas numeradas: la forma de trabajar es un **subtítulo vivo** en
  serif itálica que cambia solo.

| Sección / página    | Contenido                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Hero                | Tu foto delante del globo de datos, que gira con un halo suave y un punto de luz en órbita; nombre que se arma en 3D. |
| Sobre mí            | Una idea grande, subtítulo vivo, **trayectoria** (experiencia + formación) y con qué trabajas.                        |
| Proyectos           | Filtro segmentado, proyecto insignia, tarjetas con **me gusta** y tus **repositorios de GitHub** al final.            |
| Certificaciones     | Lista con ícono tecnológico, emisor, año y verificación oficial.                                                      |
| Recomendaciones     | Solo aparece cuando apruebas alguna: foto, nombre, cargo y sello **Verificado con LinkedIn**.                         |
| Cierre              | Pieza de movimiento sin nada que tocar: letras que se arman con el scroll y un anillo que gira, hacia el contacto.    |
| Contacto            | Formulario (ventana en computadora, hoja que se arrastra en el celular), CV y redes.                                  |
| `/proyectos/[slug]` | Estudio de caso + **me gusta** + **Publicar en LinkedIn** / copiar enlace / compartir.                                |
| `/recomendar`       | Enlace para que un docente deje su recomendación verificada con LinkedIn.                                             |

### Música ambiental

- En el panel: **Música ambiental**, solo para ti. Pega un enlace de YouTube o sube un audio
  (MP3/OGG, tiene prioridad), ajusta el volumen inicial y actívala o apágala.
- En el sitio intenta sonar sola con el volumen subiendo despacio. Si el navegador lo
  bloquea, aparece un aviso de vidrio discreto, **Activar sonido**, y la música arranca con el
  primer toque o clic.
- El botón de la píldora superior pausa o reanuda la música y muestra un ecualizador mientras
  suena. Si un visitante la pausa, se recuerda.
- Con YouTube se usa el reproductor oficial oculto (`youtube-nocookie.com`). Las normas de
  YouTube piden que el reproductor sea visible, así que para un uso 100 % seguro y más rápido
  conviene **subir el audio** (con derechos de uso) en lugar del enlace.

### Movimiento (criterios de Emil Kowalski y del recetario de scroll)

- **Lenis sobre el scroll nativo** (nunca virtual), solo con mouse o trackpad: `lerp: 0.09`,
  `syncTouch: false`; en el celular manda la inercia del dedo. Lenis corre dentro del mismo
  bucle de animación de Motion (un solo `requestAnimationFrame`).
- **`position: sticky`** para la escena del cierre (sin pin de JS) y animaciones CSS ligadas al
  scroll (`animation-timeline`), que corren fuera del hilo principal.
- **Solo `transform` y `opacity`.** Curvas fuertes de salida, nada aparece desde `scale(0)`,
  botones que ceden a `0.97`, hover solo con puntero fino y todo respeta «reducir movimiento».
- **Me gusta:** el corazón late, suelta partículas aurora, deja una onda y suena un «pop»
  cristalino sintetizado con Web Audio (sin archivos, volumen bajo).
- **Vaul** para la hoja inferior del formulario en el celular (curva tipo iOS, arrastrar para
  cerrar).
- **Por qué no hay partículas para el nombre:** el globo ya es un campo de partículas; repetir el
  recurso le quitaría fuerza. El nombre usa letras en 3D, que es más limpio.

## Estructura

```text
├── sanity.config.ts            # Studio: esquemas, singleton y herramientas
├── sanity.cli.ts               # CLI: proyecto, extracción de esquema y TypeGen
├── scripts/
│   ├── seed.ts                 # Contenido inicial del diseño (npm run seed)
│   └── generate-globe-mask.mjs # Máscara de continentes del globo
├── src/
│   ├── app/
│   │   ├── (site)/             # Portada, /proyectos, /certificaciones, /sobre-mi
│   │   ├── api/                # revalidate · cv · contact · search · health
│   │   ├── studio/[[...tool]]/ # Sanity Studio embebido
│   │   ├── layout.tsx          # Fuentes, metadatos globales (SEO / OG / Twitter)
│   │   ├── sitemap.ts · robots.ts
│   ├── components/             # UI: hero y globo, secciones, tarjetas, íconos, diálogos
│   ├── content/demo.ts         # Contenido de demostración (solo sin Sanity)
│   ├── lib/                    # Dominio: SEO, contacto, rate limit, búsqueda, URLs
│   └── sanity/
│       ├── env.ts              # Configuración desde variables de entorno
│       ├── lib/                # Cliente, fetch con caché, consultas GROQ, repositorio
│       ├── schemaTypes/        # Modelos CMS-01 … CMS-04
│       ├── structure.ts        # Navegación del Studio
│       └── types.ts            # Tipos generados por Sanity TypeGen (no editar)
└── tests/
    ├── unit/                   # Vitest: dominio, rutas API y contrato del CMS
    └── e2e/                    # Playwright: API + sitio (escritorio y móvil)
```

## Puesta en marcha

Requisitos: **Node.js ≥ 22.12** (ver `.nvmrc`) y npm.

```bash
npm ci
```

1. **Prepara Supabase** local o el proyecto que vayas a usar y aplica, en orden,
   los archivos de `supabase/migrations/`. La aplicación y la cuenta de administrador no
   se aprovisionan automáticamente.
2. **Configura el entorno:**

   ```bash
   cp .env.example .env.local
   ```

   Para contenido activo, define `NEXT_PUBLIC_SUPABASE_URL` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `SUPABASE_SERVICE_ROLE_KEY` solo se usa en servidor;
   nunca la publiques ni la incluyas en variables `NEXT_PUBLIC_*`.

3. **(Opcional) Habilita al administrador:** define `ADMIN_EMAIL` y la clave service role en
   `.env.local`, después ejecuta `npm run provision:admin`. Si la cuenta no existe, el script
   envía una invitación; si existe, la agrega a `admin_users`. No lo ejecutes hasta estar listo
   para realizar esa invitación/escritura.
4. **(Opcional) Conserva e importa Sanity:** la migración es de solo lectura por defecto:

   ```bash
   npm run migrate:supabase
   ```

   `--apply` solo permite como destino una instancia local en `localhost` o `127.0.0.1`, y
   requiere `SUPABASE_MIGRATION_TARGET=local`. La importación no borra ni modifica Sanity.
   Define `SANITY_SOURCE_PROJECT_ID`, `SANITY_SOURCE_DATASET` y un token de lectura; el dataset
   debe elegirse explícitamente.

5. **(Legado) El Studio de Sanity** y su semilla siguen disponibles para mantener el esquema y los
   datos originales; `/studio` ahora dirige al panel activo `/administrador`.
6. **Inicia el entorno de desarrollo:**

   ```bash
   npm run dev
   ```

   Sitio: <http://localhost:3000> · panel: <http://localhost:3000/administrador>

## Variables de entorno

| Variable                          | Obligatoria  | Uso                                                                      |
| --------------------------------- | ------------ | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SITE_URL`            | Producción   | URL canónica (SEO, Open Graph, sitemap). Respaldo: dominio de Vercel     |
| `NEXT_PUBLIC_SUPABASE_URL`        | CMS activo   | URL del proyecto Supabase                                                |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`   | CMS activo   | Clave pública de Supabase; RLS sigue siendo obligatoria                  |
| `SUPABASE_SERVICE_ROLE_KEY`       | Admin/import | Solo servidor y scripts; nunca exponerla al navegador                    |
| `ADMIN_EMAIL`                     | Provisionar  | Cuenta invitada/promovida por `npm run provision:admin`                  |
| `SUPABASE_MIGRATION_TARGET`       | Importación  | Debe ser `local` para permitir `migrate:supabase -- --apply`             |
| `SANITY_SOURCE_PROJECT_ID`        | Importación  | Proyecto original de Sanity                                              |
| `SANITY_SOURCE_DATASET`           | Importación  | Dataset original; elección explícita                                     |
| `SANITY_SOURCE_READ_TOKEN`        | Importación  | Token de lectura de Sanity                                               |
| `NEXT_PUBLIC_SANITY_PROJECT_ID`   | Legado       | Conserva la configuración del proyecto de Sanity                         |
| `NEXT_PUBLIC_SANITY_DATASET`      | Legado       | Dataset (por defecto `production`)                                       |
| `NEXT_PUBLIC_STUDIO_ADMIN_EMAILS` | Legado       | Allowlist del antiguo Studio                                             |
| `NEXT_PUBLIC_SANITY_API_VERSION`  | Legado       | Versión fija de la API (por defecto `2026-10-01`)                        |
| `SANITY_REVALIDATE_SECRET`        | Legado       | Secreto del webhook Sanity → `/api/revalidate`                           |
| `CONTENT_REVALIDATE_SECRET`       | No           | Revalidación firmada del CMS activo                                      |
| `RESEND_API_KEY`                  | No           | Envío del formulario de contacto mediante [Resend](https://resend.com)   |
| `CONTACT_FROM_EMAIL`              | No           | Remitente verificado en Resend                                           |
| `CONTACT_TO_EMAIL`                | No           | Destinatario; si falta se usa el correo de _Configuración del sitio_     |
| `SANITY_API_WRITE_TOKEN`          | No           | Token _Editor_ de Sanity: activa los **me gusta** y las recomendaciones  |
| `AUTH_SECRET`                     | No           | Firma la sesión de LinkedIn (mín. 32 caracteres, `openssl rand -hex 32`) |
| `LINKEDIN_CLIENT_ID`              | No           | App de LinkedIn con «Sign In with LinkedIn using OpenID Connect»         |
| `LINKEDIN_CLIENT_SECRET`          | No           | Secreto de esa app                                                       |
| `GITHUB_TOKEN`                    | No           | Opcional: sube el límite de la API de GitHub (sin permisos)              |

Sin `RESEND_API_KEY`, el formulario responde `503` y la interfaz ofrece el enlace
`mailto:` como alternativa.

## Panel de administración (`/administrador`)

Panel editorial privado de Supabase. Necesita el proyecto configurado, la migración SQL aplicada
y una cuenta habilitada en `admin_users`.

- **Acceso:** inicia sesión con Supabase Auth. Una persona administradora puede aprovisionarse
  con `npm run provision:admin` (ver advertencia en Puesta en marcha); el script puede enviar
  una invitación y escribir en la tabla de membresía.
- **Contenido:** el editor permite crear, guardar y eliminar registros de perfil, proyectos,
  certificaciones, redes, recomendaciones y música. Los proyectos conservan el estado `draft`,
  `published` o `archived`; la vista previa privada usa el ID del registro.
- **Assets:** imágenes, documentos y audio conservan la carga existente. Los videos de proyecto
  aceptan MP4 de hasta 50 MB y 5–60 segundos: el panel obtiene una autorización firmada como
  administrador, el navegador sube con TUS directamente a `project-videos` y
  `validate-project-video` verifica firma, tamaño y duración en Supabase antes de registrar los
  metadatos. Los videos más largos se enlazan desde YouTube o Vimeo. Se detectan dimensiones y
  proporción; desde el panel se puede elegir una proporción personalizada, portada, autoplay
  silenciado y repetición. El reproductor tiene controles nativos y un botón accesible de sonido.
  Para habilitarlo, aplica la migración nueva y despliega manualmente la función; esta rama no
  aplica cambios al proyecto remoto.
- **Sanity:** `/studio` redirige al panel activo. El Studio, los esquemas, tipos y datos originales
  se conservan; no se borran ni se actualizan con la migración de contenido.

### Recomendaciones verificadas con LinkedIn

1. En [LinkedIn Developers](https://www.linkedin.com/developers/apps) crea una app y activa el
   producto **Sign In with LinkedIn using OpenID Connect**.
2. En _Auth → Authorized redirect URLs_ agrega `https://TU-DOMINIO/api/auth/linkedin/callback`.
3. Define `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` y `AUTH_SECRET`.
4. Comparte `https://TU-DOMINIO/recomendar` con tu docente. Inicia sesión con LinkedIn, escribe y
   la recomendación llega a _Recomendaciones → Pendiente_. Cámbiala a _Aprobada_ para publicarla.

Nadie puede firmar en nombre de otra persona: el nombre y la foto vienen de LinkedIn, no del
formulario. El correo de quien recomienda nunca se guarda. LinkedIn no entrega la URL del perfil
por esta vía, así que la persona puede pegarla (se valida que sea `linkedin.com/in/...`).

### GitHub y me gusta

- **GitHub:** escribe tu usuario en _Contacto y CV → Usuario de GitHub_ (o deja el enlace de
  GitHub en redes). Tus repositorios públicos aparecen solos, sin forks ni archivados, y se
  actualizan cada hora.
- **Me gusta:** cada proyecto tiene en el panel un número inicial (_Me gusta iniciales_) al que
  se suman los «me gusta» reales de los visitantes. Con `SANITY_API_WRITE_TOKEN` el conteo se guarda en Sanity (documentos
  `likes-<slug>`, de solo lectura en el panel). Sin el token, el corazón funciona solo en el
  navegador de cada visitante.

## Modelo de contenido (CMS)

| Documento        | Requisito | Reglas de negocio                                                                                                                                                                                   |
| ---------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `siteSettings`   | CMS-01    | **Singleton** (no se puede crear, duplicar ni eliminar). Textos globales, retrato, frases del hero, formación, habilidades, principios, SEO y el **CV en PDF** activo (se valida la extensión).     |
| `project`        | CMS-02    | Estados **Borrador / Publicado / Archivado**: solo `Publicado` es público. Orden por `sortOrder` ascendente. Estructura de estudio de caso: problema, metodología, solución, resultados y métricas. |
| `certification`  | CMS-03    | URLs **solo HTTPS**; emisión obligatoria y no futura; vencimiento **opcional** y posterior a la emisión; exige URL de verificación o imagen.                                                        |
| `socialLink`     | CMS-04    | Interruptor de visibilidad; HTTPS para redes y `mailto:` para correo.                                                                                                                               |
| `recommendation` | Nuevo     | Llega desde `/recomendar` como **Pendiente**; solo **Aprobada** es pública. Nombre y foto de LinkedIn de solo lectura.                                                                              |
| `likeCounter`    | Nuevo     | Contador de me gusta por proyecto. Lo escribe solo la API.                                                                                                                                          |

Todas las imágenes exigen texto alternativo (accesibilidad). Las categorías y estados
viven en `src/lib/taxonomy.ts`, la única fuente de verdad para el Studio y los filtros.

Tras modificar un esquema o una consulta GROQ, regenera los tipos:

```bash
npm run typegen
```

## Revalidación con webhooks

En _sanity.io/manage → API → Webhooks → Create webhook_:

| Campo       | Valor                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| URL         | `https://TU-DOMINIO/api/revalidate`                                                                     |
| Dataset     | `production`                                                                                            |
| Trigger on  | Create, Update, Delete                                                                                  |
| Filter      | `_type in ["siteSettings", "project", "certification", "socialLink", "recommendation", "ambientMusic"]` |
| Projection  | `{_type, _id}`                                                                                          |
| HTTP method | `POST`                                                                                                  |
| Drafts      | Desactivado                                                                                             |
| Secret      | El mismo valor de `SANITY_REVALIDATE_SECRET`                                                            |

Respuestas: `200` revalidado (o tipo ignorado, sin reintentos), `400` cuerpo inválido,
`401` firma inválida o ausente, `500` secreto no configurado.

## API

| Método            | Ruta                                 | Descripción                                                                                                      |
| ----------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `GET`             | `/cv` · `/api/cv`                    | Descarga directa del CV (redirección `307` al CDN de Sanity con `?dl=CV-Nombre.pdf`); `404` si no hay CV.        |
| `POST`            | `/api/contact`                       | Formulario de contacto. JSON validado con Zod, honeypot, mismo origen, límite de 10 KB y 5 envíos/10 min por IP. |
| `GET`             | `/api/search?q=`                     | Búsqueda de contenido activo en proyectos y certificaciones. 60 consultas/min por IP.                            |
| `POST`            | `/api/revalidate`                    | Revalidación firmada del CMS o webhook legado de Sanity.                                                         |
| `GET/POST/DELETE` | `/api/admin/content`                 | CRUD editorial autenticado; los borradores permanecen privados por RLS.                                          |
| `POST`            | `/api/admin/assets`                  | Carga autenticada de imágenes, documentos y audio hasta 10 MiB.                                                  |
| `POST`            | `/api/admin/assets/video-upload`     | Emite un token TUS temporal y limitado a una ruta para un administrador; no recibe el archivo.                   |
| `POST`            | `validate-project-video` (Supabase)  | Verifica firma, tamaño y duración del MP4 ya almacenado y registra sus metadatos.                                |
| `GET`             | `/api/health`                        | Sonda de disponibilidad.                                                                                         |
| `GET`             | `/api/likes?slugs=`                  | Conteos de me gusta (`{ enabled, counts }`). 120 lecturas/min por IP.                                            |
| `POST`            | `/api/likes`                         | `{ slug, action: "like" \| "unlike" }`, solo proyectos publicados. 30 votos/min por IP.                          |
| `GET`             | `/api/og` · `/api/og/project/[slug]` | Imágenes 1200 × 630 para compartir (portada y cada proyecto), en `?lang=es\|en`.                                 |
| `GET`             | `/api/auth/linkedin`                 | Inicia sesión con LinkedIn (OpenID Connect, `state` anti-CSRF).                                                  |
| `POST`            | `/api/recommendations`               | Guarda una recomendación pendiente; exige la sesión firmada de LinkedIn. 3 envíos/10 min por IP.                 |

Los errores siguen el formato `{ "error": "codigo", "message": "…", ...detalles }`.

## Seguridad

- **CMS:** la sesión Supabase y `admin_users` controlan `/administrador`; RLS limita las
  consultas y escrituras. La `service_role` solo se usa en servidor y en los scripts explícitos.
  `/administrador` no se indexa.
- **Cabeceras:** `nosniff`, `SAMEORIGIN`, HSTS, `Referrer-Policy` y `Permissions-Policy`;
  sin `X-Powered-By`.
- **Entradas:** validación con Zod en el servidor, comprobación de origen, honeypot y
  límite de tamaño; los asuntos de correo se limpian para evitar inyección de cabeceras.
- **Enlaces:** el CMS solo acepta HTTPS y el sitio vuelve a filtrar esquemas inseguros;
  los enlaces externos usan `rel="noopener noreferrer"`. El CV solo redirige a
  `cdn.sanity.io` (sin redirecciones abiertas).
- **Rate limit:** ventana deslizante en memoria por instancia. Para un límite global
  multi-instancia, sustitúyelo por un almacén compartido (p. ej. Upstash Redis) con la
  misma interfaz (`src/lib/rate-limit.ts`). En Vercel, `x-forwarded-for` lo fija la
  plataforma; si alojas el sitio en otro lugar, asegúrate de que tu proxy lo sobrescriba.
- **Secretos:** solo en variables de entorno; `.env*.local` está ignorado por git.
- **Media:** `site-media` conserva el límite de 10 MiB para imágenes, documentos y audio. Los MP4
  usan un bucket separado con límite de 50 MB y MIME permitido `video/mp4`; solo la ruta
  autenticada como administrador emite un token TUS restringido a un objeto. Una función Edge
  vuelve a comprobar el MIME, la firma MP4, el tamaño y la duración (5–60 s) antes de registrar el
  asset. El archivo no atraviesa Vercel. La migración y la función deben aplicarse/desplegarse
  explícitamente para activar esta ruta.

## Calidad

| Script                   | Descripción                                                  |
| ------------------------ | ------------------------------------------------------------ |
| `npm run dev`            | Servidor de desarrollo                                       |
| `npm run build`          | Build de producción                                          |
| `npm run check`          | Lint + tipos + formato + pruebas unitarias                   |
| `npm run lint`           | ESLint (Core Web Vitals, TypeScript y reglas de React Hooks) |
| `npm run typecheck`      | Tipos de rutas de Next.js + `tsc --noEmit`                   |
| `npm run format`         | Prettier                                                     |
| `npm test`               | Pruebas unitarias (Vitest)                                   |
| `npm run test:e2e`       | Pruebas E2E (Playwright) sobre el build de producción        |
| `npm run typegen`        | Extrae el esquema y regenera `src/sanity/types.ts`           |
| `npm run seed`           | Contenido inicial idempotente en Sanity                      |
| `npm run seed:token`     | Igual, con `SANITY_API_WRITE_TOKEN` en vez de la sesión CLI  |
| `npm run globe:generate` | Regenera la máscara de continentes del globo                 |

Las pruebas E2E levantan `next start` automáticamente; ejecuta antes el build:

```bash
npm run build && npm run test:e2e
```

## CI/CD y despliegue

**GitHub Actions** (`.github/workflows/ci.yml`) se ejecuta en cada _pull request_ y en `main`:

1. **Calidad:** ESLint, TypeScript, Prettier, verificación de que los tipos de Sanity
   están actualizados y pruebas unitarias.
2. **Build + E2E:** build de producción y Playwright en Chromium (escritorio y móvil),
   con el reporte como artefacto.

**Vercel:**

1. Importa el repositorio en Vercel (detecta Next.js automáticamente).
2. Define las variables de Supabase de la tabla anterior para _Production_ y _Preview_; no cargues
   `SUPABASE_SERVICE_ROLE_KEY` en el cliente.
3. Configura el dominio personalizado y actualiza `NEXT_PUBLIC_SITE_URL`.
4. Aplica las migraciones a la instancia destino y aprovisiona conscientemente la cuenta admin.
   No se ejecutó ni validó una conexión o despliegue Vercel/Supabase en este trabajo.

Dependabot propone actualizaciones semanales agrupadas (Sanity, Next/React y tooling).

## Próximos pasos

1. Configurar Supabase en un entorno elegido, aplicar las migraciones y validar primero la
   importación de Sanity en modo simulación; conservar el dataset original.
2. Aprovisionar de forma consciente una cuenta administradora y probar borradores, publicaciones,
   RLS y cargas desde un entorno de prueba antes de configurar Vercel.
3. Confirmar los límites de carga de la plataforma, configurar las variables de producción y
   después auditar Lighthouse con contenido real.
