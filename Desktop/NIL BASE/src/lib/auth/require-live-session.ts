import { auth } from "@clerk/nextjs/server";
import { UnauthenticatedError } from "@/lib/errors";

/** New private modules must not inherit a demonstration user fallback. */
export async function requireLiveSession(expectedClerkUserId: string): Promise<void> {
  const session = await auth();
  if (!session.userId || session.userId !== expectedClerkUserId) {
    throw new UnauthenticatedError("Sign in to use the private Alumni Network.");
  }
}
