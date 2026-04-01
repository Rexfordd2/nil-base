import { salesStyles } from "@/components/sales/styles";

const trustItems = [
  "Long-form breakdowns",
  "Deal teardowns",
  "Operator guides",
  "Office hours",
  "Live workflow reviews",
];

export function TrustContentSection() {
  return (
    <section
      id="trust"
      className={`${salesStyles.panel} relative overflow-hidden`}
      aria-labelledby="trust-title"
    >
      <div className="pointer-events-none absolute right-0 top-0 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="relative max-w-4xl space-y-3 sm:space-y-4">
        <p className={salesStyles.kicker}>Content and trust</p>
        <h2 id="trust-title" className={salesStyles.title}>
          Educate buyers. Do not entertain the wrong audience.
        </h2>
        <p className={salesStyles.body}>
          NIL Base wins serious operators through clarity and proof, not broad athlete attention.
          The signal is practical operating intelligence for teams who care about documented
          readiness and speed under pressure.
        </p>

        <ul className="grid gap-2.5 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-label="Trust channels">
          {trustItems.map((item) => (
            <li
              key={item}
              className="rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-slate-200"
            >
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
