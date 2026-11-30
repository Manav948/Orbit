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
    <Card className="p-3 bg-white/[0.02] border-white/[0.06] rounded-2xl space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-sky-300" />
          <span className="text-xs font-semibold text-white">{drive.name}</span>
        </div>
        <span className="text-[10px] text-neutral-400">
          {formatBytes(drive.free_bytes)} free
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-sky-400/80 transition-[width]"
          style={{ width: `${usedPercent}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-neutral-500">
        <span>{formatBytes(usedBytes)} used</span>
        <span>{formatBytes(drive.total_bytes)} total</span>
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

  return (
    <div className="w-full space-y-3.5 animate-in fade-in duration-150">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onBackToHome}
            className="mb-1 h-6 gap-1 px-1.5 text-[10px] text-neutral-400 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to Home
          </Button>
          <h2 className="text-sm font-semibold text-white">Storage Analyzer</h2>
          <p className="text-[11px] text-neutral-400">
            View drive capacity and inspect the largest files on C:.
          </p>
        </div>
        <Button
          type="button"
          size="xs"
          onClick={onAnalyze}
          disabled={isScanning}
          className="h-7 shrink-0 gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.06] px-2.5 text-xs text-neutral-200 hover:bg-white/[0.1]"
        >
          {isScanning ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {isScanning ? "Scanning C:..." : report ? "Scan again" : "Analyze C:"}
        </Button>
      </div>

      <Card className="p-3 bg-emerald-500/[0.04] border-emerald-500/15 rounded-2xl">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <p className="text-[10px] leading-relaxed text-neutral-300">
            Read-only scan: Orbit checks file and folder metadata only. It does not open file
            contents or delete anything. Large files are not automatically considered junk.
          </p>
        </div>
      </Card>

      <section className="space-y-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          Fixed drives
        </h3>
        {isLoadingDrives && drives.length === 0 ? (
          <p className="text-[10px] text-neutral-500">Reading drive space...</p>
        ) : (report?.drives ?? drives).length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {(report?.drives ?? drives).map((drive) => (
              <DriveCard key={drive.name} drive={drive} />
            ))}
          </div>
        ) : (
          <p className="text-[10px] text-neutral-500">Drive space is unavailable.</p>
        )}
      </section>

      {error && (
        <Card
          role="alert"
          className="p-2.5 bg-rose-500/[0.06] border-rose-500/20 rounded-xl text-[10px] text-rose-300"
        >
          {error}
        </Card>
      )}
      {driveError && (
        <Card
          role="alert"
          className="p-2.5 bg-rose-500/[0.06] border-rose-500/20 rounded-xl text-[10px] text-rose-300"
        >
          Could not read drive space: {driveError}
        </Card>
      )}

      {isScanning && (
        <p className="text-[10px] text-neutral-400" aria-live="polite">
          Scanning accessible C: paths. A full drive scan can take several minutes; inaccessible
          entries and links to other locations are skipped.
        </p>
      )}

      {report && !isScanning && (
        <>
          <Card className="p-3 bg-white/[0.02] border-white/[0.06] rounded-2xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-violet-300" />
                <span className="text-xs font-semibold text-white">C: scan summary</span>
              </div>
              <Badge
                variant="outline"
                className="border-white/[0.08] bg-white/[0.03] text-[9px] text-neutral-300"
              >
                {report.scanned_files.toLocaleString()} files
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <div className="rounded-lg bg-black/30 p-2">
                <span className="block text-neutral-500">File sizes scanned</span>
                <span className="font-medium text-neutral-200">
                  {formatBytes(report.scanned_bytes)}
                </span>
              </div>
              <div className="rounded-lg bg-black/30 p-2">
                <span className="block text-neutral-500">Browser profile data</span>
                <span className="font-medium text-violet-300">
                  {formatBytes(report.browser_profile_bytes)}
                </span>
              </div>
              <div className="rounded-lg bg-black/30 p-2">
                <span className="block text-neutral-500">Cache estimate</span>
                <span className="font-medium text-sky-300">
                  {formatBytes(report.browser_cache_bytes)}
                </span>
              </div>
            </div>
            <p className="text-[9px] leading-relaxed text-neutral-500">
              {report.skipped_entries.toLocaleString()} entries could not be inspected or were
              skipped (for example, protected or linked paths). Sizes are estimates based on
              file metadata and may differ from actual disk allocation.
            </p>
          </Card>

          <Card className="p-3 bg-white/[0.02] border-white/[0.06] rounded-2xl space-y-2">
            <div className="flex items-center gap-2">
              <Folder className="h-4 w-4 text-amber-300" />
              <span className="text-xs font-semibold text-white">Largest C: folders</span>
            </div>
            <div className="space-y-1">
              {report.large_folders.length > 0 ? (
                report.large_folders.slice(0, 10).map((folder) => (
                  <div
                    key={folder.path}
                    className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-2 py-1.5"
                  >
                    <span className="truncate font-mono text-[9px] text-neutral-300" title={folder.path}>
                      {folder.path}
                    </span>
                    <span className="shrink-0 text-[10px] text-neutral-400">
                      {formatBytes(folder.size_bytes)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-[10px] text-neutral-500">No folder sizes were collected.</p>
              )}
            </div>
            <p className="text-[9px] text-neutral-500">
              Folder results include nested paths; don’t add parent and child sizes together.
            </p>
          </Card>

          <Card className="p-3 bg-white/[0.02] border-white/[0.06] rounded-2xl space-y-2">
            <div className="flex items-center gap-2">
              <FileSearch className="h-4 w-4 text-sky-300" />
              <span className="text-xs font-semibold text-white">Largest individual files</span>
            </div>
            <div className="space-y-1">
              {report.large_files.length > 0 ? (
                report.large_files.slice(0, 15).map((file) => (
                  <div
                    key={file.path}
                    className="flex items-start justify-between gap-2 rounded-lg bg-black/20 px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[9px] text-neutral-300" title={file.path}>
                        {file.path}
                      </p>
                      <Badge
                        variant="outline"
                        className={`mt-1 border text-[8px] ${categoryClass(file)}`}
                      >
                        {categoryLabel(file)}
                      </Badge>
                    </div>
                    <span className="shrink-0 pt-0.5 text-[10px] text-neutral-400">
                      {formatBytes(file.size_bytes)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-[10px] text-neutral-500">No file sizes were collected.</p>
              )}
            </div>
          </Card>

          <Card className="p-2.5 bg-amber-500/[0.05] border-amber-500/15 rounded-xl">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <p className="text-[9px] leading-relaxed text-neutral-300">
                Browser profile data includes sensitive items like cookies and settings; keep it.
                Only known cache paths are estimated separately. “Windows-managed” files should
                not be deleted manually. This scan does not show what caused past growth.
              </p>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
