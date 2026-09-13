"use client";

import { useEffect, type ReactNode } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { NetworkActionState } from "@/modules/alumni-network/actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-teal-300 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-200 disabled:opacity-50"
    >
      {pending ? "Saving…" : label}
    </button>
  );
}
export function NetworkForm({
  action,
  children,
  label,
  openCreated = false,
}: {
  action: (state: NetworkActionState, form: FormData) => Promise<NetworkActionState>;
  children: ReactNode;
  label: string;
  openCreated?: boolean;
}) {
  const [state, formAction] = useFormState(action, {});
  const router = useRouter();
  useEffect(() => {
    if (state.id && openCreated) router.push("/dashboard/alumni-network/" + state.id);
  }, [state.id, openCreated, router]);
  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-400/50 bg-red-950/40 p-3 text-sm text-red-100"
        >
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p
          role="status"
          className="rounded-lg border border-teal-400/40 bg-teal-950/40 p-3 text-sm text-teal-100"
        >
          {state.success}
        </p>
      ) : null}
      {state.dealUrl ? (
        <Link className="block text-sm text-teal-200 underline" href={state.dealUrl}>
          Open draft deal
        </Link>
      ) : null}
      <Submit label={label} />
    </form>
  );
}
