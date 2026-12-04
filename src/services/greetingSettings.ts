export type GreetingPeriod = "morning" | "afternoon" | "evening";

export type GreetingScripts = Record<GreetingPeriod, string>;

export const DEFAULT_GREETING_SCRIPTS: GreetingScripts = {
  morning: "Good morning. How can I help you today?",
  afternoon: "Good afternoon. How can I help you today?",
  evening: "Good evening. How can I help you today?",
};

const SCRIPT_STORAGE_KEY = "orbit.greeting-scripts.v1";

export function getGreetingScripts(): GreetingScripts {
  try {
    const stored = JSON.parse(localStorage.getItem(SCRIPT_STORAGE_KEY) ?? "{}") as Partial<GreetingScripts>;
    return {
      morning: typeof stored.morning === "string" ? stored.morning : DEFAULT_GREETING_SCRIPTS.morning,
      afternoon: typeof stored.afternoon === "string" ? stored.afternoon : DEFAULT_GREETING_SCRIPTS.afternoon,
      evening: typeof stored.evening === "string" ? stored.evening : DEFAULT_GREETING_SCRIPTS.evening,
    };
  } catch (error) {
    console.warn("Could not read saved greeting scripts:", error);
    return DEFAULT_GREETING_SCRIPTS;
  }
}

export function saveGreetingScripts(scripts: GreetingScripts): void {
  localStorage.setItem(SCRIPT_STORAGE_KEY, JSON.stringify(scripts));
}

export function getGreetingPeriod(date = new Date()): GreetingPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

export function formatGreetingPeriod(period: GreetingPeriod): string {
  return period[0].toUpperCase() + period.slice(1);
}
