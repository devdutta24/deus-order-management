# Deus production Firebase checklist — no-billing-first

Use this checklist when moving Deus from emulator sandbox to a real Firebase project.

## Billing safety decision

For the first production version, keep the Firebase project on the Spark plan.

Use only:

- Firebase Authentication with email/password
- Cloud Firestore
- Firebase Hosting

Avoid for now:

- Cloud Functions
- Phone Authentication / SMS login
- Cloud Storage uploads
- Extensions
- Google Cloud APIs such as Cloud Run, Pub/Sub, BigQuery streaming, Maps APIs
- Linking a billing account

Why: Cloud Functions and many Google Cloud services require Blaze/pay-as-you-go. Deus does not need them for the current order workflow.

## Expected free quota fit

Your expected usage is about 100 transactions/day. The current app writes a few documents per action and reads active lists. This should be comfortably below the normal Firestore free quota if usage stays close to that scale.

Still, Spark is safer than Blaze because exceeding Spark quota shuts off the product until quota resets instead of charging money.

## Firebase Console steps

1. Create a new Firebase project named Deus.
2. Do not link a billing account.
3. Create a Web app inside that project.
4. Copy the web app config values.
5. Enable Authentication → Sign-in method → Email/Password.
6. Enable Firestore Database in production mode.
7. Choose the default database only. Do not create named databases.
8. Enable Firebase Hosting.
9. Create the first Admin Auth user manually in Firebase Console.
10. Copy that Admin user's Firebase Auth UID.
11. Add the matching Admin user document in Firestore before normal users can access business data.
12. For every later staff member, create their Auth user first, then paste their Auth UID into Deus > Staff Access.

## Production login behavior

Production mode shows an email/password login form instead of sandbox buttons. Deus does not create Auth accounts from the app. An Auth account must already exist, and a matching active users/{authUid} document must exist.

## Local file steps

1. Copy .env.example to .env.production.
2. Paste the real Firebase web app config values.
3. Set VITE_USE_FIREBASE_EMULATORS=false in .env.production.
4. Run npm run build:production.
5. Use firebase.production.json when deploying live rules/hosting so sandbox-only rules are not deployed.

## First Admin document helper

After creating the first Admin in Firebase Authentication, run this command locally with the password supplied only as a temporary environment variable. Do not save the password in any file.

```bash
DEUS_FIRST_ADMIN_EMAIL=admin@example.com DEUS_FIRST_ADMIN_UID=AUTH_UID_HERE DEUS_FIRST_ADMIN_NAME=Admin DEUS_FIRST_ADMIN_PASSWORD='temporary-password' npm run create:first-admin
```

## First Admin document shape

For the first Admin only, create this manually in Firestore collection users using the Firebase Auth UID as the document ID:

{
  "uid": "AUTH_UID_HERE",
  "email": "admin@example.com",
  "displayName": "Admin Name",
  "role": "Admin",
  "active": true
}

## Red flags — stop before continuing

Stop if Firebase asks you to:

- Add or link billing
- Upgrade to Blaze
- Enable Cloud Functions
- Enable Phone Authentication / SMS
- Enable Cloud Storage for user uploads
- Enable Gemini/Firebase AI features
- Enable App Hosting instead of regular Firebase Hosting

Those may be useful later, but they are outside the no-billing-first plan.
