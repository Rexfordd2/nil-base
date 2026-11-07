import { redirect } from "next/navigation";
import { isDemoModeEnabled } from "@/lib/demo-mode";

export default async function RootPage() {
  if (isDemoModeEnabled()) {
    redirect("/demo");
  }

  const { default: AuthenticatedHome } = await import("./authenticated-home");
  return AuthenticatedHome();
}
