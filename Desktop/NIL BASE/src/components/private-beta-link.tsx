import Link from "next/link";
import { isDemoModeEnabled } from "@/lib/demo-mode";

/** Demo mode takes no access requests, so the call to action opens the simulated demo instead. */
export function PrivateBetaLink({ liveLabel, className }: { liveLabel: string; className: string }) {
  if (isDemoModeEnabled()) {
    return (
      <Link href="/demo" className={className}>
        Open the simulated demo
      </Link>
    );
  }
  return (
    <Link href="/book-demo" className={className}>
      {liveLabel}
    </Link>
  );
}
