// Every section that needs a signed-in user: the route folders under src/app/[locale]/(app),
// (setup) and other signed-in route groups, and billing. The proxy sends signed-out visitors from
// these to sign-in, and robots.txt keeps crawlers out of them in every language.
// src/__tests__/signed-in-routes.test.ts fails when this list and the folders differ.
export const SIGNED_IN_ROUTES = [
  "dashboard",
  "projects",
  "settings",
  "organizations",
  "accept-invitation",
  "account",
  "billing",
  "inbox",
  "notifications",
];
