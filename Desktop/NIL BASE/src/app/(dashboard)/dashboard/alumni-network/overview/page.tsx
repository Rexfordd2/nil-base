import { requireActiveOrganization } from "@/modules/orgs";
import { canUseNetwork } from "@/modules/alumni-network/access";
import { getNetworkOverview } from "@/modules/alumni-network/overview";
import { OverviewView } from "@/components/alumni-network/overview-view";
export default async function NetworkOverviewPage() {
  const { orgId, role } = await requireActiveOrganization();
  const data = await getNetworkOverview(orgId);
  return <OverviewView data={data} canManage={canUseNetwork(role, "manage")} />;
}
