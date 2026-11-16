# SmartPantry Mobile Layout + Phone Notifications

## What changed

SmartPantry now uses a phone-app navigation pattern similar to the provided pantry references while keeping the existing capstone features.

- Home: dashboard tiles, account/Firestore status, household activity, expiration summary.
- Item List: compact grocery rows with Pantry Items / Archive Items tabs, search, location/status filters, Edit, Use 1, Use all, Delete.
- Categories: category counts; tapping a category opens the matching pantry list.
- Alerts: phone-notification setup/status, test notification, 4-day/1-day/day-of reminder previews, and groceries needing attention.
- Scan Item: permanent bottom-navigation scan action using the existing two-photo Google Vision + Tesseract fallback flow.
- Quick Start tutorial, Firestore live sync, household activity, OCR safety rules, and notification backend are preserved.

## Before deploying

From the SmartPantry folder:

```powershell
npm ci
npm run test:final
```

If VAPID keys have ever been exposed or replaced, create one fresh matching pair:

```powershell
npm run notifications:keys
```

In Netlify Environment Variables, set the SAME matching pair:

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (example: `mailto:your-email@example.com`)
- `FIREBASE_ADMIN_CREDENTIALS_JSON`

Keep the existing Firebase browser variables and Google Vision credentials.

Deploy:

```powershell
npx netlify-cli login
npx netlify-cli link --name tourmaline-alpaca-d4b8ec
npm run cloud:deploy -- --skip-functions-cache
```

## iPhone notification test

1. Open the production SmartPantry URL in Safari.
2. Share -> Add to Home Screen.
3. Launch SmartPantry from the new Home Screen icon, not the Safari tab.
4. Sign in to the shared capstone account.
5. Open Alerts.
6. Tap Enable reminders and choose Allow.
7. Confirm all setup checks turn green.
8. Tap Send test notification.
9. Lock the phone or close SmartPantry and confirm the push appears.

## Android notification test

1. Open the production HTTPS site in Chrome.
2. Sign in.
3. Open Alerts.
4. Tap Enable reminders and choose Allow.
5. Tap Send test notification.
6. Close the app/browser view and confirm the notification appears in Android notifications.
7. For the best demo, install SmartPantry to the Home Screen as a PWA.

## Automatic expiration reminder behavior

The immediate Test Notification is real-time. Automatic expiration reminders are intentionally date-based. The server checks subscribed devices every hour and sends once after 9 AM in each device time zone when an active grocery is due:

- 4 days from today
- tomorrow
- today

Used/deleted groceries are read from the current Firestore inventory and are not reminded. The server deduplicates deliveries so rerunning the hourly check does not repeatedly notify the same device on the same day.

## Final presentation flow

1. Home: show the dashboard and Firestore-connected account.
2. Item List: show compact pantry rows and Archive Items.
3. Categories: open a category and jump back to its groceries.
4. Scan Item: scan front + date-side photos, show Google Vision/Tesseract result, verify fields, save.
5. Household: use one item on a second device and show live Firestore/activity update.
6. Alerts: show green notification setup checks and send a test phone notification with SmartPantry closed.
7. Mention automatic 4-day, 1-day, and same-day reminders.
