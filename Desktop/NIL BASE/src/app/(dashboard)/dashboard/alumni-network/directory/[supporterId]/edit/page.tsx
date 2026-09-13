import Link from "next/link";
import { notFound } from "next/navigation";
import { NotFoundError } from "@/lib/errors";
import { requireActiveOrganization } from "@/modules/orgs";
import { requireNetworkAccess } from "@/modules/alumni-network/access";
import { getDirectory } from "@/modules/alumni-network/service";
import { getSupporter } from "@/modules/alumni-network/supporters";
import { updateSupporterAction } from "@/modules/alumni-network/actions";
import { NetworkForm } from "@/components/alumni-network/network-form";
import { SupporterFields } from "@/components/alumni-network/supporter-fields";
import { Panel } from "@/components/alumni-network/ui";
export default async function EditContactPage({
  params,
}: {
  params: Promise<{ supporterId: string }>;
}) {
  const { orgId } = await requireActiveOrganization();
  await requireNetworkAccess(orgId, "manage");
  const { supporterId } = await params;
  const [contact, directory] = await Promise.all([
    getSupporter(orgId, supporterId).catch((e: unknown) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    getDirectory(orgId),
  ]);
  return (
    <Panel title={"Edit " + contact.name}>
      <Link
        href="/dashboard/alumni-network/directory"
        className="mb-5 inline-block text-sm text-teal-200 underline"
      >
        Back to programs and supporters
      </Link>
      {contact.archivedAt ? (
        <p className="text-slate-300">This contact is archived. New coordination is unavailable.</p>
      ) : (
        <NetworkForm
          key={contact.version}
          action={updateSupporterAction}
          label="Save contact and preferences"
        >
          <input type="hidden" name="id" value={contact.id} />
          <input type="hidden" name="version" value={contact.version} />
          <SupporterFields programs={directory.programs} initial={contact} />
        </NetworkForm>
      )}
    </Panel>
  );
}
