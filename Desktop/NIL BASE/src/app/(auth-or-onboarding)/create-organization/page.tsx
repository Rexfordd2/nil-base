/**
 * Create organization page — the form to create a new org and become its OWNER.
 */
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { createOrganizationAction } from "@/modules/orgs/actions";

export default async function CreateOrganizationPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return (
    <div className="rounded-lg border bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-xl font-semibold text-gray-900">
        Create an organization
      </h1>
      <p className="mb-6 text-sm text-gray-600">
        Your organization is the workspace for your team&apos;s NIL deals and
        athlete records.
      </p>

      <CreateOrgForm />
    </div>
  );
}

function CreateOrgForm() {
  async function handleCreate(formData: FormData) {
    "use server";
    const result = await createOrganizationAction(formData);
    if (result.data) {
      redirect("/dashboard");
    }
  }

  return (
    <form action={handleCreate} className="flex flex-col gap-4">
      <div>
        <label
          htmlFor="name"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Organization name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={100}
          placeholder="e.g. Apex Sports Management"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
        />
      </div>

      <div>
        <label
          htmlFor="type"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Organization type
        </label>
        <select
          id="type"
          name="type"
          required
          defaultValue=""
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
        >
          <option value="" disabled>
            Select type…
          </option>
          <option value="AGENCY">Agency</option>
          <option value="COLLECTIVE">Collective</option>
          <option value="LAW_FIRM">Law Firm</option>
          <option value="OPERATOR">Operator</option>
        </select>
      </div>

      <button
        type="submit"
        className="mt-2 rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
      >
        Create organization
      </button>
    </form>
  );
}
