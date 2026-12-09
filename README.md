# Convertis

Convertisseur de fichiers pour Windows, **100 % local** : aucun appel réseau, aucune télémétrie, aucun Python.

## Formats

| Catégorie | Entrées | Sorties |
|---|---|---|
| Image (sharp, ffmpeg) | PNG, JPG, WebP, BMP, TIFF, GIF, ICO | PNG, JPG, WebP, TIFF, ICO, BMP, GIF (animé) |
| PDF (pdfium, pdf-lib) | PDF | PNG, JPG (une image par page) |
| Image → PDF (pdf-lib) | PNG, JPG, WebP, BMP, TIFF, GIF, ICO | PDF (A4, image centrée) |
| Audio/Vidéo (ffmpeg) | MP3, WAV, OGG, FLAC, M4A, AAC, Opus, WMA, MP4, WebM, MKV, MOV, AVI, GIF | MP3, WAV, OGG, FLAC, M4A, Opus, MP4, WebM, MKV, GIF |
| Documents (pandoc) | Markdown, HTML, DOCX, ODT, TXT, EPUB, RTF | Markdown, HTML, DOCX, ODT, TXT, EPUB, RTF |
| Office → PDF (LibreOffice) | DOC, DOCX, ODT, RTF, XLS, XLSX, ODS, PPT, PPTX, ODP | PDF |

Options simples : qualité (haute / moyenne / légère), largeur et images par seconde du GIF, résolution du rendu PDF.

## Sécurité

- Les originaux ne sont jamais modifiés.
- Aucun fichier n'est écrasé : si `rapport.pdf` existe, la sortie devient `rapport_1.pdf`, puis `_2`…
- Sorties par défaut dans `Documents\Convertis` (modifiable dans l'étape 3).
- Pas de réseau : CSP stricte, requêtes réseau bloquées dans le processus principal, aucune permission accordée à l'interface.
- Les outils externes (ffmpeg, pandoc, LibreOffice) sont lancés sans fenêtre console.

## Développement

Prérequis : Node.js 22+. Pour les tests, `ffmpeg`, `pandoc` et `soffice` doivent être dans le PATH.

```bash
npm install
npm run dev          # lance l'application en développement
npm test             # tests de conversion sur les fichiers d'exemple (tests/fixtures)
```

## Binaires embarqués

Les binaires sont placés dans `resources/bin` (ignorés par git) :

```bash
npm run fetch-bin    # télécharge ffmpeg.exe et pandoc.exe (versions épinglées dans scripts/fetch-binaries.mjs)
```

LibreOffice portable est optionnel (volumineux). Pour activer Office → PDF, placez-le ainsi :

```
resources/bin/LibreOffice/App/libreoffice/program/soffice.exe
```

Sans LibreOffice, l'application démarre et signale les conversions Office indisponibles.

## Fabriquer l'installeur et la version portable

Sous Windows, dans le dossier du projet :

```bash
npm install
npm run fetch-bin
npm run dist
```

Résultats dans `dist/` :
- `Convertis-Setup-1.0.0.exe` : installeur NSIS
- `Convertis-1.0.0-portable.exe` : version portable (aucune installation)

`npm run dist:dir` produit seulement le dossier `dist/win-unpacked` pour tester sans installeur.

## Structure

```
src/shared/   routage des formats (table pure, partagée) et contrat IPC
src/engine/   moteurs : image, media, pdf, documents (pandoc / LibreOffice), sorties sûres
src/main/     processus principal : fenêtre sécurisée, IPC, file de tâches, binaires
src/preload/  pont contextBridge minimal
src/renderer/ interface en trois étapes
tests/        tests de conversion (vitest)
scripts/      récupération des binaires Windows
```
