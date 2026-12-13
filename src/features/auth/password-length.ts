// The shortest password the forms accept; keep it in sync with `minPasswordLength` in
// src/lib/auth/server.ts. Kept apart from schemas.ts so components that only show the number
// (TextField's error text) don't bring zod into every page that has a form field.
export const MIN_PASSWORD_LENGTH = 8;
