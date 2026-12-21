import { CommunityCrowdStatus, UserTier } from "../types/place";

const REPORTS_KEY = "foottraffic_community_reports_v1";
const TIER_KEY = "foottraffic_user_tier_v1";
const USER_ID_KEY = "foottraffic_user_id_v1";

export interface CommunityReport {
  status: CommunityCrowdStatus;
  reportedAt: number;
  count: number;
}

export type CommunityReportsMap = Record<string, CommunityReport>;

export function loadCommunityReports(): CommunityReportsMap {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(REPORTS_KEY);
      if (raw) return JSON.parse(raw) as CommunityReportsMap;
    } catch {
      // ignore
    }
  }
  return {};
}

export function persistCommunityReports(map: CommunityReportsMap): void {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(REPORTS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
}

export function crowdStatusToLevel(status: CommunityCrowdStatus): number {
  switch (status) {
    case "low":
      return 22;
    case "moderate":
      return 48;
    case "busy":
      return 78;
  }
}

export function crowdLevelToCommunityStatus(level: number): CommunityCrowdStatus {
  if (level <= 35) return "low";
  if (level <= 62) return "moderate";
  return "busy";
}

export function getCommunityStatusMeta(status: CommunityCrowdStatus): {
  label: string;
  color: string;
  bg: string;
} {
  switch (status) {
    case "low":
      return { label: "Low", color: "#059669", bg: "#ecfdf5" };
    case "moderate":
      return { label: "Moderate", color: "#d97706", bg: "#fffbeb" };
    case "busy":
      return { label: "Busy", color: "#dc2626", bg: "#fef2f2" };
  }
}

export function loadUserTier(): UserTier {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const val = window.localStorage.getItem(TIER_KEY);
      if (val === "pro" || val === "free") return val;
    } catch {
      // ignore
    }
  }
  return "free";
}

export function persistUserTier(tier: UserTier): void {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(TIER_KEY, tier);
    } catch {
      // ignore
    }
  }
}

export function getOrCreateUserId(): string {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const existing = window.localStorage.getItem(USER_ID_KEY);
      if (existing) return existing;
      const created = `ft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(USER_ID_KEY, created);
      return created;
    } catch {
      // ignore
    }
  }
  return "ft-guest";
}
