# Pinteresting
A Windows photo collage studio. Paint a mask over a target photo, select an image library, and build an overlapping collage of source pictures matching the target's colors and local structure.

## Download
Open the repository's **Actions** tab, choose a successful **Windows EXE** run, and download **Pinteresting-Windows-Extracted-x64** (recommended). Use Extract All to a normal folder under your own user account, then open Pinteresting.exe from inside the extracted folder. Keep all adjacent files in place. No administrator access is required. The optional **Pinteresting-Windows-x64** artifact contains the single-file self-extracting portable launcher. These packages are not signed by Pinteresting. If Windows blocks execution, review Windows Security Protection History and file properties; do not disable security protection. On organization-managed PCs, contact your administrator.

## Use
1. Open a target photo.
2. Add source images from files/folders, or connect a Pinterest account.
3. Set the brush tile settings before painting. Each stroke captures its own tile size, variation, crop probability/zoom, rotation, stack layers, overlap, edge detail, matching, variety, repeat avoidance and tint. Changing the sliders does not modify existing regions. Paint with new settings to change an area; the most recent stroke controls the style where strokes overlap. Alt-click a painted area to pick up that individual stroke’s tile settings; adjust them and use Update picked stroke to edit that stroke in place. Density is applied during painting, not changed by this style-edit button.
4. Brush density ranges from 1–100%; repainting adds density, Eraser removes it, and Undo restores density and style together. Fill replaces the entire mask using current brush settings. Size variation reaches 300% (one quarter to four times the base size before edge adaptation). Stacked random uses locally correlated orientations; fully random varies independently.
5. Generate collage, compare with original, then export PNG. By default intact photo tiles can overlap the brush boundary instead of being clipped. Enable Clip tiles to brush edge if precise masking is required. Repaint a zone to increase its density; the eraser clears density. Random crop chance selects whether a tile uses a zoomed-in source portion; max crop zoom controls the largest permitted magnification (400% means up to 5×). The matcher compares many randomly positioned crop candidates against the target color and structure. Avoid repeats penalizes both overused sources and nearby repeats, without guaranteeing uniqueness when the library is small.

## Pinterest board browser
Click **Browse public boards** to open the built-in browser. Paste a public profile or board link, or try a board search. For accounts that require sign-in, use **Sign in** within Pinterest’s own page. Chromium retains its site session locally (subject to Pinterest's expiry and sign-in policies). **Forget saved login** clears local browser site data and cached content. No raw password is stored by Pinteresting. External identity-provider logins may be unavailable.

Click **Import visible pins**, or enable **Auto-import while scrolling** to periodically import newly visible pins into the current collage library. Auto-import defaults off on each browser opening; images are only held in the current editor library, not written to a downloads folder. There is no automatic page scrolling or hidden endpoint access and no bypass of sign-in restrictions. Only directly accessible image URLs are downloaded, and website changes may affect compatibility. Use content you have permission to reuse and follow Pinterest's terms.

## Pinterest account
Normal users click **Sign in with Pinterest** and authorize read-only access in their browser. The app requests `boards:read` and `pins:read`, and downloads images from selected boards. There is also an advanced manual developer-token option for testing. All credentials stay in memory during the desktop session; the app automatically renews access tokens when necessary, and clears them on disconnection. It does not collect Pinterest passwords. Login requires the publisher to configure and deploy the authentication service; until then the sign-in button is disabled and local imports remain fully functional.

### Publisher setup
Read [PUBLISHING.md](PUBLISHING.md) to deploy the authentication service, configure Pinterest's callback URL and public GitHub build variable, and request approval for distribution. Only the publisher needs a Pinterest developer app.

## Rendering
The deterministic procedural layout uses a seeded PRNG, weighted RGB and 3×3 local structure descriptors, adaptive tiles near high-contrast edges, rotation-aware sampling, a bounded color index for crop candidates, and global and spatial source reuse penalties. GPU mode uses WebGL2 texture arrays and instanced quads for compositing the overlapping images; matching is currently CPU-based. If GPU rendering fails, a Canvas2D fallback is used. The status bar shows the actual backend. Target photos are capped at 4000 pixels on the longest edge and source library at 1800 images; source texture thumbnails are 128×128. Extremely dense configurations cap at 35,000 tiles. No online image generation or photo upload is used.

## Develop
Install Node.js 22 and run:
```sh
npm install
npm test
npm start
npm run build:win
```
The Windows workflow builds a portable x64 executable automatically on pushes to main/studio.

## Privacy and ownership
- [Privacy Policy](PRIVACY.md)
- [Proprietary license and end-user permission](LICENSE.md)

Pinteresting's original proprietary material is not open source. Official compiled releases are free to run under the end-user permission. Third-party dependencies retain their own license terms.
