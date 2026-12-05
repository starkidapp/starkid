# WhatsApp OTP login — setup

Parents can sign up / log in with a 6-digit code sent to WhatsApp (Meta WhatsApp Cloud API),
and email parents can link their number in **Profile → WhatsApp login** to log in either way.

| Piece | Where |
|---|---|
| Send + check codes, sign in, link, delete | `functions/src/index.ts` (`requestWhatsAppOtp`, `verifyWhatsAppOtp`) |
| Authorisation (who can read/write what) | `firestore.rules` |
| App screens | `app/screens/WhatsAppAuthScreen.tsx`, Login / Register buttons, Profile card |
| App helpers | `lib/whatsappAuth.ts` |

## 1. Firebase
1. Switch project **starkid-ce96b** to the **Blaze** (pay-as-you-go) plan — Cloud Functions need it.
   Usage at this size normally stays inside the free tier.
2. Google Cloud Console → **IAM** → find the service account
   `299901686200-compute@developer.gserviceaccount.com` → add role
   **Service Account Token Creator**. (Needed to create sign-in tokens; without it login fails with
   an "internal" error.) Also enable the **IAM Service Account Credentials API**.
3. Firestore → **TTL policies** → add `otpCodes.expireAt` and `otpRateLimits.expireAt`
   so old codes and counters delete themselves.

## 2. Meta / WhatsApp
1. Business Settings → **System users** → create one (Admin) → add your WhatsApp app and
   WhatsApp account → **Generate token** with `whatsapp_business_messaging` (never expires).
2. WhatsApp Manager → **API Setup** → copy the **Phone number ID**.
3. Your template must be category **Authentication** with the **Copy code** button
   (if you chose no button, set `WHATSAPP_TEMPLATE_HAS_BUTTON=false`). Add the languages you
   want (English `en_US`, Arabic `ar`, Malayalam `ml`) and list them in `WHATSAPP_TEMPLATE_LANGUAGES`.

## 3. Configure and deploy
```bash
cp functions/.env.example functions/.env      # fill in WHATSAPP_PHONE_NUMBER_ID etc.
firebase functions:secrets:set WHATSAPP_TOKEN # paste the system-user token
firebase functions:secrets:set OTP_PEPPER     # paste the output of: openssl rand -hex 32
firebase deploy --only functions,firestore:rules
```
`firestore.rules` **replaces** the rules currently in the Firebase console. Compare them first;
if the console has rules for something not listed in `firestore.rules`, add it there.

The app needs no new native modules, so the app changes can ship as a normal build or an
`expo-updates` update.

## 4. Try it locally first (no WhatsApp messages sent)
```bash
cd functions && npm install && npm run build
printf 'OTP_PEPPER=dev\nWHATSAPP_TOKEN=dev\n' > .secret.local
cp .env.example .env.local   # any values
cd .. && firebase emulators:start --only auth,firestore,functions
```
In the emulator the code is printed in the terminal (`[emulator] WhatsApp code for …`) instead
of being sent. Point the app at the emulators with `connectAuthEmulator`,
`connectFirestoreEmulator` and `connectFunctionsEmulator` in `lib/firebase/config.ts`.

## How it protects itself
- Codes: 6 digits, stored only as an HMAC, expire in 10 minutes, single use, 5 wrong tries then dead.
- Sending: one code per number per minute, 5 per number per hour, 20 per IP per hour.
- A number can belong to only one account; linking a number that already has an account is refused.
- The app can't write `phoneNumber`/`phoneVerified`, can't set `emailVerified: true` without a verified
  email token, and can only touch its own `parents/{uid}` document.
- **Recommended next:** turn on Firebase **App Check** (App Attest / Play Integrity) and set
  `ENFORCE_APP_CHECK = true` in `functions/src/index.ts`. It stops scripts from calling
  `requestWhatsAppOtp` directly to run up your WhatsApp bill.
