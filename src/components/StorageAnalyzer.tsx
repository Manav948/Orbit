import { useEffect, useState } from "react";
import {
  ArrowLeft,
  AlertTriangle,
  FileSearch,
  Folder,
  HardDrive,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import UsageMeter from "./arc/usage-meter/usage-meter";
import styles from "./storage-analyzer.module.css";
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
  const bytesPerUnit = drive.total_bytes >= 1024 ** 4 ? 1024 ** 4 : 1024 ** 3;
  const unit = bytesPerUnit === 1024 ** 4 ? "TB" : "GB";
  const driveLetter = drive.name.match(/[a-z]:/i)?.[0] ?? drive.name;
  const isSystemDrive = driveLetter.toUpperCase() === "C:";

  return (
    <Card className={`group ${styles.glassCard} min-w-0 gap-2 rounded-xl border border-white/[0.06] bg-transparent px-3 py-3 ring-0 transition-colors duration-200 hover:border-white/[0.10]`}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center text-neutral-400">
            <HardDrive aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white" title={drive.name}>{driveLetter} drive</p>
            <p className="text-[11px] text-neutral-500">{isSystemDrive ? "Windows system" : "Fixed storage"}</p>
          </div>
        </div>
        <span className="shrink-0 text-[10px] tabular-nums text-neutral-500">
          {formatBytes(drive.total_bytes)} total
        </span>
      </div>
      {drive.total_bytes > 0 ? (
        <UsageMeter
          label="Space used"
          segments={[{ id: "used", label: "Used", value: usedBytes / bytesPerUnit }]}
          limit={drive.total_bytes / bytesPerUnit}
          unit={unit}
          decimals={1}
          compact
        />
      ) : (
        <p className="rounded-xl bg-white/[0.03] px-3 py-4 text-center text-xs text-neutral-500">
          Capacity details are unavailable for this drive.
        </p>
      )}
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
    <div className={`${styles.page} w-full space-y-4 pb-2 animate-in fade-in duration-150`}>
      <header className="space-y-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onBackToHome}
          className="-ml-2 mb-1 h-6 gap-1.5 px-2 text-[11px] text-neutral-400 hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Home
        </Button>
        <h2 className="text-lg font-semibold tracking-tight text-white">Storage</h2>
        <p className="text-xs leading-relaxed text-neutral-400">
          Monitor drive capacity and inspect large files on C:.
        </p>
      </header>

      <section className="space-y-3" aria-labelledby="drive-capacity-heading">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="drive-capacity-heading" className="text-sm font-semibold text-white">
              Drive capacity
            </h3>
            <p className="mt-0.5 text-[11px] text-neutral-500">
              {visibleDrives.length ? `${visibleDrives.length} fixed ${visibleDrives.length === 1 ? "drive" : "drives"}` : "Local fixed storage"}
            </p>
          </div>
          <Button
            type="button"
            size="xs"
            onClick={onAnalyze}
            disabled={isScanning}
            className="h-8 shrink-0 gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-2.5 text-[11px] font-medium text-neutral-200 shadow-sm hover:bg-white/[0.1] dark:border-white dark:bg-white dark:text-black dark:hover:bg-neutral-200"
          >
            {isScanning ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}
            {isScanning ? "Scanning C:" : report ? "Scan again" : "Analyze C:"}
          </Button>
        </div>
        {visibleDrives.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 min-[540px]:grid-cols-2">
            {visibleDrives.map((drive) => (
              <DriveCard key={drive.name} drive={drive} />
            ))}
          </div>
        ) : isLoadingDrives ? (
          <div className="grid grid-cols-1 gap-2.5 min-[540px]:grid-cols-2" aria-hidden="true">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="h-[224px] animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]"
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-6 text-center text-xs text-neutral-400">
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
          <Card className={`${styles.glassCard} gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0`}>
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
              <div className={`${styles.glassInset} min-w-0 rounded-xl p-2.5`}>
                <span className="block text-[10px] leading-snug text-neutral-500">Scanned size</span>
                <span className="mt-1 block truncate text-xs font-semibold tabular-nums text-neutral-200">
                  {formatBytes(report.scanned_bytes)}
                </span>
              </div>
              <div className={`${styles.glassInset} min-w-0 rounded-xl p-2.5`}>
                <span className="block text-[10px] leading-snug text-neutral-500">Browser data</span>
                <span className="mt-1 block truncate text-xs font-semibold tabular-nums text-violet-300">
                  {formatBytes(report.browser_profile_bytes)}
                </span>
              </div>
              <div className={`${styles.glassInset} min-w-0 rounded-xl p-2.5`}>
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

          <Card className={`${styles.glassCard} gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0`}>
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
                    className={`${styles.glassInset} flex min-w-0 items-center justify-between gap-3 rounded-xl px-2.5 py-2`}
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

          <Card className={`${styles.glassCard} gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 ring-0`}>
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
                    className={`${styles.glassInset} flex min-w-0 items-center justify-between gap-3 rounded-xl px-2.5 py-2`}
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

          <Card className={`${styles.glassCard} ${styles.glassWarning} gap-2 rounded-xl border border-amber-400/15 bg-amber-500/[0.05] p-3 ring-0`}>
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
