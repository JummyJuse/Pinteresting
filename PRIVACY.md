# Pinteresting Privacy Policy

**Effective:** December 29, 2026  
**Publisher:** Pinteresting, maintained by the GitHub account [JummyJuse](https://github.com/JummyJuse).

Pinteresting is an independent desktop collage editor. It is not affiliated with or endorsed by Pinterest. The app is designed to process artwork on your own computer, not on a remote image-processing service. This policy describes the current desktop software and its optional Pinterest authentication service. The hosted authentication service is not live as of this policy's effective date.

## 1. Information used by the app

- **Local photographs and artwork:** When you choose files or folders, the app reads the selected images on your device. It uses them to generate collages with your CPU and GPU. Your target photo, source images, sketch mask, collage settings and exported artwork are not uploaded to the Pinteresting authentication service.
- **Pinterest board browser (optional):** The app opens Pinterest webpages in an isolated Chromium browser. If you choose to sign in, you enter your credentials on Pinterest's own page; the app does not collect or store the raw password or copy cookies from your normal browser. Chromium's separate browser profile retains Pinterest cookies and site storage locally so sign-in can survive restarts, subject to Pinterest's session rules. When you select Import visible pins or enable optional Auto-import while scrolling, the app reads currently visible pin image URLs and downloads directly accessible images to your computer without using the authentication service. Auto-import is off on each browser opening. You can clear the saved browser session and cache using Forget saved login.
- **Pinterest connection (optional):** If you choose to connect Pinterest, you authorize access to boards and pins using Pinterest's read-only authorization permissions (`boards:read` and `pins:read`). The desktop app uses the access token to obtain board names and identifiers, pin metadata and associated image URLs, and downloads images from Pinterest to your computer for your requested collage. The app does not request permissions to publish, modify or delete your boards or pins.
- **Authentication information:** For browser sign-in, the authentication service receives an authorization code from Pinterest, exchanges it for an access token and, where available, a refresh token, and transfers the resulting tokens to your desktop app through an authenticated session. It also receives a refresh token when the app needs to renew its access. If you enter a developer token manually, the desktop app sends it directly to the Pinterest API rather than to the authentication service.
- **Network and support information:** The authentication host necessarily handles connection information such as IP addresses and request timing. Its infrastructure may maintain operational or security logs. If you contact the publisher for assistance, the information you voluntarily provide may be used to address your request. Please do not send passwords, access tokens, private images or other sensitive information through a public issue.

Pinteresting does not ask users to supply their Pinterest passwords. Authorization takes place on Pinterest's own website. Pinterest may use its own browser cookies or other technologies under its own [privacy policy](https://policy.pinterest.com/en/privacy-policy).

## 2. Purposes and legal bases

Information is used to provide features you choose to use: opening images, generating and exporting collages, connecting to Pinterest, listing boards, obtaining selected pin images, maintaining authentication, preventing abuse and responding to support or privacy requests.

Where data protection laws require a legal basis, processing needed to provide requested functionality is based on providing the service, and security and abuse prevention rely on legitimate interests where permitted. Pinterest authorization is optional and can be withdrawn. Where consent is required by law, access will depend on that consent. The current app does not perform targeted advertising, behavioral profiling, or automated decisions that have legal or similarly significant effects.

## 3. Storage and retention

- The API connection keeps access and refresh tokens in process memory, not in an app-managed persistent token database. Disconnecting or closing the app clears that API session. Separately, the built-in browser retains Pinterest site cookies and storage locally until expiry or you select Forget saved login. You can also sign out through Pinterest.
- Imported images and the collage workspace are held locally in the application's memory during use. Disconnecting clears the connection but does not automatically remove artwork already imported into the workspace. Clear the image library, open a different target photo or close the app as appropriate. Your original files and exported PNGs remain on your device until you delete them.
- The authentication service stores pending sign-in sessions temporarily in memory. They expire after ten minutes, or are removed on successful token retrieval or cancellation. The service does not maintain a persistent database of users, boards, images or tokens. Its hosting provider may retain infrastructure logs under its own settings and retention policies; the exact provider and retention period will be disclosed before public online login is enabled.
- Support communications are kept only as needed to respond, maintain necessary records or comply with applicable obligations.

## 4. Sharing and international processing

Pinteresting does not sell personal information, share artwork for targeted advertising, or use your photos or Pinterest boards to train AI models. The current software has no built-in analytics or advertising SDK.

When Pinterest connection is used, required authentication and image requests are exchanged with Pinterest. The optional authentication hosting provider processes network and authorization traffic to operate the service. When downloading or contacting support through GitHub, GitHub operates under its own [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

Service providers may process connection data in other countries. The publisher will identify the actual authentication host, processing location and relevant transfer safeguards before enabling public login. Information may also be disclosed where required by applicable law.

## 5. Your choices and rights

You can use local image import and collage tools without connecting Pinterest. You can disconnect within the desktop app and revoke app authorization through your Pinterest account's connected-app settings. To remove local exported files, delete them yourself. Revoking authorization may not remove artwork already saved to your computer.

Depending on applicable law, you may have rights to access, correct, erase, restrict, object to or obtain a copy of personal data held by the publisher, withdraw consent where relied upon, and complain to a relevant data-protection authority. The publisher will respond to applicable requests and may need reasonable identity verification.

## 6. Security

The app requests limited read-only permissions. The developer's Pinterest secret is held on the authentication service, not in the distributed EXE. The service uses HTTPS in production, randomly generated expiring authorization sessions and one-time authenticated token retrieval. The app does not store raw passwords or API tokens in its own files; the built-in browser retains site session data as described above. No system can guarantee perfect security; keep your operating system and application updated.

## 7. Children and image rights

Pinteresting is not specifically directed at children. Users must meet the applicable minimum age for Pinterest when using its optional connection. Users are responsible for ensuring they are entitled to use and share the photos and artwork they select. Pinteresting does not claim ownership of your original photos or exported artwork; rights in third-party content remain with their respective owners. Do not assume that a publicly visible pin is licensed for reuse.

## 8. Contact and updates

For general privacy questions, contact the publisher via the [Pinteresting repository](https://github.com/JummyJuse/Pinteresting/issues). Use a non-sensitive message to request a private contact channel; do not post personal data or tokens publicly. A dedicated private privacy contact will be provided before public online login is enabled.

Changes to this policy will be posted here with an updated effective date. Material changes will be communicated as required by applicable law.
