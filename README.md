# Pinteresting
A Windows photo collage studio. Paint a mask over a target photo, select an image library, and build an overlapping collage of source pictures matching the target's colors and local structure.

## Download
Open the repository's **Actions** tab, choose a successful **Windows EXE** run, and download **Pinteresting-Windows-Extracted-x64** (recommended). Use Extract All to a normal folder under your own user account, then open Pinteresting.exe from inside the extracted folder. Keep all adjacent files in place. No administrator access is required. The optional **Pinteresting-Windows-x64** artifact contains the single-file self-extracting portable launcher. These packages are not signed by Pinteresting. If Windows blocks execution, review Windows Security Protection History and file properties; do not disable security protection. On organization-managed PCs, contact your administrator.

## Use
1. Open a target photo.
2. Add source images from files/folders, or connect a Pinterest account.
3. With Brush, paint over the area to collage; Fill selects all, Eraser removes selection, Undo restores it.
4. Adjust tile size, size variation, rotation, overlapping layers, edge detail, shape matching, variety, repeat penalty, and color correction. Stacked random uses locally correlated orientations; fully random varies them independently.
5. Generate collage, compare with original, then export PNG. The original photo is preserved outside the mask, and source images remain recognizable inside it.

## Pinterest account
This release uses the official Pinterest v5 REST API. Create/enable an application at https://developers.pinterest.com/ and obtain a user access token for the account with `boards:read` and `pins:read`. Paste that token into the app, click Connect, select boards, and import. API access may require Pinterest approval. The token stays in memory in the desktop main process (not persisted). No Pinterest password is requested. This release does not bundle an OAuth application or one-click login; local file/folder imports work without Pinterest API access. Use images you have permission to use.

## Rendering
The deterministic procedural layout uses a seeded PRNG, weighted RGB and 3×3 local structure descriptors, adaptive tiles near high-contrast edges, rotation-aware sampling, and source reuse penalties. GPU mode uses WebGL2 texture arrays and instanced quads for compositing the overlapping images; matching is currently CPU-based. If GPU rendering fails, a Canvas2D fallback is used. The status bar shows the actual backend. Target photos are capped at 4000 pixels on the longest edge and source library at 1800 images; thumbnails are 96×96. Extremely dense configurations cap at 35,000 tiles. No online image generation or photo upload is used.

## Develop
Install Node.js 22 and run:
```sh
npm install
npm test
npm start
npm run build:win
```
The Windows workflow builds a portable x64 executable automatically on pushes to main/studio.
