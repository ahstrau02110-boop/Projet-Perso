# Convertis en ligne

Version web de Convertis : la conversion se fait dans le navigateur. Les fichiers ne sont jamais envoyés sur internet.

## Formats

- **Images :** PNG, JPG, WebP, BMP, GIF, ICO, TIFF (en entrée). Sorties : PNG, JPG, WebP, BMP, ICO, GIF, PDF.
- **PDF :** PDF vers PNG ou JPG (une image par page).
- **Audio / vidéo :** MP3, WAV, OGG, FLAC, M4A, Opus, MP4, WebM, MKV, GIF (ffmpeg.wasm).
- **Documents :** TXT, Markdown, HTML, DOCX en entrée. Sorties : Markdown, HTML, TXT.

Office vers PDF n'est pas disponible en ligne : LibreOffice ne tourne pas dans un navigateur. Utilisez la version bureau.

## Développement

```bash
npm install          # copie aussi le moteur ffmpeg.wasm dans public/ffmpeg
npm run dev
npm run build        # produit dist/, à publier tel quel
```

## Tests de bout en bout

Chromium pilote le site compilé avec de vrais fichiers (`tests/fixtures` à la racine du dépôt, générés par les tests de la version bureau) :

```bash
npm run build
PLAYWRIGHT_PATH=/chemin/vers/playwright/index.mjs node tests/e2e.mjs
```
