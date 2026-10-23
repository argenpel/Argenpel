# ARGEN PEL

Frontend del sitio institucional y catálogo de productos de ARGEN PEL. El
proyecto no incluye comercio electrónico.

## Stack

Next.js, React, TypeScript y Tailwind CSS. Tests con Vitest.

## Requisitos

- Node.js 24 (ver `.nvmrc`; CI usa la misma versión)

## Desarrollo local

```bash
npm install
npm run dev
```

El sitio queda disponible por defecto en `http://localhost:3000`.

## Verificación

```bash
npm run check
```

Corre lint, typecheck, formato, tests y build. GitHub Actions ejecuta los mismos
pasos en cada push a `main` y en cada pull request.

## Contenido

- Productos y categorías: `src/data/products.ts` y `src/data/categories.ts`
  (ver `docs/catalog.md`).
- Links de catálogo, Instagram y ubicación: `src/data/company.ts`.
- Navegación de header y footer: `src/data/navigation.ts`.
- Nombre público de la marca: `companyName` en `src/data/company.ts`.
  Los logos de header y footer conservan los SVG originales de Figma.
- Firma del footer: `src/components/layout/site-footer.tsx`. El enlace
  `https://vntagencia.com/r/argenpel` permite administrar su destino desde VNT;
  `data-vnt-signature` identifica la firma para su verificación. El SVG y la
  tipografía se sirven desde este proyecto.
- Imágenes del hero rotativo de la home: `src/data/home.ts` (cambian cada 6 s
  con fundido; conservan el recorte de Figma y el tono se aplica en el hero).
- Fotos en `public/images/`. Subir fotos opacas como JPEG de hasta ~1600 px de
  ancho; PNG solo si necesitan transparencia.
- Video de Empresa: `public/videos/empresa-argenpel.mp4`, con portada en
  `public/images/company/empresa-argenpel-poster.jpg`. La copia web conserva
  los 14 s completos en 3:4, a 720 × 960 px y 30 fps, con H.264/yuv420p,
  CRF 26, preset slow y faststart. El original queda fuera del repositorio.
  Se reproduce sin sonido y en bucle al entrar en pantalla; se pausa al salir
  o al ocultar la pestaña.
  Un clic, Enter o Espacio permite pausar y reanudar sin controles visibles.
  Con movimiento reducido, espera una interacción para comenzar.

## Formulario de contacto

La conexión del formulario con Resend, sus variables privadas y los pasos de
activación se documentan en `docs/contact-form.md`.

## Despliegue

El sitio se despliega en Vercel desde `main`.

| Variable               | Uso                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Dominio público final. Define las URLs absolutas (Open Graph, sitemap) y habilita la indexación en buscadores. |

Mientras `NEXT_PUBLIC_SITE_URL` no esté definida, el sitio usa la URL de
producción de Vercel y responde `noindex` con `robots.txt` bloqueando todo. Al
entregar, definirla en Vercel (Production) y volver a desplegar.
