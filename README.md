# SmartPantry

**Fall 2026 Capstone Project | University at Albany | Version 2.3.0**

SmartPantry is a mobile-first grocery management application that helps users organize food, track printed expiration and best-by dates, coordinate household grocery usage, and reduce avoidable food waste. It combines cloud-based optical character recognition (OCR), real-time inventory synchronization, shopping lists, and expiration reminders in an installable progressive web app (PWA).

- **Live application:** [Launch SmartPantry](https://tourmaline-alpaca-d4b8ec.netlify.app/)
- **Source code:** [SmartPantry on GitHub](https://github.com/DevinRandoll2/SmartPantry)
- **Project status:** Final presentation build; 214 automated tests passed and the production build and deployment succeeded on December 7, 2026.

The hosted application is the recommended way for teammates, instructors, and evaluators to try SmartPantry. No local development tools or private cloud credentials are required to use it. The GitHub repository is private; access to the source code requires an invitation from the repository owner.

## Table of contents

1. [Core features](#1-core-features)
2. [Quick start for users and evaluators](#2-quick-start-for-users-and-evaluators)
3. [Smart Scan and OCR](#3-smart-scan-and-ocr)
4. [Accounts, inventory and household sharing](#4-accounts-inventory-and-household-sharing)
5. [Expiration reminders](#5-expiration-reminders)
6. [Technology and architecture](#6-technology-and-architecture)
7. [Local development and cloud setup](#7-local-development-and-cloud-setup)
8. [Testing and validation](#8-testing-and-validation)
9. [Repository structure](#9-repository-structure)
10. [Security, limitations and troubleshooting](#10-security-limitations-and-troubleshooting)
11. [Final presentation guide](#11-final-presentation-guide)

## 1. Core features

| Feature | Description |
| --- | --- |
| Home dashboard | At-a-glance inventory totals, fresh and expiring items, expired items, categories and storage areas. |
| Pantry Insights | Summarizes inventory and expiration information to help users prioritize groceries. |
| Smart Scan | Uses Google Cloud Vision OCR to read grocery packaging and suggest editable product details. |
| Two-photo scanning | Combines a front-label photo and a date-side photo to identify the grocery and its printed date. |
| Offline-oriented OCR fallback | Tesseract attempts local text recognition if cloud OCR is unavailable or does not provide needed text. Initial model downloads may require internet access. |
| Inventory management | Add, edit, use, finish and delete groceries; track name, date, printed date label, category, storage and quantity. |
| Categories and storage | Organize groceries by food category and pantry, refrigerator, freezer or counter storage. |
| Firebase Authentication and Firestore | Sign in and synchronize grocery details across devices using the same account. Guest mode stores data in the current browser. |
| Household activity | Record inventory changes with editable device display names and view recent household activity. |
| Shopping List | Add and complete shopping entries, track progress and synchronize the list across devices using the same signed-in account. Guest lists remain local. |
| Expiration reminders | Opt-in web push reminders at four days before, one day before and on the saved date. |
| Mobile-first interface | Seven navigation destinations: Home, Item List, Categories, Alerts, Profile, Shop and Scan; light/dark themes and guided onboarding. |
| Installable PWA | Open in a supported browser or add the app to a phone's Home Screen. No native app-store installation is required for the hosted version. |

## 2. Quick start for users and evaluators

1. Open [the live SmartPantry app](https://tourmaline-alpaca-d4b8ec.netlify.app/).
2. Open **Profile** and create an account or sign in. Wait for the cloud-connected status before saving groceries intended for synchronization.
3. Open **Scan**, leave **Use Google Vision first** enabled, and take a clear picture of a product's front label. Add a second photo of the printed date when needed.
4. Start scanning. Verify the suggested fields against the actual package, correct anything inaccurate, and confirm the date if prompted.
5. Select **Confirm & Save to Inventory**. Review the grocery in the Item List, dashboard and Categories.
6. Open **Shop** to manage shopping entries, or **Alerts** to configure reminders.

### Install on a phone

**iPhone (iOS 16.4 or later for Home Screen web push):** Open the live site in Safari, select Share → Add to Home Screen, and add the app. Launch it from its Home Screen icon, sign in and enable reminders in Alerts.

**Android:** Open the live site in Chrome or a compatible browser. Use the browser menu's Install app or Add to Home screen option when available. Open the installed app and sign in.

**Desktop:** Open the live site in a supported browser. Installation is optional. Notification availability depends on browser and operating-system support.

Independent accounts have independent inventories. For a shared classroom demonstration, trusted team members may use one dedicated demo account; do not publish its password in GitHub, this README or presentation materials.

## 3. Smart Scan and OCR

Google Cloud Vision reads text from grocery packaging. SmartPantry's parsing logic uses the detected text to suggest six review fields: product name, printed date, date label, category, storage location and quantity (defaulting to one package when appropriate).

### Recommended scanning workflow

1. Photograph the front label with the product name clearly visible.
2. Photograph the printed Best By, Best Before, Use By, Sell By or Expiration date. Both photos must be from the same grocery.
3. Retake or replace blurry or reflective images before scanning.
4. Tap the scan button. Selecting photos alone does not start the main scanner.
5. Expand the recognized OCR text to see the engine used for each photo and the text it returned.
6. Review all suggested values and save only after confirming them against the package.

The cloud-first scanner uses an authenticated Netlify function. Google Vision requests have a **45-second client-side timeout** (increased from 25 seconds in the final OCR update). This is a maximum client wait for the request, not a guaranteed scanning time or server execution limit. Tesseract can be used as a fallback when cloud recognition fails or needed text is missing. The app can also use local-only OCR. Manual barcode lookup, date cropping and manual corrections are available under the advanced scan tools.

Google Vision requires a signed-in Firebase user, active internet access and a configured backend. Signed-out users use the local fallback. The browser photo allowance is 100 cloud-image attempts per month on that device; server-side user rate limiting also applies. A two-photo scan can use two cloud-image attempts. These safeguards are not a project-wide spending cap.

### Recognition accuracy and date handling

OCR results are suggestions, not authoritative food-safety decisions. Unreadable or conflicting dates require review; the app should not invent a date from an unrelated manufacturing stamp or batch code. Dates printed without a year may require confirmation. Preserve the package's original date-label meaning: a best-by or sell-by date is not necessarily a safety expiration date.

### Photos and privacy

Selected images are sent to Google Vision for cloud OCR. Firestore stores sanitized grocery details, not package photos or raw OCR text. Guest photo previews are browser-local; signed-in photo previews may be session-local and may disappear after a reload. Other devices can show product illustrations instead of the original photo. Shared cloud photo storage is not part of this version.

Practice photos are available in `demo_photos/`, including `bread_clear_date_original.png` and `knoppers_original_date_side.jpg`.

## 4. Accounts, inventory and household sharing

Firebase Authentication manages user accounts. Cloud Firestore stores signed-in inventory, household activity and shopping-list data. Guests can use local storage and, after signing in, import missing local groceries or shopping entries through the available import controls.

| Data | Firestore location |
| --- | --- |
| Grocery records | `users/{uid}/items/{itemId}` |
| Household activity | `users/{uid}/activity/{eventId}` |
| Shopping entries | `users/{uid}/shopping/{entryId}` |

### Shared household and shopping workflow

- Create one dedicated SmartPantry account for a trusted household or demo group. Each participating device signs into that same account.
- In the household pantry controls, assign a different device display name to each participant. Wait for live synchronization.
- Adding or editing grocery records updates the shared inventory. **Use 1** consumes one saved package/unit; **Mark all used** finishes the remaining units. The recent household activity feed displays recorded changes and device names.
- In **Shop**, add shopping entries, mark entries complete and manage the list. The signed-in shopping list synchronizes within the same account; guest shopping lists remain device-local unless imported.

For example, save milk with quantity 3. When one household member selects Use 1, other connected devices should see quantity 2. When the final unit is used, the grocery leaves the active inventory and the activity feed records the change.

Separate accounts have separate inventories and shopping lists. Household invitations and per-member permissions are not implemented. Device names are editable labels, not separate authenticated identities. All people using the shared account have the same access to its pantry, and usage must be recorded manually.

## 5. Expiration reminders

The hosted PWA uses server-side scheduled checks and Web Push to notify opted-in devices using the current signed-in inventory. Users do not need to keep the app or development computer open.

| Reminder milestone | Timing |
| --- | --- |
| Upcoming | Four calendar days before the saved date |
| Due tomorrow | One calendar day before the saved date |
| Due today | On the saved date |

The server checks hourly and normally sends eligible reminders during the first check at or after 9 AM in the registered device's local time zone. Multiple due groceries can be grouped into one notification. Finished, deleted or ineligible groceries are excluded. One successful scheduled reminder per device per calendar day prevents repeated delivery.

### Enable and test on a phone

1. Open the hosted app. On iPhone, launch it from the installed Home Screen icon.
2. Sign in and open **Alerts**.
3. Select **Enable reminders** and grant notification permission.
4. Check the device readiness indicators, then select **Send test notification**.
5. Repeat separately on each phone that should receive reminders.

The test notification now reflects the actual number of active grocery records in the signed-in pantry instead of a hardcoded example. For the hosted web app, example test messages include:

- **One active grocery:** “Test successful! You have 1 active grocery saved. SmartPantry will remind you when an item needs attention.”
- **Empty pantry:** “Your pantry is empty right now! 🛒 Scan or add a grocery to start tracking expiration dates.”

The test button sends an immediate delivery check; it is not a scheduled expiration reminder. An empty pantry does not trigger unsolicited daily expiration notifications. Scheduled messages preserve the printed date-label meaning, such as a grocery reaching its best-by date.

### Verify automatic delivery

Add a test grocery with quantity 1 and a date four calendar days ahead. Enable notifications, then observe the next eligible hourly check after 9 AM local time. The project owner may also use the scheduled function's Run now control in Netlify if available. If a reminder was already sent to that device today, the daily deduplication rule applies. A delivered notification cannot be recalled if the item is subsequently finished or edited.

Turn off reminders from Alerts to stop delivery on that device. Signing out disconnects the device's account reminders. Delivery can be affected by network access, Focus/Do Not Disturb, operating-system permissions and service quotas. Time-zone information refreshes when the app is reopened.

Native Capacitor builds retain local reminder logic, but the hosted PWA is the demonstrated deployment. Native app-store distribution and native device validation are outside the verified scope of this release.

## 6. Technology and architecture

| Layer | Technology |
| --- | --- |
| Frontend | React, JavaScript, CSS, Vite |
| Mobile delivery | Progressive Web App, service worker, web manifest; Capacitor configuration for native build workflows |
| Cloud OCR | Google Cloud Vision API via a Netlify function |
| Local OCR fallback | Tesseract.js |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore and owner-restricted Firestore security rules |
| Backend | Netlify Functions, shared JavaScript reminder logic |
| Push notifications | Web Push, VAPID keys, service worker and scheduled Netlify function |
| Testing | Node.js test runner and Vite production build |
| Version control | Git and GitHub |

```mermaid
flowchart TD
    A[SmartPantry PWA] --> B[Firebase Authentication]
    A --> C[Cloud Firestore]
    A --> D[Netlify vision-ocr function]
    D --> E[Google Cloud Vision API]
    E --> D
    D --> A
    A --> F[Tesseract local fallback]
    A --> G[Netlify push-reminders function]
    G --> C
    H[Netlify expiration-reminders scheduled function] --> C
    H --> I[Web Push service]
    G --> I
    I --> J[Device service worker and notification]
```

The OCR function verifies a Firebase ID token before using server-side Google credentials. The frontend parses returned text and lets the user review values before saving. Firestore rules restrict browser access to authenticated account data, while server-side notification functions manage private subscription records and scheduled delivery.

## 7. Local development and cloud setup

### Prerequisites

- Git, Node.js 22 or newer, and npm.
- Access to the private GitHub repository.
- For cloud development or deployment, authorized access to the appropriate Firebase, Google Cloud and Netlify projects (project maintainers only).

### Clone and start the frontend

```bash
git clone https://github.com/DevinRandoll2/SmartPantry.git
cd SmartPantry
npm ci
npm run dev
```

Open the localhost URL shown in the terminal. This starts the Vite frontend only. Local-only functionality can be tested here; cloud features require their appropriate configuration. `npm run dev` does not serve the Netlify OCR function.

For local Firebase configuration, create `.env.local` from the included `.env.example` and fill in the public Firebase web-app values. On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Do not overwrite a working `.env.local`. Keep service-account credentials and other private keys out of client-facing variables and tracked files.

### Run the cloud-enabled development environment (maintainers)

Use an authorized Netlify account and link the intended development project. Do not link or deploy to the existing production project unless authorized by the project owner.

```bash
npx netlify-cli login
npx netlify-cli link
npm run cloud:dev
```

Open the URL shown in the terminal (commonly `http://localhost:8888`). Stop a competing development server first with Ctrl+C. Functions and local development must have access to the required server environment variables. The hosted app remains the easiest evaluation route.

### Google Cloud Vision setup (maintainers)

1. In Google Cloud Console, select the intended project, ensure billing is active and enable Cloud Vision API.
2. Configure a dedicated service account authorized to use the OCR API and store its JSON credentials securely.
3. Set `GOOGLE_CLOUD_CREDENTIALS_JSON` in Netlify's environment variables for the Functions runtime. Enable the corresponding development scope only if needed.
4. Configure Firebase Admin credentials so the OCR function can verify signed-in users.
5. Set appropriate Google Cloud quotas and billing alerts. Budget alerts alone do not stop spending.

### Firebase setup (maintainers)

1. Select the intended Firebase project and enable Email/Password authentication.
2. Add the hosted application domain to Authentication's authorized domains, and add localhost if needed for local development.
3. Create a Cloud Firestore database if needed.
4. Register or select a Firebase web app and configure the public web values below in Netlify's build environment and, for local development, `.env.local`.
5. Publish the latest `firestore.rules` to the intended Firebase project. These include the grocery, household activity and shopping-list rules. Confirm the project before publishing.
6. Create or configure the Firebase Admin service-account credential for the same Firebase project and store it securely in the Functions environment.

| Public web configuration variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Authentication domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project identifier |
| `VITE_FIREBASE_APP_ID` | Firebase web application identifier |

Public Firebase web configuration is not an Admin credential. Access to stored data is governed by authentication and Firestore rules. Restart local development or rebuild/redeploy the hosted frontend after changing build-time variables.

### Server environment variables (maintainers)

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLOUD_CREDENTIALS_JSON` | Google Cloud service-account JSON for Vision OCR |
| `FIREBASE_ADMIN_CREDENTIALS_JSON` | Firebase Admin service-account JSON for authentication and backend database access |
| `VAPID_PUBLIC_KEY` | Public Web Push key |
| `VAPID_PRIVATE_KEY` | Private Web Push key |
| `VAPID_SUBJECT` | Web Push contact, such as `mailto:your-email@example.com` |

Store these in the appropriate Netlify Functions environment scope. Never prefix private credentials with `VITE_` or put them in a frontend bundle, shared ZIP or GitHub repository. Use `.env.example` for placeholders only.

For a new push environment, generate a VAPID key pair using:

```bash
npm run notifications:keys
```

Keep the existing key pair for an already working deployment; unnecessary key rotation can invalidate browser subscriptions. The app detects incompatible old subscriptions and asks the device to reconnect.

### Deploy the hosted app (maintainers)

After testing and confirming the intended linked site, use the existing project command:

```bash
npm run cloud:deploy
```

The final production deployment on December 7, 2026 was also successfully performed with:

```bash
npx netlify-cli deploy --prod --context production --skip-functions-cache
```

The deployment must include the Netlify functions, not merely the generated `dist/` folder. Verify `vision-ocr`, `push-reminders` and `expiration-reminders` in the Functions dashboard, including the scheduled status of the expiration function. Automatic scheduled execution is a hosted-production capability, not a local Vite feature.

## 8. Testing and validation

Run from the project root:

```bash
npm run test:all
npm run test:reminders
npm run build
```

The existing `npm run test:final` command runs the full test suite and production build together.

### Latest recorded validation

| Check | Recorded result |
| --- | --- |
| Full automated test suite (December 7, 2026) | **214 passed, 0 failed** |
| Dedicated reminder test suite (previous verification) | **29 passed, 0 failed** |
| Vite production build (December 7, 2026) | Successful |
| Netlify production deployment (December 7, 2026) | Successful; 29 files and 3 functions |
| GitHub source synchronization | Local and remote `main` matched at application commit `d6d1739` |

Automated coverage includes cloud OCR requests and fallback behavior, two-photo recognition, date parsing, inventory validation, Firebase data handling, account isolation, household transactions, shopping-related rules, push subscription security, dynamic test notifications and scheduled reminder logic. The final timeout change was followed by a successful full test run and production deployment.

### Recorded live device checks

- An iPhone Home Screen installation successfully opened the deployed app.
- Google Vision processed front and date photos of Milo's Famous Sweet Tea, with a reported scan time of approximately 4.8 seconds. The suggested product name and November 21, 2026 best-by date matched the supplied package text in that test.
- A real iPhone test push displayed the updated message using one active grocery from the pantry.
- Firebase connection and the shopping-list interface were observed in the hosted app.

The 4.8-second scan is an individual observed result, not a performance guarantee. The successful OCR scan preceded the final timeout adjustment. Automated test success does not establish that every real-world scan, every device, or every scheduled delivery succeeds. Repeat the hosted OCR test after the final deployment, verify a teammate's sign-in and scan, and confirm real scheduled reminder delivery before presenting.

## 9. Repository structure

```text
SmartPantry/
├── demo_photos/                 # Sample product and date images
├── docs/                        # Project documentation
├── netlify/
│   └── functions/               # OCR and notification endpoints
├── patches/                     # Project patches
├── public/                      # PWA assets and service worker resources
├── resources/                   # Project resources
├── server/                      # Backend services
├── shared/                      # Shared logic, including reminder planning
├── src/                         # React components, services and styles
├── tests/                       # Automated test suite
├── .env.example                 # Configuration placeholders
├── .gitignore                   # Git exclusions
├── FINAL_DEMO_CHECKLIST.md       # Supplemental demonstration checklist
├── FINAL_PRESENTATION_READY.md   # Supplemental presentation guide
├── MOBILE_LAYOUT_NOTIFICATION_SETUP.md
├── README.md                    # Current application and setup guide
├── capacitor.config.json        # Capacitor configuration
├── codemagic.yaml                # iOS build-check configuration
├── firebase.json                # Firebase configuration
├── firestore.rules              # Firestore security rules
├── index.html                   # HTML entry point
├── netlify.toml                 # Build and deployment configuration
├── package.json                 # Scripts and dependencies
├── package-lock.json            # Dependency lockfile
└── vite.config.mjs              # Vite configuration
```

## 10. Security, limitations and troubleshooting

### Security and responsible use

- Keep Google Cloud and Firebase Admin service-account keys, VAPID private keys and real local environment files out of GitHub and distributed source archives. Review tracked files and Git history before sharing; rotate any private credentials that were accidentally exposed.
- Require Firebase sign-in for cloud OCR; server-side token verification and rate limiting protect the endpoint. Apply cloud quota and billing controls separately.
- Use owner-restricted Firestore rules. A shared account grants everyone who uses it the same access; it is not a multi-role invitation system.
- Review OCR results before saving. SmartPantry tracks package dates but cannot determine actual food safety or detect food consumption automatically.
- The app can use local data and fallback OCR, but cloud OCR, synchronization and server-driven reminders depend on connectivity and configured services.

### Known limitations and future work

- OCR accuracy depends on photo clarity, printed date formats and service availability. Intermittent cloud request failures can trigger local fallback.
- Separate household invitations, member-level permissions and cloud photo sharing are not implemented.
- Some dark-mode contrast and mobile badge/layout issues were observed during testing; these are candidates for future refinement.
- Native App Store distribution is not part of the verified hosted release.
- The production build emitted non-fatal dynamic-import and large-bundle warnings. Future optimization may improve loading performance. Do not run `npm audit fix --force` without reviewing and testing the proposed dependency changes; it can introduce breaking downgrades.

### Troubleshooting

| Symptom | Suggested check |
| --- | --- |
| Google Vision is unavailable or the fetch is aborted | Confirm sign-in, internet connectivity, cloud-first selection, monthly allowance, and Netlify OCR function logs. Check credentials, API enablement, quota and billing. |
| OCR cannot find the product or date | Use two sharp photos of the same package; avoid glare. Review recognized text, use manual crop or edit fields. |
| Inventory or shopping list does not synchronize | Confirm the devices use the same account, cloud-connected status, the correct Firebase project and current published Firestore rules. |
| Notification permission is unavailable | On compatible iPhones, open the installed Home Screen app; check browser/OS notification permissions and Focus settings. |
| Test notification fails | Confirm sign-in, device registration, Firebase Admin and VAPID settings; inspect `push-reminders` logs. |
| Scheduled notification does not arrive | Check date milestone, active quantity, registered time zone, daily deduplication, scheduled function status and device permissions. |
| Cloud OCR does not work on localhost | Use the cloud-enabled Netlify development command instead of the frontend-only Vite server. |

## 11. Final presentation guide

Recommended demonstration sequence:

1. Introduce the food-waste and grocery-organization problem and open the Home dashboard.
2. Scan a grocery with a front-label photo and a printed date photo; show the OCR engine and review the suggested fields.
3. Save the grocery and show its status in the inventory and category view.
4. Show a second signed-in device updating the same demo pantry, including a quantity change and the household activity feed.
5. Demonstrate adding and completing a shared Shopping List entry.
6. Open Alerts, explain the four-day/one-day/same-day reminder schedule and send a test notification.
7. Explain the cloud OCR, Firebase, Netlify and Web Push architecture, the automated test results, and the limitations described above.

Use a dedicated demo account, clear sample packages, a reliable internet connection and a backup screen recording. Confirm the professor can access the private repository before submitting its URL. Keep the deployed version and source code stable after final verification.

Supplemental project documents: [Final demo checklist](FINAL_DEMO_CHECKLIST.md), [Presentation guide](FINAL_PRESENTATION_READY.md), and [Mobile and notification setup](MOBILE_LAYOUT_NOTIFICATION_SETUP.md). This README reflects the latest feature and validation information; older supplemental documents may describe earlier UI or notification examples.

### Official technology references

- [Google Cloud Vision documentation](https://cloud.google.com/vision/docs)
- [Firebase Authentication](https://firebase.google.com/docs/auth)
- [Cloud Firestore](https://firebase.google.com/docs/firestore)
- [Netlify Functions](https://docs.netlify.com/functions/overview/)
- [Web Push API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)

---

**SmartPantry — Fall 2026 Capstone Project**  
Track groceries. Stay organized. Reduce avoidable food waste.
