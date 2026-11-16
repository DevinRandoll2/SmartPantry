# SmartPantry — App Guide

One guide for Google Vision OCR, the database, scans/photos, household sharing, and phone reminders.

If your existing setup already works, keep its Netlify and Firebase settings. For local testing, copy your existing `.env.local` into this `SmartPantry` folder. Publish the included `firestore.rules` if you have not updated the rules for household activity yet.

## 1. Google Vision OCR

Google Vision reads text on food packaging. SmartPantry uses that text to suggest the product name, printed date, category, and storage location.

### Set up Google Vision

1. Open your project in [Google Cloud Console](https://console.cloud.google.com/), link an active billing account, and enable **Cloud Vision API**.
2. Create a service account for OCR and download its JSON key.
3. In your existing Netlify project's environment variables, set `GOOGLE_CLOUD_CREDENTIALS_JSON` to the complete JSON key contents. Make it available to Functions and local development if you test locally.
4. Keep that key out of the app folder, source code, and all `VITE_` variables. Firebase's public web configuration belongs in the separate variables in section 2.

### Open the app locally

Extract the ZIP and open the inner **SmartPantry** folder containing `package.json`. With Node.js 22 or newer and npm installed, run these commands in the VS Code terminal:

```powershell
npm install
npx netlify-cli login
npx netlify-cli link
npm run cloud:dev
```

Choose your existing SmartPantry Netlify project when linking. Open the address printed in the terminal, usually `http://localhost:8888`.

`npm run dev` opens only the frontend; it does not serve the Google Vision function. Use `npm run cloud:dev` for cloud scanning. Stop another running dev server with **Ctrl+C** first.

### Update the hosted app

After configuring Google Vision and Firebase, run this from the linked project folder:

```powershell
npm run cloud:deploy
```

This builds and publishes the app and its OCR function to your linked Netlify site. Uploading only `dist` does not include the function.

**Google Vision requires sign-in.** The OCR function now verifies a Firebase ID token, so it also needs `FIREBASE_ADMIN_CREDENTIALS_JSON` (see section 5) in Netlify Functions. Guests and signed-out users automatically use the local Tesseract backup. Also set a Google Cloud API quota and a budget alert as a final spending backstop.

In **Scan Food**, leave **Use Google Vision first** checked. Scan results identify the engine used for each photo. If Google Vision is unavailable, the app can try its local Tesseract backup. Check the Netlify function logs, credentials, API enablement, and billing if cloud scans fail. Google Vision usage can incur charges; the browser photo allowance is not a project-wide spending cap.

## 2. Database and accounts

Firebase Authentication handles sign-in. Cloud Firestore stores grocery details and household activity.

### Set up Firebase

1. Open your existing project in [Firebase Console](https://console.firebase.google.com/).
2. Under **Authentication**, enable **Email/Password** sign-in and add your app's domain to **Authorized domains**. Add `localhost` if needed for local sign-in testing.
3. Create a **Cloud Firestore** database if you do not already have one.
4. In Firestore's **Rules** tab, paste the complete contents of the included `firestore.rules` file and publish. These rules cover groceries and household activity; older rules can block household updates.
5. Under **Project settings → Your apps**, register or select a web app. Copy its public web configuration into these Netlify build environment variables:

```dotenv
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
```

For local use, put the same four values in `.env.local` beside `package.json`. Restart the local server after changes. Redeploy the hosted app after changing these build variables.

### Use your saved inventory

- Open the **Profile** tab → **Sign in / Create account**. Create an account or sign in before adding groceries you want to sync.
- Wait for **Cloud connected**. If you already saved guest items, select **Import local groceries** to copy missing items into this account.
- While signed in, saved details sync between devices using that account. Guest mode saves only in that browser. Signing out returns to that browser's guest inventory.
- If saves or activity fail with a permissions error, confirm that the latest `firestore.rules` were published to the same Firebase project used by the app.

| Stored information | Firestore location |
| --- | --- |
| Product, date, quantity, category, location, and used status | `users/{uid}/items/{itemId}` |
| Who added, edited, used, or removed an item | `users/{uid}/activity/{eventId}` |

## 3. Scans and photos

1. Tap **Scan Food**.
2. Take or choose a clear **front/product label** photo.
3. Add a second photo showing the **printed date** if needed. Both photos must belong to the same product. Use **Retake** or **Replace** if the text is blurry or has glare.
4. Tap **Scan 1 photo with Google Vision** or **Scan 2 photos with Google Vision**. In this main scanner, selecting photos does not start scanning until you tap the button.
5. Check the product name, full date including year, date label, category, storage location, and quantity against the package. Correct anything wrong and check the date confirmation box when shown.
6. Tap **Confirm & Save to Inventory**. The item appears in **My Pantry**.

Use **Advanced: manual barcode, date crop and correction tools** for manual entry, barcode lookup, or a closer date crop. Use **Edit** on an inventory item to change saved details. The app's **How it works** button reopens its short tutorial.

**Where photos go:** Google Vision receives selected images for OCR. The app does not upload package photos to Firestore or provide shared cloud photo storage. Guest item previews are saved in that browser. New photos added while signed in are kept in the current app session and may disappear after a reload; other devices show product illustrations when no local preview exists.

**Practice photos:** `demo_photos` contains `bread_clear_date_original.png` and `knoppers_original_date_side.jpg`. A date-only photo may need a separate front-label photo or a manually entered product name.

## 4. Multiple users in one household

This version shares one dedicated SmartPantry account across trusted household members. Each device has its own display name. Separate accounts have separate inventories; household invitations are not included in this version.

1. Create one dedicated SmartPantry account for the household.
2. Have everyone open the same app and sign in with that account's email and password on their own phone or browser.
3. Under **Household pantry → Your name on this device**, enter a different name on each device, such as Devin, Mom, and Dad.
4. Wait for **Live syncing**. Added groceries and quantity changes then appear on the other connected devices automatically.
5. Tap **Use 1** when one package/unit is used. Use **Mark all used** when all remaining units are finished. **Edit** changes details; **Delete** removes an item after confirmation.
6. Check **Recent household activity** for the latest 25 changes and the device names attached to them.

**Example:** Save milk with quantity 3. Mom taps **Use 1**: everyone sees quantity 2. Dad taps **Use 1**: everyone sees quantity 1. When Devin uses the last unit, the item leaves the active pantry and the activity feed records that it was finished.

Everyone must record what they use; the app cannot detect someone eating food automatically. **Use 1** means one saved unit/package, not part of a container. Stay connected to the internet for shared quantity updates. Device names are editable labels, and everyone using the shared account has the same access to its pantry.


## 5. Expiration notifications on your phone

The notification example is **“Your Bread expires in 4 days. Use it soon!”** For a Best By label, the message says **“reaches its best-by date”** instead of calling it an expiration date.

Reminders are due **4 days before, 1 day before, and on the saved date**, around **9 AM in each phone's time zone**. Multiple due groceries are grouped into one daily notification per enabled device. The server checks the current shared pantry, excluding items already marked used or deleted. Each household member enables notifications on their own phone.

### One-time setup for the existing Netlify website

1. Extract this updated project, copy your existing `.env.local` into its inner `SmartPantry` folder, and run `npm install` there. Link it to your existing Netlify site using the commands in section 1 if this is a new folder.
2. Generate one notification key pair on your computer:

   ```powershell
   npm run notifications:keys
   ```

   Keep this pair for future deployments. The command prints a **Public Key** and a **Private Key**; each goes into its matching variable below.
3. In your existing Firebase project **smartpantry-fcaf9**, open **Project settings → Service accounts → Generate new private key**. This is a Firebase server credential for reading the pantry and verifying sign-in. Keep the downloaded JSON private.
4. In your existing Netlify site's **Environment variables**, add the following four variables for **Functions / Production**. Also make them available to **Dev** if you want to test through `npm run cloud:dev`:

   | Variable | Value |
   | --- | --- |
   | `FIREBASE_ADMIN_CREDENTIALS_JSON` | The complete contents of the new Firebase service-account JSON, for the same project as your app |
   | `VAPID_PUBLIC_KEY` | Public Key from step 2 |
   | `VAPID_PRIVATE_KEY` | Private Key from step 2 |
   | `VAPID_SUBJECT` | `mailto:your-real-email@example.com`, using your own email |

   Keep the service-account JSON and private key out of source files, the ZIP, and `VITE_` variables. Your existing Google Vision credential stays in its separate variable. The existing Firestore rules already deny browser access to the private notification records; the authenticated server function manages them.
5. Publish the updated website:

   ```powershell
   npm run cloud:deploy
   ```

6. In Netlify's **Functions** page, confirm that **expiration-reminders** has a **Scheduled** badge and **push-reminders** is listed. The scheduled function checks hourly; delivery is normally during the first check after 9 AM in the device's time zone. Automatic scheduling runs only on the published site, not your local dev server or an unpublished preview. Function usage and database reads count toward your existing service quotas.

### Enable and test on an iPhone

1. Open your deployed SmartPantry website in Safari. On iOS 16.4 or later, choose **Share → Add to Home Screen** if it is not already installed.
2. Open SmartPantry using its Home Screen icon and sign in.
3. In **Expiration reminders**, tap **Enable reminders**, then allow notifications when the phone asks.
4. Tap **Send test notification**. It sends an immediate notification with clearly labeled example text. Check Notification Center; allow SmartPantry through Focus / Do Not Disturb if necessary.
5. Repeat on each household phone that should receive reminders. The app can be closed after enabling notifications; your computer does not need to remain on.

Android and supported desktop browsers use the same **Enable reminders** button. Use the hosted HTTPS website on phones; `localhost` on your phone does not point to your computer.

### Check the real date reminders

Add Bread with quantity 1, label **Expiration**, and a date **four calendar days ahead**. After 9 AM, the next hourly check should send its reminder to each enabled phone. You can also use **Run now** for `expiration-reminders` in Netlify after 9 AM. Before 9 AM, use the separate test button to check delivery.

There is at most one successful date reminder per device per calendar day. A new item added after that day's notification waits for its next reminder milestone. Changing an item's date affects future checks. A notification already delivered cannot be recalled when someone later finishes the item. Device settings and connectivity can delay delivery; phone time zones are refreshed when the app is reopened.

**Turn off** stops reminders on that device. Signing out also disconnects that device from the account's reminders. If notification permission was denied, allow it in the phone/browser settings and reload. If the app says notifications need setup, check the four Netlify variables and redeploy. If a test is rejected, inspect the `push-reminders` function log and confirm the Firebase service-account project matches `.env.local`.

Native Android/iOS builds retain local scheduled notifications with the same 4/1/0-day wording. They schedule the nearest 60 future reminders; reopen the app to refresh them after household changes. The hosted web app uses the server to check current household inventory even while the app is closed.

Setup references: [iPhone web notifications](https://webkit.org/blog/13878/), [Netlify scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/), [Firebase server setup](https://firebase.google.com/docs/admin/setup).

## 6. Final capstone verification

Before the final presentation, open `FINAL_DEMO_CHECKLIST.md` and run `npm run test:final` (runs every test in `tests/` via `npm run test:all`, then builds).

Dependency note: do not run `npm audit fix --force`; it proposes downgrading `firebase` to 9.x. The remaining advisories are transitive Node-side packages. The final UI explicitly identifies Firebase Firestore live sync, includes the expanded six-step guided tutorial, and shows a device-by-device notification readiness checklist. If notification security keys are rotated, the web app detects the old browser subscription and asks the device to reconnect instead of silently reusing an incompatible subscription.

## Final capstone presentation theme

The presentation build uses the **Warm Pantry** visual system: Cream `#F9F4E8`, Sage Green `#8FAF8B`, Olive `#5E7A4A`, Terracotta `#CC7B5A`, and Sand `#E8D9C3`. The theme is applied across the Home dashboard, pantry list, categories, alerts/notification setup, account and household panels, onboarding, and scan/review experience.

For the final demo sequence and device checks, see `FINAL_PRESENTATION_READY.md` and `FINAL_DEMO_CHECKLIST.md`.
