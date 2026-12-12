type AnalyticsPreference = "enabled" | "disabled";

const cookieName = "analytics_preference";
const legacyKey = "umami.disabled";
const productionOrigin = "https://ahammednibras.com";

function readSharedPreference() {
  return document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}

export function getAnalyticsPreference(): AnalyticsPreference {
  const legacyExclusion = window.localStorage.getItem(legacyKey);
  const shared = readSharedPreference();
  if (shared !== undefined) {
    return shared === "enabled" ? "enabled" : "disabled";
  }
  return legacyExclusion === null ? "enabled" : "disabled";
}

export function allowsAnalytics(): boolean {
  try {
    return getAnalyticsPreference() === "enabled";
  } catch {
    return false;
  }
}

function writeSharedPreference(preference: AnalyticsPreference): void {
  document.cookie =
    `${cookieName}=${preference}; Domain=ahammednibras.com; Path=/; ` +
    "Max-Age=15552000; Secure; SameSite=Lax";
  if (readSharedPreference() !== preference) {
    throw new Error("The browser did not save the analytics preference.");
  }
}

export function migrateLegacyAnalyticsPreference(): void {
  if (window.location.origin !== productionOrigin) return;
  if (window.localStorage.getItem(legacyKey) === null) return;

  const shared = readSharedPreference();
  if (shared === undefined) {
    writeSharedPreference("disabled");
  } else if (shared !== "enabled" && shared !== "disabled") {
    // An invalid shared value remains excluded and does not erase old state.
    return;
  }
  window.localStorage.removeItem(legacyKey);
}

export function setAnalyticsPreference(preference: AnalyticsPreference): void {
  if (window.location.origin !== productionOrigin) {
    // Preserve origin-only preferences for development and preview UI checks.
    if (preference === "disabled") window.localStorage.setItem(legacyKey, "1");
    else window.localStorage.removeItem(legacyKey);
    return;
  }

  writeSharedPreference(preference);
  window.localStorage.removeItem(legacyKey);
}
