# Deus Order Management

I built Deus to help staff track customer orders, record partial deliveries and payments, and see what still needs to be delivered or paid.
Deus is a progressive web app for staff who track customer orders, deliveries, and payments. Staff can record an order, mark it ready, log a partial delivery or payment, and see what is still due. Admins can manage staff access and review order activity.

The app uses React, TypeScript, Vite, Firebase Authentication, and Cloud Firestore.

## Run the demo

Install Node.js with npm and a Java runtime for the Firestore emulator. The sandbox uses local Firebase emulators and includes sample orders. You can run it without a Firebase account or environment file.

From the repository directory, run:

```sh
npm ci
npm run build
npm run emulators
```

Leave the emulators running and open **http://localhost:5000**. Choose **Continue as Sandbox Admin** to load the sample orders. Open an order with an outstanding balance, record a payment, and check its updated balance in the order summary.

For development, keep the emulators running and start `npm run dev` in a second terminal. Vite serves the app at **http://localhost:5173**. Run `npm test` to execute the test suite.

## Connect your own Firebase project

The local demo uses sandbox rules. For a live deployment, follow [the production setup checklist](PRODUCTION_CHECKLIST.md), supply your own Firebase web app settings in `.env.production`, and configure a Firebase CLI project alias named `production` for your project. Run `npm run build:production` before `npm run deploy:production`. Production uses separate Firestore rules and requires an approved staff account.
