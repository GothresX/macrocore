# MacroCore — Nutrición Metabólica Local (OLED PWA)

Aplicación personal 100% local (sin cuentas, sin login, sin servidores de base de datos) inspirada en la ciencia de **MacroFactor**, diseñada para pantallas OLED (`#000000`) con temas de acento editables e IA multimodal con **Gemini 4 Hydrogen**.

## Características principales

- **100% Local-First + Respaldo Portable:** Todos tus datos viven en tu dispositivo. Exporta/importa un archivo `.json` completo (o historial `.csv`) cuando cambies de celular.
- **Motor Metabólico Adaptativo (estilo MacroFactor):**
  - Onboarding científico con **Mifflin-St Jeor** y **Katch-McArdle** (si agregas tu % de grasa).
  - Curva de **Peso Tendencia (EMA)** que filtra fluctuaciones diarias de líquidos.
  - Algoritmo **TDEE Adaptativo** y **Check-In Semanal** que recalibra tus calorías según tu respuesta metabólica real.
- **Registro Híbrido de Comidas (4 capas para costo mínimo):**
  1. **Mis Comidas / Base Personal** (0 tokens, instantáneo).
  2. **Escáner de Código de Barras** con cámara + Open Food Facts API (0 tokens, gratis).
  3. **Escáner OCR de Tabla Nutricional** con `gemini-4-hydrogen`: lee etiquetas locales y las vincula al código de barras en tu base local para siempre.
  4. **Foto + Voz/Texto ("Snap & Describe")** con `gemini-4-hydrogen`: desglosa tu plato en ingredientes editables gramo por gramo.
- **Control de IA y Presupuesto:**
  - Funciona gratis en el **Free Tier de Google AI Studio** (`gemini-4-hydrogen` + respaldo automático a `gemini-3.5-flash-lite`).
  - Monitor exacto de llamadas, tokens y costo equivalente en USD, con **freno diario de llamadas** y **tope mensual en USD**.
- **Temas OLED Editables:** Base negro puro `#000000` + 6 paletas científicas + selector libre de color personalizado.

## Uso local

```bash
npm install
npm run dev
```

## Subir a GitHub e instalar en el celular (PWA)

1. Crea un repositorio en GitHub (puede ser **público** para GitHub Pages gratis, o **privado** desplegado gratis en Cloudflare Pages / Vercel — tu API Key **nunca** se guarda en el código, solo en tu dispositivo).
2. Sube el contenido de esta carpeta a la rama `main`.
3. En GitHub Pages: **Settings → Pages → Source: GitHub Actions** (el workflow `.github/workflows/deploy.yml` la compila automáticamente).
4. Abre el enlace HTTPS en tu celular y selecciona **Agregar a pantalla de inicio** (iOS/Android) para usarla en pantalla completa como app nativa.
5. Entra a **Ajustes**, pega tu API Key gratuita de [Google AI Studio](https://aistudio.google.com/apikey) y pulsa **Probar**.
