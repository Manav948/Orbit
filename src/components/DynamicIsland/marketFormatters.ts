export type DateFilter = "all" | "today" | "24h" | "7d";

interface IndianMarketStatus {
  isOpen: boolean;
  message: string;
}

const INDIA_TIME_ZONE = "Asia/Kolkata";

const INDIAN_MARKET_HOLIDAYS: Record<string, string> = {
  "2026-01-26": "Republic Day",
  "2026-03-04": "Holi",
  "2026-03-26": "Ram Navami",
  "2026-03-31": "Mahavir Jayanti",
  "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. B. R. Ambedkar Jayanti",
  "2026-05-01": "Maharashtra Day",
  "2026-05-27": "Bakri Id",
  "2026-06-26": "Muharram",
  "2026-09-14": "Ganesh Chaturthi",
  "2026-10-02": "Gandhi Jayanti",
  "2026-10-20": "Dussehra",
  "2026-11-10": "Diwali-Balipratipada",
  "2026-11-24": "Guru Nanak Jayanti",
  "2026-12-25": "Christmas",
};

const RECURRING_INDIAN_MARKET_HOLIDAYS: Record<string, string> = {
  "01-26": "Republic Day",
  "05-01": "Maharashtra Day",
  "08-15": "Independence Day",
  "10-02": "Gandhi Jayanti",
  "12-25": "Christmas",
};

function getIndianMarketHolidayName(dateKey: string): string | undefined {
  return INDIAN_MARKET_HOLIDAYS[dateKey] ?? RECURRING_INDIAN_MARKET_HOLIDAYS[dateKey.slice(5)];
}

function getIndianDateParts(date: Date) {
  return new Map(
    new Intl.DateTimeFormat("en-IN", {
      timeZone: INDIA_TIME_ZONE,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
}

export function getIndianMarketStatus(date = new Date()): IndianMarketStatus {
  const parts = getIndianDateParts(date);
  const todayKey = `${parts.get("year")}-${parts.get("month")}-${parts.get("day")}`;
  const weekday = parts.get("weekday") ?? "";
  const minutes = Number(parts.get("hour")) * 60 + Number(parts.get("minute"));
  const holidayName = getIndianMarketHolidayName(todayKey);
  const isWeekday = weekday !== "Sat" && weekday !== "Sun";

  if (!holidayName && isWeekday && minutes >= 9 * 60 + 15 && minutes < 15 * 60 + 30) {
    return { isOpen: true, message: "Market open · quotes refresh every 30 sec" };
  }

  let nextSessionOffset = holidayName || !isWeekday || minutes >= 15 * 60 + 30 ? 1 : 0;
  let nextSession: { key: string; weekday: string } | undefined;
  while (nextSessionOffset <= 14) {
    const candidate = new Date(Date.UTC(
      Number(parts.get("year")),
      Number(parts.get("month")) - 1,
      Number(parts.get("day")) + nextSessionOffset,
    ));
    const candidateParts = getIndianDateParts(candidate);
    const candidateKey = `${candidateParts.get("year")}-${candidateParts.get("month")}-${candidateParts.get("day")}`;
    const candidateWeekday = candidateParts.get("weekday") ?? "";
    if (candidateWeekday !== "Sat" && candidateWeekday !== "Sun" && !getIndianMarketHolidayName(candidateKey)) {
      nextSession = { key: candidateKey, weekday: candidateWeekday };
      break;
    }
    nextSessionOffset += 1;
  }

  let nextSessionLabel = "the next trading day";
  if (nextSession) {
    if (nextSessionOffset === 0) nextSessionLabel = "today";
    else if (nextSessionOffset === 1) nextSessionLabel = "tomorrow";
    else {
      const [year, month, day] = nextSession.key.split("-").map(Number);
      nextSessionLabel = new Intl.DateTimeFormat("en-IN", {
        timeZone: INDIA_TIME_ZONE,
        weekday: "long",
        month: "short",
        day: "numeric",
      }).format(new Date(Date.UTC(year, month - 1, day, 12)));
    }
  }

  const nextOpen = `Next session ${nextSessionLabel} at 9:15 AM IST.`;
  if (holidayName) return { isOpen: false, message: `Today is ${holidayName}; the market is closed. ${nextOpen}` };
  if (!isWeekday) {
    return { isOpen: false, message: `Market closed today (${weekday === "Sat" ? "Saturday" : "Sunday"}). ${nextOpen}` };
  }
  if (minutes < 9 * 60 + 15) return { isOpen: false, message: "Market opens today at 9:15 AM IST." };
  return { isOpen: false, message: `Market closed for today. ${nextOpen}` };
}

export function formatCurrencyValue(value: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatIndexValue(value: number): string {
  return new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export function formatIndianMarketTime(timestamp: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(timestamp ? new Date(timestamp) : new Date());
}

export function isWithinDateFilter(dateStr: string | null, filter: DateFilter): boolean {
  if (filter === "all" || !dateStr) return true;
  const articleDate = new Date(dateStr).getTime();
  const now = Date.now();
  if (filter === "today") {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return articleDate >= startOfDay.getTime();
  }
  if (filter === "24h") return now - articleDate <= 86_400_000;
  if (filter === "7d") return now - articleDate <= 7 * 86_400_000;
  return true;
}

export function getImportanceBadge(title: string, publisher: string | null | undefined) {
  const lowerTitle = title.toLowerCase();
  const majorPublishers = ["reuters", "bbc", "ap", "associated press", "bloomberg", "wsj", "ft"];
  const isBreaking = ["breaking", "urgent", "alert", "crisis", "emergency"].some((word) => lowerTitle.includes(word));
  const isTop = !isBreaking && majorPublishers.some((publisherName) => (publisher || "").toLowerCase().includes(publisherName));
  if (isBreaking) return { label: "Breaking", cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" };
  if (isTop) return { label: "Top Source", cls: "bg-sky-400/15 text-sky-300 border-sky-400/30" };
  return { label: "Dispatch", cls: "bg-white/[0.04] text-neutral-400 border-white/[0.08]" };
}
