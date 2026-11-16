# SmartPantry — Final Presentation Ready

## Final visual theme
SmartPantry now uses the **Warm Pantry** design system across Home, Item List, Categories, Alerts, account/household panels, tutorial, and scan/review flows.

Palette:
- Cream `#F9F4E8`
- Sage Green `#8FAF8B`
- Olive `#5E7A4A`
- Terracotta `#CC7B5A`
- Sand `#E8D9C3`

## Features to demonstrate
1. Open **Home** and point out the polished dashboard, status cards, and category overview.
2. Open **Item List** and show compact rows, quantities, expiration status, storage, and archive tab.
3. Open **Categories** and choose a category to filter the pantry.
4. Open **Scan Item**, photograph the product front and expiration-date side, then run OCR.
5. Explain that Google Vision is tried first and Tesseract is used as a fallback.
6. Review the proposed product/date/category/location/quantity before saving.
7. Show **Firebase Firestore connected** under Inventory on the Home tab (and your email on the Profile tab).
8. On a second signed-in device, use the same demo account with a different household display name and show live inventory/activity updates.
9. Open **Alerts**, enable notifications, verify the device-readiness checklist, and send a test notification.
10. Explain scheduled reminders: 4 days before, 1 day before, and on the saved date, beginning around 9 AM in the phone's time zone.

## Before presenting
Run:

```powershell
npm ci
npm run test:final
npx netlify-cli link --name tourmaline-alpaca-d4b8ec
npm run cloud:deploy -- --skip-functions-cache
```

Then test the production URL on the actual iPhone/Android device used in the demo.

### iPhone
Open the production site in Safari, **Add to Home Screen**, launch from the Home Screen icon, sign in, then go to **Alerts → Enable reminders → Allow → Send test notification**.

### Android
Open the production HTTPS site in Chrome, sign in, then go to **Alerts → Enable reminders → Allow → Send test notification**. Installing to the Home Screen is recommended for the demo.

## Presentation backup
Keep a short prerecorded demonstration available in case classroom Wi-Fi or notification delivery is temporarily unavailable. The live app should still be the primary demo.
