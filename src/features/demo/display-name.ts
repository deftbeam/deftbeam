/**
 * A name for an account the demo creates from an invited address, which is all it knows about
 * them: "diego.alvarez+3f2a@example.com" becomes "Diego Alvarez".
 */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0]?.split("+")[0] ?? "";
  const words = local.split(/[._-]+/).filter(Boolean);
  if (words.length === 0) return email;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}
