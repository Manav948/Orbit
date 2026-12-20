import { AlertTriangle, CheckCircle2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StorageScanNotice } from "../shared";

interface StorageScanToastsProps {
  notice: StorageScanNotice | null;
  isScanning: boolean;
  onStorageView: boolean;
  onViewStorage: () => void;
  onDismissNotice: () => void;
}

export function StorageScanToasts({
  notice,
  isScanning,
  onStorageView,
  onViewStorage,
  onDismissNotice,
}: StorageScanToastsProps) {
  return (
    <>
      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          aria-live={notice.kind === "error" ? "assertive" : "polite"}
          className={`absolute bottom-12 right-3 z-50 flex max-w-[390px] items-center gap-2 rounded-xl border px-3 py-2 shadow-lg backdrop-blur ${
            notice.kind === "error"
              ? "border-rose-500/30 bg-rose-950/95 text-rose-200"
              : "border-emerald-500/25 bg-neutral-950/95 text-neutral-100"
          }`}
        >
          {notice.kind === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          )}
          <span className="min-w-0 flex-1 truncate text-[10px]">{notice.message}</span>
          {notice.kind === "success" && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                onViewStorage();
                onDismissNotice();
              }}
              className="h-6 shrink-0 px-1.5 text-[9px] text-emerald-200 hover:bg-white/[0.08]"
            >
              View
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss storage scan notice"
            onClick={onDismissNotice}
            className="shrink-0 text-neutral-400 hover:text-white"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {isScanning && !onStorageView && !notice && (
        <div
          role="status"
          aria-live="polite"
          className="absolute bottom-12 right-3 z-50 flex max-w-[340px] items-center gap-2 rounded-xl border border-sky-500/25 bg-neutral-950/95 px-3 py-2 text-neutral-100 shadow-lg backdrop-blur"
        >
          <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-sky-300" />
          <span className="flex-1 text-[10px]">Storage scan running in the background</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onViewStorage}
            className="h-6 shrink-0 px-1.5 text-[9px] text-sky-200 hover:bg-white/[0.08]"
          >
            View
          </Button>
        </div>
      )}
    </>
  );
}

