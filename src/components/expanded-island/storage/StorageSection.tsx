import { StorageAnalyzer } from "@/components/StorageAnalyzer";
import type { StorageScanReport } from "@/services/storageService";

interface StorageSectionProps {
  onBackToHome: () => void;
  onAnalyze: () => void;
  report: StorageScanReport | null;
  isScanning: boolean;
  error: string | null;
}

export function StorageSection({
  onBackToHome,
  onAnalyze,
  report,
  isScanning,
  error,
}: StorageSectionProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
      <StorageAnalyzer
        onBackToHome={onBackToHome}
        onAnalyze={onAnalyze}
        report={report}
        isScanning={isScanning}
        error={error}
      />
    </div>
  );
}

