import Link from "next/link";
import { requireActiveOrganization } from "@/modules/orgs";
import { getDirectory } from "@/modules/alumni-network/service";
import { requireNetworkAccess } from "@/modules/alumni-network/access";
import { createOpportunityAction } from "@/modules/alumni-network/actions";
import { NetworkForm } from "@/components/alumni-network/network-form";
import { OpportunityFields } from "@/components/alumni-network/opportunity-fields";
import { Field, Panel, inputClass } from "@/components/alumni-network/ui";

export default async function NewOpportunityPage() {
  const { orgId } = await requireActiveOrganization();
  await requireNetworkAccess(orgId, "manage");
  const { programs, supporters } = await getDirectory(orgId);
  if (!programs.length || !supporters.length)
    return (
      <Panel title="Start with the people and program">
        <p>Add at least one program and one consenting supporter before recording an offer.</p>
        <Link
          href="/dashboard/alumni-network/directory"
          className="mt-4 inline-block text-teal-200 underline"
        >
          Set up the directory
        </Link>
      </Panel>
    );
  return (
    <Panel title="Add an opportunity">
      <NetworkForm action={createOpportunityAction} label="Save draft opportunity" openCreated>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Preferred program">
            <select name="programId" required className={inputClass}>
              <option value="">Select a program</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.sport}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Supporter or business">
            <select name="supporterId" required className={inputClass}>
              <option value="">Select a supporter</option>
              {supporters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.company ? " · " + s.company : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <OpportunityFields />
      </NetworkForm>
    </Panel>
  );
}
