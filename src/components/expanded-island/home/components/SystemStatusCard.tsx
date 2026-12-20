import { isTauriEnvironment } from "@/services/tauriBridge";

export function SystemStatusCard() {
  return (
    <section className="flex items-center justify-between rounded-[6px] border border-border bg-card px-3 py-2.5 shadow-sm ring-1 ring-foreground/5">
      <div>
        <p className="text-[10px] font-medium text-card-foreground">Orbit is ready</p>
        <p className="mt-1 text-[9px] text-muted-foreground">
          {isTauriEnvironment()
            ? "Windows desktop runtime · Connected"
            : "Browser preview · Desktop runtime unavailable"}
        </p>
      </div>
      <span className="rounded-[4px] border border-border bg-secondary px-1.5 py-1 text-[8px] text-secondary-foreground">
        STATUS
      </span>
    </section>
  );
}

