import { ATHLETE_HOUZE_HOME_URL } from "@/lib/athlete-houze";

/** Ecosystem return link shared in name and placement with the other Athlete Houze apps. */
export function AthleteHouzeReturnBar() {
  return (
    <div className="border-b border-slate-800 bg-slate-950 px-4 sm:px-6">
      <a
        href={ATHLETE_HOUZE_HOME_URL}
        data-testid="athlete-houze-return-link"
        className="inline-flex min-h-9 items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        <span aria-hidden="true">←</span>
        Return to Athlete Houze
      </a>
    </div>
  );
}
