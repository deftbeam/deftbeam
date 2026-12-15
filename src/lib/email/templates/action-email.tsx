import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Text,
} from "react-email";

import { site } from "@/config/site";
import { brandColors } from "@/config/theme";

// The shared shape of every transactional email: a heading, a short explanation, one button,
// and the raw link for mail clients that block buttons. Edit the styles here to rebrand all
// emails at once. Email clients ignore external CSS, so styles are inline. The text comes in
// already translated (the "emails" messages), in the recipient's language.
export function ActionEmail({
  lang,
  pasteLink,
  preview,
  heading,
  body,
  actionLabel,
  actionUrl,
  footnote,
  footerLink,
}: {
  /** The recipient's language, as an HTML language tag. */
  lang: string;
  /** The line before the raw link, e.g. "Or paste this link into your browser:". */
  pasteLink: string;
  preview: string;
  heading: string;
  body: string;
  actionLabel: string;
  actionUrl: string;
  footnote: string;
  /** A link after the footnote, such as "Unsubscribe" on notification emails. */
  footerLink?: { label: string; url: string };
}) {
  let brandIconUrl: string | undefined;
  try {
    brandIconUrl = new URL("/apple-touch-icon.png", actionUrl).toString();
  } catch {
    brandIconUrl = undefined;
  }
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>
            {brandIconUrl && (
              <Img src={brandIconUrl} alt="" width={22} height={22} style={styles.brandIcon} />
            )}
            {site.name}
          </Text>
          <Heading as="h1" style={styles.heading}>
            {heading}
          </Heading>
          <Text style={styles.text}>{body}</Text>
          <Button href={actionUrl} style={styles.button}>
            {actionLabel}
          </Button>
          <Text style={styles.muted}>
            {pasteLink}{" "}
            <Link href={actionUrl} style={styles.link}>
              {actionUrl}
            </Link>
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.muted}>
            {footnote}
            {footerLink && (
              <>
                {" "}
                <Link href={footerLink.url} style={styles.link}>
                  {footerLink.label}
                </Link>
              </>
            )}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

// Email clients don't read CSS variables, so brand colors come from src/config/theme.ts.
const styles = {
  body: {
    backgroundColor: "#f5f7f9",
    fontFamily: "Helvetica, Arial, sans-serif",
    padding: "24px 0",
  },
  container: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    margin: "0 auto",
    maxWidth: 480,
    padding: 32,
  },
  brand: {
    color: brandColors.brand,
    fontSize: 15,
    fontWeight: 600,
    letterSpacing: 0.3,
    lineHeight: "22px",
    margin: "0 0 24px",
  },
  brandIcon: {
    borderRadius: 5,
    display: "inline-block",
    marginRight: 8,
    verticalAlign: "middle",
  },
  heading: { fontSize: 22, fontWeight: 600, margin: "0 0 16px" },
  text: { color: "#333333", fontSize: 15, lineHeight: "24px", margin: "0 0 24px" },
  button: {
    backgroundColor: brandColors.cta,
    borderRadius: 8,
    color: brandColors.ctaForeground,
    display: "inline-block",
    fontSize: 15,
    fontWeight: 600,
    padding: "12px 20px",
    textDecoration: "none",
  },
  link: { color: brandColors.brand, wordBreak: "break-all" as const },
  muted: { color: "#636974", fontSize: 13, lineHeight: "20px", margin: "24px 0 0" },
  hr: { borderColor: "#e0e3e8", margin: "32px 0 0" },
};
