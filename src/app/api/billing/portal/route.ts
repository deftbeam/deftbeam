import { openBillingPortal } from "@/features/billing/actions";

// The payment provider's customer portal, as an address PortalLink opens in a new tab. The
// permission check and the way back when the provider refuses are the action's.
export async function GET(request: Request) {
  return openBillingPortal(new URL(request.url).searchParams.get("organization"));
}
