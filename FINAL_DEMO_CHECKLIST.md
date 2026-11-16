# SmartPantry Final Demo Checklist

- **Guided onboarding:** six-step first-time tutorial explains scanning, date capture, verification, Firestore sync, household activity, and phone reminders.
- **Animation/polish:** tutorial steps use a short accessible slide/fade transition and respect reduced-motion settings.
- **Database integration:** Firebase Authentication + Cloud Firestore are visible in the account panel and provide live inventory/activity syncing.
- **OCR accuracy:** Google Vision remains first choice, Tesseract is the fallback, and uncertain OCR is reviewed before save.
- **Notifications:** background web push supports installed iPhone/iPad web apps and Android/supported browsers; reminders are based on the current Firestore inventory.

## One command before presenting

```powershell
npm run test:final
```

All tests should pass and the Vite production build should finish successfully.

## Netlify notification verification

1. In **Environment variables**, confirm these server-side variables exist in Production/Functions: `FIREBASE_ADMIN_CREDENTIALS_JSON`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`.
2. Use one matching VAPID public/private pair. If a VAPID private key was ever pasted into a chat, screenshot, repository, or shared log, generate a fresh pair and replace both VAPID values before the final demo.
3. Redeploy production after changing any of those values.
4. In **Functions**, verify `push-reminders` exists and `expiration-reminders` shows **Scheduled**.
5. Open the deployed app and use the new notification setup checklist. Every required row should become green/checkmarked after the device is enabled.

## iPhone/iPad

1. Use iOS/iPadOS 16.4 or later.
2. Open the production HTTPS site in Safari.
3. Share → **Add to Home Screen**.
4. Launch SmartPantry from the Home Screen icon, then sign in.
5. Tap **Enable reminders** and Allow.
6. Tap **Send test notification** and verify it appears with SmartPantry closed/backgrounded.

## Android

1. Open the production HTTPS site in Chrome (installing it to the Home Screen is recommended for the demo).
2. Sign in.
3. Tap **Enable reminders** and Allow.
4. Tap **Send test notification** and verify it appears with SmartPantry closed/backgrounded.

## Real expiration reminder demo

For an immediate presentation, use **Send test notification**. Real date reminders run from the server schedule and are due at the 4-day, 1-day and same-day milestones beginning around 9 AM in the device time zone.

To demonstrate the real rule, save a grocery whose printed date is four calendar days ahead and, after 9 AM, use Netlify's **Run now** control for `expiration-reminders`. The server reads the current Firestore inventory, so used/deleted items are excluded.

## Suggested final demo order

1. Open the six-step tutorial for ~20 seconds.
2. Show **Firebase Firestore connected**.
3. Scan a product with front + date photos and show Google Vision/Tesseract status.
4. Verify/edit the detected fields and save.
5. Open a second phone/device and show live inventory sync/activity feed.
6. Use one quantity on one device and show the other device update.
7. Show the notification setup checklist, enable reminders, and send a test notification.
8. End on the dashboard showing Fresh / Expiring Soon / Expired counts.
