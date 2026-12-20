import { Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

interface IslandStatusBannersProps {
  automaticNewsSyncError: string | null;
  showAutomaticError: boolean;
  syncStatus: string | null;
  syncError: string | null;
  onDismissStatus: () => void;
  onDismissError: () => void;
}

export function IslandStatusBanners({
  automaticNewsSyncError,
  showAutomaticError,
  syncStatus,
  syncError,
  onDismissStatus,
  onDismissError,
}: IslandStatusBannersProps) {
  return (
    <>
      {automaticNewsSyncError && showAutomaticError && (
        <div
          role="alert"
          className="shrink-0 rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-1.5 text-[9px] text-amber-200"
        >
          News refresh completed with feed errors. Cached news is still available. {automaticNewsSyncError}
        </div>
      )}

      {syncStatus && (
        <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 flex items-center justify-between shrink-0">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {syncStatus}
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onDismissStatus}
            className="h-4 px-1 text-[9px] text-emerald-400"
          >
            ✕
          </Button>
        </div>
      )}

      {syncError && (
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 flex items-center justify-between shrink-0">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-amber-400" />
            {syncError}
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onDismissError}
            className="h-4 px-1 text-[9px] text-amber-400"
          >
            ✕
          </Button>
        </div>
      )}
    </>
  );
}

