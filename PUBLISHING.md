# Publishing Pinteresting with normal Pinterest login

The Windows app uses a public authentication service to exchange OAuth authorization codes and renew access tokens. The Pinterest application secret must never be embedded in the EXE, GitHub source, GitHub Actions public variables, or sent in chat.

## 1. Register the Pinterest developer app
Visit https://developers.pinterest.com/apps/ with your developer business account. Register the application under a permitted name, e.g. PinCollage Studio, and request Trial access. For distribution to independent users, complete Pinterest's Standard access review before public launch. Consult the current [access tiers](https://developers.pinterest.com/docs/key-concepts/access-tiers/) and [OAuth instructions](https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/).

## 2. Host the authentication service
The `auth-server` directory is a dependency-free Node.js web service. Any HTTPS host that runs persistent Node.js processes is suitable. A free-tier web service may be enough for testing, but sleeping instances can take time to wake and server restarts expire pending logins.

Example setup on Render (create a Node web service connected to this repo):
- Root directory: `auth-server`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables:
  - `PINTEREST_CLIENT_ID`: your Pinterest app ID.
  - `PINTEREST_CLIENT_SECRET`: your Pinterest app secret (enter only into the hosting dashboard's secret/environment variable settings).
  - `PUBLIC_URL`: the service's complete HTTPS origin without a path. On Render, the service will use `RENDER_EXTERNAL_URL` automatically if `PUBLIC_URL` is absent.

Open the public service URL followed by `/health`; a working configured service returns `{"ok":true}`. No database is required for this first version. Pending sign-ins expire after ten minutes and are stored only in process memory, so use a single instance unless you replace this with a shared short-lived session store. Avoid logging callback query strings or token request bodies at upstream proxies.

## 3. Configure the OAuth redirect
In Pinterest's My apps configuration, add your exact deployed URL followed by `/oauth/callback`. For example, if the service origin is https://your-service.example, the registered redirect URI is https://your-service.example/oauth/callback. No trailing slash after callback.

## 4. Configure the Windows build
In the GitHub repository, open Settings → Secrets and variables → Actions → Variables. Create a repository **variable** named `PINTEREST_AUTH_URL`, containing the service origin (not the callback). This public URL is not confidential. Never add your secret here.

Run the Windows EXE workflow manually in Actions. The workflow embeds the public URL into the desktop app. The new EXE enables the normal login button. If the variable is blank, the app remains usable for local imports and manual developer tokens, with normal login disabled.

## 5. Test and distribute
- Test the approved developer account first.
- Test an independent account after receiving the appropriate Pinterest permission tier.
- Verify that authorization requests only the two read scopes, that the user's boards load, and that logout removes the session.
- Verify the privacy disclosures and application review requirements with Pinterest, especially the intended collage use and exported images. Do not retain source pins on a server or distribute images you do not have permission to use.
- Distribute the verified Windows artifact. Signed public Windows releases and a stable distribution URL are separate publishing tasks.

## Local development
Set the three server environment variables privately, run `cd auth-server && npm start`, and register the server's exact callback. For loopback-only testing use an allowed localhost origin. Set `PINTEREST_AUTH_URL` in your local desktop process environment and start the desktop app using `npm start`. This runtime override is available only in unpackaged development builds.

Run all automated tests from the project root using `npm test`. The auth tests simulate Pinterest's token endpoint; they do not prove live Pinterest approval or authorization.

## Privacy and ownership checklist before public launch
- Public policy: https://github.com/JummyJuse/Pinteresting/blob/main/PRIVACY.md
- Confirm the publisher identity and add a dedicated private privacy contact, actual hosting provider and region, logging/retention periods and applicable transfer safeguards. These are not yet finalized. Review the policy with a qualified privacy professional if distributing internationally.
- If the source repository becomes private, publish the privacy policy on a separate publicly accessible site and update the app's policy link before distributing new builds.
- The original code is proprietary under [LICENSE.md](LICENSE.md). Existing source remains visible/forkable while this GitHub repo is public. Use a private development repository and a separate public distribution page if you wish to keep future development private.
