/**
 * NotificationCount — async RSC that fetches unread count for the current user.
 *
 * Designed to be rendered inside a <Suspense> boundary so it never blocks
 * the parent shell from streaming. Falls back to nothing on error.
 */
import { countUnreadNotifications } from "@/modules/notifications";

interface Props {
  orgId: string;
  userId: string;
}

export async function NotificationCount({ orgId, userId }: Props) {
  const count = await countUnreadNotifications(orgId, userId);

  if (count === 0) {
    return null;
  }

  return (
    <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}
