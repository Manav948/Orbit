import { useEffect, useState } from "react";
import {
  ArrowLeft,
  AlertTriangle,
  FileSearch,
  Folder,
  HardDrive,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  storageService,
  type DriveUsage,
  type LargeFile,
  type StorageScanReport,
} from "../services/storageService";

interface StorageAnalyzerProps {
  onBackToHome: () => void;
  onAnalyze: () => void;
  report: StorageScanReport | null;
  isScanning: boolean;
  error: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}`;
}

function getErrorMessage(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "object" && cause !== null && "message" in cause) {
    return String(cause.message);
  }
  return String(cause);
}

function categoryLabel(file: LargeFile): string {
  if (file.category === "browser_cache") return "Browser cache";
  if (file.category === "browser_data") return "Browser data · keep";
  if (file.category === "windows_managed") return "Windows-managed";
  return "Review";
}

function categoryClass(file: LargeFile): string {
  if (file.category === "browser_cache") {
    return "bg-sky-500/10 border-sky-500/20 text-sky-300";
  }
  if (file.category === "browser_data") {
    return "bg-violet-500/10 border-violet-500/20 text-violet-300";
  }
  if (file.category === "windows_managed") {
    return "bg-amber-500/10 border-amber-500/20 text-amber-300";
  }
  return "bg-white/[0.04] border-white/[0.08] text-neutral-300";
}

function DriveCard({ drive }: { drive: DriveUsage }) {
  const usedBytes = Math.max(0, drive.total_bytes - drive.free_bytes);
  const usedPercent =
    drive.total_bytes > 0 ? Math.min(100, (usedBytes / drive.total_bytes) * 100) : 0;

  return (
    <Card className="group min-w-0 gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/[0.16] hover:bg-white/[0.05] hover:shadow-lg">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "rgb(var(--selected-accent, 14 165 233) / 0.12)" }}
          >
            <HardDrive aria-hidden="true" className="h-4 w-4 text-sky-300" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white" title={drive.name}>
              {drive.name}
            </p>
            <p className="text-[10px] text-neutral-500">
              {Math.round(usedPercent)}% used
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs font-semibold tabular-nums text-neutral-200">
            {formatBytes(drive.free_bytes)}
          </p>
          <p className="text-[10px] text-neutral-500">available</p>
        </div>
      </div>
      <div
        aria-label={`${drive.name}: ${Math.round(usedPercent)}% used`}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(usedPercent)}
        aria-valuetext={`${formatBytes(usedBytes)} used, ${formatBytes(drive.free_bytes)} available of ${formatBytes(drive.total_bytes)}`}
        role="progressbar"
        className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.08] ring-1 ring-white/[0.05]"
        style={{ backgroundColor: "rgb(var(--selected-accent, 14 165 233) / 0.10)" }}
      >
        <div
          className="h-full rounded-full transition-all duration-700 ease-out group-hover:brightness-125 group-hover:saturate-150"
          style={{
            width: `${usedPercent}%`,
            backgroundImage:
              "linear-gradient(90deg, rgb(var(--selected-accent, 14 165 233) / 0.72), var(--accent-text, #38bdf8) 58%, rgb(var(--selected-accent, 14 165 233) / 0.95))",
            boxShadow: "0 0 12px rgb(var(--selected-accent, 14 165 233) / 0.35)",
          }}
        />
      </div>
      <div className="flex justify-between gap-2 text-[10px] text-neutral-500">
        <span className="truncate">{formatBytes(usedBytes)} used</span>
        <span className="shrink-0">{formatBytes(drive.total_bytes)} total</span>
      </div>
    </Card>
  );
}

export function StorageAnalyzer({
  onBackToHome,
  onAnalyze,
  report,
  isScanning,
  error,
}: StorageAnalyzerProps) {
  const [drives, setDrives] = useState<DriveUsage[]>([]);
  const [isLoadingDrives, setIsLoadingDrives] = useState(true);
  const [driveError, setDriveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    storageService
      .getDriveUsage()
      .then((result) => {
        if (active) setDrives(result);
      })
      .catch((cause: unknown) => {
        if (active) setDriveError(getErrorMessage(cause));
      })
      .finally(() => {
        if (active) setIsLoadingDrives(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleDrives = report?.drives ?? drives;

  return (
    <div className="w-full space-y-4 pb-2 animate-in fade-in duration-150">
      <header className="space-y-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onBackToHome}
          className="-ml-2 h-7 gap-1.5 px-2 text-xs text-neutral-400 hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Home
        </Button>
        <div>
          <h2 className="text-base font-semibold tracking-tight text-white">Storage analyzer</h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-400">
            See drive capacity and find what is using space on C:.
          </p>
        </div>
      </header>

      <Card
        className="gap-3 overflow-hidden rounded-2xl border bg-white/[0.03] p-4 ring-0"
        style={{
          borderColor: "rgb(var(--selected-accent, 14 165 233) / 0.22)",
          backgroundImage:
            "linear-gradient(125deg, rgb(var(--selected-accent, 14 165 233) / 0.14), rgb(255 255 255 / 0.025) 55%, rgb(var(--selected-accent, 14 165 233) / 0.06))",
        }}
      >
        <div className="flex items-start gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: "rgb(var(--selected-accent, 14 165 233) / 0.14)" }}
          >
            <ShieldCheck aria-hidden="true" className="h-5 w-5 text-emerald-300" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-white">A safe, read-only overview</h3>
            <p className="mt-1 text-xs leading-relaxed text-neutral-300">
              Orbit checks file metadata only. It won’t open or delete files, and a large file
              isn’t automatically junk.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={onAnalyze}
          disabled={isScanning}
          className="h-9 w-full gap-2 rounded-xl bg-sky-400 text-xs font-semibold text-slate-950 hover:bg-sky-300 focus-visible:ring-sky-300/50"
        >
          {isScanning ? (
            <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
          )}
          {isScanning ? "Scanning C: drive…" : report ? "Scan C: again" : "Analyze C: drive"}
        </Button>
      </Card>

      <section className="space-y-2.5" aria-labelledby="drive-capacity-heading">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 id="drive-capacity-heading" className="text-sm font-semibold text-white">
              Drive capacity
            </h3>
            <p className="mt-0.5 text-[11px] text-neutral-500">Space available on fixed drives</p>
          </div>
          {isLoadingDrives && (
            <LoaderCircle
              aria-label="Loading drive capacity"
              className="mb-0.5 h-4 w-4 animate-spin text-neutral-500"
            />
          )}
        </div>
        {visibleDrives.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            {visibleDrives.map((drive) => (
              <DriveCard key={drive.name} drive={drive} />
            ))}
          </div>
        ) : isLoadingDrives ? (
          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2" aria-hidden="true">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="h-[104px] animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]"
              />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3 text-xs text-neutral-400">
            Drive capacity is unavailable.
          </p>
        )}
      </section>

      {(error || driveError) && (
        <Card
          role="alert"
          className="gap-1 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-xs text-rose-200 ring-0"
        >
          {error && <p>{error}</p>}
          {driveError && <p>Could not read drive capacity: {driveError}</p>}
        </Card>
      )}

      {isScanning && (
        <div
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-sky-400/15 bg-sky-400/[0.05] p-3"
        >
          <LoaderCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-300" />
          <p className="text-xs leading-relaxed text-neutral-300">
            Scanning accessible paths on C:. A full scan can take several minutes. Protected
            entries and links to other locations are skipped.
          </p>
        </div>
      )}

      {report && !isScanning && (
        <>
          <Card className="gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-400/10">
                <FileSearch aria-hidden="true" className="h-4 w-4 text-violet-300" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white">Scan summary</h3>
                <p className="text-[11px] text-neutral-500">C: drive · file metadata checked</p>
              </div>
              <Badge
                variant="outline"
                className="ml-auto shrink-0 border-white/[0.10] bg-white/[0.04] px-2 py-1 text-[10px] text-neutral-300"
              >
                {report.scanned_files.toLocaleString()} files
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-xl bg-black/20 p-2.5">
                <span className="block text-[10px] leading-snug text-neutral-500">Scanned size</span>
                <span className="mt-1 block truncate text-xs font-semibold tabular-nums text-neutral-200">
                  {formatBytes(report.scanned_bytes)}
                </span>
              </div>
              <div className="min-w-0 rounded-xl bg-black/20 p-2.5">
                <span className="block text-[10px] leading-snug text-neutral-500">Browser data</span>
                <span className="mt-1 block truncate text-xs font-semibold tabular-nums text-violet-300">
                  {formatBytes(report.browser_profile_bytes)}
                </span>
              </div>
              <div className="min-w-0 rounded-xl bg-black/20 p-2.5">
                <span className="block text-[10px] leading-snug text-neutral-500">Cache estimate</span>
                <span className="mt-1 block truncate text-xs font-semibold tabular-nums text-sky-300">
                  {formatBytes(report.browser_cache_bytes)}
                </span>
              </div>
            </div>
            <p className="text-[10px] leading-relaxed text-neutral-500">
              {report.skipped_entries.toLocaleString()} entries were skipped or inaccessible.
              File-size estimates may differ from actual disk allocation.
            </p>
          </Card>

          <Card className="gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/10">
                <Folder aria-hidden="true" className="h-4 w-4 text-amber-300" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Largest folders</h3>
                <p className="text-[11px] text-neutral-500">Top 10 by estimated size</p>
              </div>
            </div>
            <div className="space-y-1.5">
              {report.large_folders.length > 0 ? (
                report.large_folders.slice(0, 10).map((folder) => (
                  <div
                    key={folder.path}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-black/20 px-2.5 py-2"
                  >
                    <span
                      className="min-w-0 truncate font-mono text-[10px] text-neutral-300"
                      title={folder.path}
                    >
                      {folder.path}
                    </span>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-neutral-200">
                      {formatBytes(folder.size_bytes)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="rounded-xl bg-black/20 px-3 py-3 text-xs text-neutral-500">
                  No folder sizes were collected.
                </p>
              )}
            </div>
            <p className="text-[10px] leading-relaxed text-neutral-500">
              Folder results include nested paths; don’t add parent and child sizes together.
            </p>
          </Card>

          <Card className="gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400/10">
                <FileSearch aria-hidden="true" className="h-4 w-4 text-sky-300" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Largest files</h3>
                <p className="text-[11px] text-neutral-500">Top 15 individual files</p>
              </div>
            </div>
            <div className="space-y-1.5">
              {report.large_files.length > 0 ? (
                report.large_files.slice(0, 15).map((file) => (
                  <div
                    key={file.path}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-black/20 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <p
                        className="truncate font-mono text-[10px] text-neutral-300"
                        title={file.path}
                      >
                        {file.path}
                      </p>
                      <Badge
                        variant="outline"
                        className={`mt-1.5 border px-1.5 py-0.5 text-[9px] ${categoryClass(file)}`}
                      >
                        {categoryLabel(file)}
                      </Badge>
                    </div>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-neutral-200">
                      {formatBytes(file.size_bytes)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="rounded-xl bg-black/20 px-3 py-3 text-xs text-neutral-500">
                  No file sizes were collected.
                </p>
              )}
            </div>
          </Card>

          <Card className="gap-2 rounded-xl border border-amber-400/15 bg-amber-500/[0.05] p-3 ring-0">
            <div className="flex items-start gap-2.5">
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <h3 className="text-xs font-semibold text-amber-100">Review before removing anything</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-neutral-300">
                  Browser profile data can include cookies and settings. Keep it. Don’t manually
                  delete Windows-managed files. This scan can’t identify what caused past drive growth.
                </p>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
