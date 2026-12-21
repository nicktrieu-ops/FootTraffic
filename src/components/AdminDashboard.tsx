import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

const FUNCTIONS_BASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL?.replace(/\/$/, "") ?? "";
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

interface CrmUser {
  id: string;
  external_user_id: string;
  email: string;
  platform: "ios" | "android" | "web";
  city: string;
  tier: "free" | "pro_monthly" | "pro_annual";
  is_flagged: boolean;
  pro_trial_expires_at?: string | null;
  monthly_live_checks_used: number;
  total_api_cost_usd: number;
  crowd_reports_count: number;
  acquisition_source: string;
  last_active_at: string;
}

interface AdminKpis {
  totalUsers: number;
  activeProSubscribers: number;
  proMonthlyCount: number;
  proAnnualCount: number;
  mrrUsd: number;
  totalApiSpendMtd: number;
  cacheHitRatePct: number;
  netMarginUsd: number;
  totalApiRequestsMtd: number;
}

interface AdminDashboardProps {
  onBackToMap: () => void;
}

const DEMO_CRM_USERS: CrmUser[] = [
  {
    id: "u-1",
    external_user_id: "ft-hcmc-001",
    email: "linh.nguyen@saigon.vn",
    platform: "ios",
    city: "Ho Chi Minh City",
    tier: "pro_annual",
    is_flagged: false,
    monthly_live_checks_used: 42,
    total_api_cost_usd: 0.378,
    crowd_reports_count: 19,
    acquisition_source: "tiktok",
    last_active_at: new Date(Date.now() - 8 * 60000).toISOString(),
  },
  {
    id: "u-2",
    external_user_id: "ft-van-002",
    email: "alex.chen@burnaby.ca",
    platform: "ios",
    city: "Burnaby",
    tier: "pro_monthly",
    is_flagged: false,
    monthly_live_checks_used: 118,
    total_api_cost_usd: 1.062,
    crowd_reports_count: 11,
    acquisition_source: "reddit",
    last_active_at: new Date(Date.now() - 22 * 60000).toISOString(),
  },
  {
    id: "u-3",
    external_user_id: "ft-sf-003",
    email: "maya.patel@sf.io",
    platform: "web",
    city: "San Francisco",
    tier: "pro_annual",
    is_flagged: false,
    monthly_live_checks_used: 34,
    total_api_cost_usd: 0.306,
    crowd_reports_count: 27,
    acquisition_source: "organic",
    last_active_at: new Date(Date.now() - 45 * 60000).toISOString(),
  },
  {
    id: "u-4",
    external_user_id: "ft-nyc-004",
    email: "scraper.bot99@temp.net",
    platform: "web",
    city: "New York",
    tier: "pro_monthly",
    is_flagged: true,
    monthly_live_checks_used: 149,
    total_api_cost_usd: 1.341,
    crowd_reports_count: 0,
    acquisition_source: "reddit",
    last_active_at: new Date(Date.now() - 5 * 60000).toISOString(),
  },
  {
    id: "u-5",
    external_user_id: "ft-tok-005",
    email: "kenji.sato@tokyo.jp",
    platform: "android",
    city: "Tokyo",
    tier: "free",
    is_flagged: false,
    monthly_live_checks_used: 4,
    total_api_cost_usd: 0.036,
    crowd_reports_count: 14,
    acquisition_source: "tiktok",
    last_active_at: new Date(Date.now() - 90 * 60000).toISOString(),
  },
  {
    id: "u-6",
    external_user_id: "ft-hcmc-006",
    email: "minh.tran@hcm.vn",
    platform: "android",
    city: "Ho Chi Minh City",
    tier: "pro_monthly",
    is_flagged: false,
    monthly_live_checks_used: 61,
    total_api_cost_usd: 0.549,
    crowd_reports_count: 8,
    acquisition_source: "tiktok",
    last_active_at: new Date(Date.now() - 12 * 60000).toISOString(),
  },
  {
    id: "u-7",
    external_user_id: "ft-sg-007",
    email: "chloe.tan@sg.co",
    platform: "ios",
    city: "Singapore",
    tier: "pro_annual",
    is_flagged: false,
    monthly_live_checks_used: 29,
    total_api_cost_usd: 0.261,
    crowd_reports_count: 22,
    acquisition_source: "organic",
    last_active_at: new Date(Date.now() - 35 * 60000).toISOString(),
  },
  {
    id: "u-8",
    external_user_id: "ft-ldn-008",
    email: "oliver.smith@london.uk",
    platform: "ios",
    city: "London",
    tier: "free",
    is_flagged: false,
    monthly_live_checks_used: 2,
    total_api_cost_usd: 0.018,
    crowd_reports_count: 5,
    acquisition_source: "reddit",
    last_active_at: new Date(Date.now() - 140 * 60000).toISOString(),
  },
  {
    id: "u-9",
    external_user_id: "ft-sea-009",
    email: "hannah.lee@seattle.org",
    platform: "android",
    city: "Seattle",
    tier: "pro_monthly",
    is_flagged: false,
    monthly_live_checks_used: 77,
    total_api_cost_usd: 0.693,
    crowd_reports_count: 9,
    acquisition_source: "tiktok",
    last_active_at: new Date(Date.now() - 62 * 60000).toISOString(),
  },
  {
    id: "u-10",
    external_user_id: "ft-tor-010",
    email: "david.kim@toronto.ca",
    platform: "web",
    city: "Toronto",
    tier: "free",
    is_flagged: false,
    monthly_live_checks_used: 1,
    total_api_cost_usd: 0.009,
    crowd_reports_count: 3,
    acquisition_source: "organic",
    last_active_at: new Date(Date.now() - 210 * 60000).toISOString(),
  },
  {
    id: "u-11",
    external_user_id: "ft-la-011",
    email: "sofia.garcia@la.us",
    platform: "ios",
    city: "Los Angeles",
    tier: "pro_annual",
    is_flagged: false,
    monthly_live_checks_used: 53,
    total_api_cost_usd: 0.477,
    crowd_reports_count: 16,
    acquisition_source: "tiktok",
    last_active_at: new Date(Date.now() - 18 * 60000).toISOString(),
  },
  {
    id: "u-12",
    external_user_id: "ft-par-012",
    email: "lucas.moreau@paris.fr",
    platform: "ios",
    city: "Paris",
    tier: "free",
    is_flagged: false,
    monthly_live_checks_used: 3,
    total_api_cost_usd: 0.027,
    crowd_reports_count: 7,
    acquisition_source: "organic",
    last_active_at: new Date(Date.now() - 180 * 60000).toISOString(),
  },
];

function computeKpisFromUsers(
  users: CrmUser[],
  cacheHitRatePct = 82.4
): AdminKpis {
  const proMonthlyCount = users.filter((u) => u.tier === "pro_monthly").length;
  const proAnnualCount = users.filter((u) => u.tier === "pro_annual").length;
  const activeProSubscribers = proMonthlyCount + proAnnualCount;
  const mrrUsd = Number(
    (proMonthlyCount * 2.99 + proAnnualCount * (19.99 / 12)).toFixed(2)
  );
  const totalApiSpendMtd = Number(
    users.reduce((sum, u) => sum + Number(u.total_api_cost_usd || 0), 0).toFixed(2)
  );
  const netMarginUsd = Number((mrrUsd - totalApiSpendMtd).toFixed(2));
  return {
    totalUsers: users.length,
    activeProSubscribers,
    proMonthlyCount,
    proAnnualCount,
    mrrUsd,
    totalApiSpendMtd,
    cacheHitRatePct,
    netMarginUsd,
    totalApiRequestsMtd: users.reduce(
      (s, u) => s + u.monthly_live_checks_used,
      0
    ),
  };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBackToMap,
}) => {
  const [authorized, setAuthorized] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [users, setUsers] = useState<CrmUser[]>(DEMO_CRM_USERS);
  const [liveKpis, setLiveKpis] = useState<AdminKpis | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<
    "all" | "free" | "pro" | "flagged"
  >("all");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"usage" | "cost" | "recent">("usage");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const fetchLiveAdminData = async (secret: string) => {
    if (!FUNCTIONS_BASE_URL) {
      setAuthError(
        "EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL is not configured yet. Use Demo Admin Mode below to preview the dashboard."
      );
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-admin-secret": secret.trim(),
      };
      if (SUPABASE_ANON_KEY) {
        headers.apikey = SUPABASE_ANON_KEY;
        headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
      }
      const res = await fetch(`${FUNCTIONS_BASE_URL}/admin-crm`, {
        method: "GET",
        headers,
      });
      if (!res.ok) {
        setAuthError(`Admin authentication failed (${res.status}). Check your admin secret or Supabase JWT.`);
        setLoading(false);
        return;
      }
      const data = await res.json();
      setUsers(data.users ?? []);
      setLiveKpis(data.kpis ?? null);
      setIsLiveMode(true);
      setAuthorized(true);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Unable to reach /admin-crm"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAdminAction = async (
    user: CrmUser,
    action: "grant_trial" | "reset_quota" | "toggle_flag"
  ) => {
    if (isLiveMode && FUNCTIONS_BASE_URL) {
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "x-admin-secret": adminSecret.trim(),
        };
        if (SUPABASE_ANON_KEY) {
          headers.apikey = SUPABASE_ANON_KEY;
          headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
        }
        await fetch(`${FUNCTIONS_BASE_URL}/admin-crm`, {
          method: "POST",
          headers,
          body: JSON.stringify({ action, crmUserId: user.id }),
        });
      } catch {
        // Fall through to optimistic state update
      }
    }

    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== user.id) return u;
        if (action === "grant_trial") {
          return {
            ...u,
            tier: "pro_monthly",
            pro_trial_expires_at: new Date(
              Date.now() + 7 * 24 * 60 * 60 * 1000
            ).toISOString(),
          };
        }
        if (action === "reset_quota") {
          return { ...u, monthly_live_checks_used: 0 };
        }
        return { ...u, is_flagged: !u.is_flagged };
      })
    );

    if (action === "grant_trial") {
      showToast(`Granted 7-day Pro Trial to ${user.email}`);
    } else if (action === "reset_quota") {
      showToast(`Reset monthly quota for ${user.email}`);
    } else {
      showToast(
        user.is_flagged
          ? `Unflagged ${user.email}`
          : `Flagged & throttled ${user.email}`
      );
    }
  };

  const kpis = useMemo(
    () =>
      isLiveMode && liveKpis ? liveKpis : computeKpisFromUsers(users, 84.6),
    [isLiveMode, liveKpis, users]
  );

  const topCities = useMemo(() => {
    const map = new Map<string, number>();
    users.forEach((u) => {
      const c = u.city || "Unknown";
      map.set(c, (map.get(c) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [users]);

  const acquisitionSources = useMemo(() => {
    const map = new Map<string, number>();
    users.forEach((u) => {
      const s = (u.acquisition_source || "organic").toLowerCase();
      map.set(s, (map.get(s) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = users.filter((u) => {
      if (tierFilter === "free" && u.tier !== "free") return false;
      if (
        tierFilter === "pro" &&
        u.tier !== "pro_monthly" &&
        u.tier !== "pro_annual"
      )
        return false;
      if (tierFilter === "flagged" && !u.is_flagged) return false;
      if (cityFilter !== "all" && u.city !== cityFilter) return false;
      if (q) {
        const hay =
          `${u.email} ${u.city} ${u.external_user_id} ${u.acquisition_source}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "usage")
        return b.monthly_live_checks_used - a.monthly_live_checks_used;
      if (sortBy === "cost")
        return b.total_api_cost_usd - a.total_api_cost_usd;
      return (
        new Date(b.last_active_at).getTime() -
        new Date(a.last_active_at).getTime()
      );
    });

    return list;
  }, [users, search, tierFilter, cityFilter, sortBy]);

  // Protected Admin Gate
  if (!authorized) {
    return (
      <SafeAreaView className="flex-1 bg-[#f8fafd] items-center justify-center p-6">
        <View className="w-full max-w-md bg-white rounded-3xl p-7 shadow-xl border border-slate-200">
          <View className="flex-row items-center gap-3 mb-4">
            <View className="w-10 h-10 rounded-2xl bg-slate-900 items-center justify-center">
              <Feather name="shield" size={20} color="#ffffff" />
            </View>
            <View>
              <Text className="text-lg font-bold text-[#202124]">
                FootTraffic Admin &amp; CRM
              </Text>
              <Text className="text-xs text-[#5f6368]">
                Protected · role=&apos;admin&apos; required
              </Text>
            </View>
          </View>

          {authError && (
            <View className="bg-rose-50 border border-rose-200 rounded-xl p-3 mb-3">
              <Text className="text-xs text-rose-700">{authError}</Text>
            </View>
          )}

          <Text className="text-xs font-semibold text-[#3c4043] mb-1.5">
            Admin Secret (ADMIN_DASHBOARD_SECRET)
          </Text>
          <TextInput
            value={adminSecret}
            onChangeText={setAdminSecret}
            secureTextEntry
            placeholder="Enter admin secret..."
            placeholderTextColor="#9aa0a6"
            className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-[#202124] bg-slate-50 mb-4"
          />

          <View className="gap-2.5">
            <Pressable
              onPress={() => fetchLiveAdminData(adminSecret)}
              disabled={loading || !adminSecret.trim()}
              className={`py-3 rounded-full items-center ${
                adminSecret.trim()
                  ? "bg-slate-900 active:bg-slate-800"
                  : "bg-slate-300"
              }`}
            >
              <Text className="text-white text-sm font-semibold">
                {loading ? "Authenticating…" : "Sign in to Live Supabase CRM"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setIsLiveMode(false);
                setAuthorized(true);
              }}
              className="py-3 rounded-full bg-[#e8f0fe] active:bg-[#d2e3fc] items-center"
            >
              <Text className="text-[#1967d2] text-sm font-semibold">
                Preview Admin Dashboard (Demo Data)
              </Text>
            </Pressable>

            <Pressable onPress={onBackToMap} className="py-2 items-center mt-1">
              <Text className="text-xs font-medium text-[#5f6368]">
                ← Back to FootTraffic Map
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const netMarginPct =
    kpis.mrrUsd > 0 ? Math.round((kpis.netMarginUsd / kpis.mrrUsd) * 100) : 0;

  return (
    <SafeAreaView className="flex-1 bg-[#f8fafd]">
      {/* Top Admin Header */}
      <View className="bg-white border-b border-slate-200 px-6 py-3.5 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={onBackToMap}
            className="px-3 py-1.5 rounded-full bg-[#f1f3f4] active:bg-slate-200 flex-row items-center"
          >
            <Feather name="arrow-left" size={14} color="#3c4043" />
            <Text className="text-xs font-medium text-[#3c4043] ml-1.5">
              Map
            </Text>
          </Pressable>
          <View>
            <Text className="text-base font-bold text-[#202124]">
              FootTraffic Admin &amp; CRM
            </Text>
            <Text className="text-[11px] text-[#5f6368]">
              {isLiveMode ? "Connected to Supabase Live" : "Demo Preview Mode"}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          {toast && (
            <View className="px-3 py-1.5 rounded-full bg-emerald-600">
              <Text className="text-xs font-medium text-white">{toast}</Text>
            </View>
          )}
          <Pressable
            onPress={() => setAuthorized(false)}
            className="px-3 py-1.5 rounded-full border border-slate-200 bg-white"
          >
            <Text className="text-xs font-medium text-[#5f6368]">Lock</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 20, paddingBottom: 40 }}>
        {/* (a) Top KPI Cards */}
        <View className="flex-row flex-wrap gap-3">
          {[
            {
              label: "Total Users",
              value: kpis.totalUsers.toLocaleString(),
              sub: "All registered CRM profiles",
              icon: "users" as const,
              color: "#1a73e8",
            },
            {
              label: "Active Pro Subscribers",
              value: kpis.activeProSubscribers.toLocaleString(),
              sub: `${kpis.proMonthlyCount} Monthly · ${kpis.proAnnualCount} Annual`,
              icon: "zap" as const,
              color: "#4f46e5",
            },
            {
              label: "Monthly Recurring Revenue",
              value: `$${kpis.mrrUsd.toFixed(2)}`,
              sub: "USD MRR ($2.99/mo & $19.99/yr)",
              icon: "dollar-sign" as const,
              color: "#059669",
            },
            {
              label: "Total API Spend (MTD)",
              value: `$${kpis.totalApiSpendMtd.toFixed(2)}`,
              sub: "$0.009/live call · $0/cache hit",
              icon: "activity" as const,
              color: "#d97706",
            },
            {
              label: "Cache Hit Rate",
              value: `${kpis.cacheHitRatePct}%`,
              sub: "15-min live + 7-day OSM cache",
              icon: "database" as const,
              color: "#00796b",
            },
            {
              label: "Net Margin",
              value: `$${kpis.netMarginUsd.toFixed(2)}`,
              sub: `${netMarginPct}% margin after API costs`,
              icon: "trending-up" as const,
              color: "#10b981",
            },
          ].map((card) => (
            <View
              key={card.label}
              className="bg-white rounded-2xl p-4 border border-slate-200/80 min-w-[195px] flex-1 shadow-sm"
            >
              <View className="flex-row items-center justify-between mb-1.5">
                <Text className="text-xs font-medium text-[#5f6368]">
                  {card.label}
                </Text>
                <Feather name={card.icon} size={15} color={card.color} />
              </View>
              <Text className="text-2xl font-extrabold text-[#202124]">
                {card.value}
              </Text>
              <Text className="text-[11px] text-[#70757a] mt-0.5">
                {card.sub}
              </Text>
            </View>
          ))}
        </View>

        {/* (b) User CRM Table */}
        <View className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
          <View className="p-4 border-b border-slate-100 gap-3">
            <View className="flex-row items-center justify-between flex-wrap gap-2">
              <Text className="text-base font-bold text-[#202124]">
                User CRM ({filteredUsers.length})
              </Text>

              <View className="flex-row flex-wrap gap-1.5">
                {(["all", "free", "pro", "flagged"] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setTierFilter(t)}
                    className={`px-3 py-1 rounded-full border ${
                      tierFilter === t
                        ? "bg-slate-900 border-slate-900"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <Text
                      className={`text-xs font-medium capitalize ${
                        tierFilter === t ? "text-white" : "text-[#3c4043]"
                      }`}
                    >
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-1 min-w-[200px] flex-row items-center bg-[#f8f9fa] border border-slate-200 rounded-xl px-3 py-2">
                <Feather name="search" size={14} color="#70757a" />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search email, city, source..."
                  placeholderTextColor="#9aa0a6"
                  className="flex-1 ml-2 text-xs text-[#202124]"
                />
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text className="text-xs text-[#5f6368]">Sort:</Text>
                {(
                  [
                    { id: "usage", label: "Highest API Usage" },
                    { id: "cost", label: "Highest Cost" },
                    { id: "recent", label: "Most Recent" },
                  ] as const
                ).map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => setSortBy(s.id)}
                    className={`px-2.5 py-1.5 rounded-xl border ${
                      sortBy === s.id
                        ? "bg-[#e8f0fe] border-[#aecbfa]"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-medium ${
                        sortBy === s.id ? "text-[#1967d2]" : "text-[#3c4043]"
                      }`}
                    >
                      {s.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {/* Table Rows */}
          {filteredUsers.map((u) => {
            const isPro = u.tier === "pro_monthly" || u.tier === "pro_annual";
            return (
              <View
                key={u.id}
                className={`px-4 py-3.5 border-b border-slate-100 flex-row flex-wrap items-center justify-between gap-3 ${
                  u.is_flagged ? "bg-rose-50/50" : "bg-white"
                }`}
              >
                <View className="min-w-[220px] flex-1">
                  <View className="flex-row items-center gap-2 flex-wrap">
                    <Text className="text-sm font-semibold text-[#202124]">
                      {u.email || u.external_user_id}
                    </Text>
                    <View
                      className={`px-2 py-0.5 rounded-full ${
                        isPro ? "bg-indigo-100" : "bg-slate-100"
                      }`}
                    >
                      <Text
                        className={`text-[10px] font-bold uppercase ${
                          isPro ? "text-indigo-700" : "text-slate-600"
                        }`}
                      >
                        {u.tier.replace("_", " ")}
                      </Text>
                    </View>
                    {u.is_flagged && (
                      <View className="px-2 py-0.5 rounded-full bg-rose-600">
                        <Text className="text-[10px] font-bold text-white">
                          THROTTLED
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text className="text-xs text-[#70757a] mt-0.5">
                    {u.city || "Unknown"} · {u.platform.toUpperCase()} · Source:{" "}
                    {u.acquisition_source} · {u.crowd_reports_count} crowd reports
                  </Text>
                </View>

                <View className="flex-row items-center gap-4">
                  <View className="items-end">
                    <Text className="text-xs font-bold text-[#202124]">
                      {u.monthly_live_checks_used} / 120 checks
                    </Text>
                    <Text className="text-[11px] text-[#5f6368]">
                      API cost: ${Number(u.total_api_cost_usd).toFixed(3)}
                    </Text>
                  </View>

                  <View className="flex-row flex-wrap gap-1.5">
                    <Pressable
                      onPress={() => handleAdminAction(u, "grant_trial")}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 active:bg-indigo-100"
                    >
                      <Text className="text-[11px] font-semibold text-indigo-700">
                        Grant 7-Day Pro Trial
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleAdminAction(u, "reset_quota")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 active:bg-emerald-100"
                    >
                      <Text className="text-[11px] font-semibold text-emerald-700">
                        Reset Monthly Quota
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleAdminAction(u, "toggle_flag")}
                      className={`px-2.5 py-1.5 rounded-lg border ${
                        u.is_flagged
                          ? "bg-slate-100 border-slate-300"
                          : "bg-rose-50 border-rose-200"
                      }`}
                    >
                      <Text
                        className={`text-[11px] font-semibold ${
                          u.is_flagged ? "text-slate-700" : "text-rose-700"
                        }`}
                      >
                        {u.is_flagged
                          ? "Unflag Account"
                          : "Flag / Throttle"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* (c) Growth & City Breakdown */}
        <View className="flex-row flex-wrap gap-4">
          {/* Top 10 Cities */}
          <View className="flex-1 min-w-[280px] bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-sm font-bold text-[#202124]">
                Top 10 Cities by Active Users
              </Text>
              {cityFilter !== "all" && (
                <Pressable onPress={() => setCityFilter("all")}>
                  <Text className="text-xs font-medium text-[#1a73e8]">
                    Clear filter
                  </Text>
                </Pressable>
              )}
            </View>
            <View className="gap-2.5">
              {topCities.map((row) => {
                const pct = Math.max(
                  8,
                  Math.round((row.count / Math.max(1, kpis.totalUsers)) * 100)
                );
                return (
                  <Pressable
                    key={row.city}
                    onPress={() =>
                      setCityFilter(cityFilter === row.city ? "all" : row.city)
                    }
                    className="gap-1"
                  >
                    <View className="flex-row justify-between">
                      <Text className="text-xs font-medium text-[#202124]">
                        {row.city}
                      </Text>
                      <Text className="text-xs text-[#5f6368]">
                        {row.count} ({pct}%)
                      </Text>
                    </View>
                    <View className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <View
                        className="h-full bg-[#1a73e8] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Top Acquisition Sources */}
          <View className="flex-1 min-w-[280px] bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
            <Text className="text-sm font-bold text-[#202124] mb-3">
              Top Acquisition Sources
            </Text>
            <View className="gap-3">
              {acquisitionSources.map((row) => {
                const pct = Math.max(
                  8,
                  Math.round((row.count / Math.max(1, kpis.totalUsers)) * 100)
                );
                const barColor =
                  row.source === "tiktok"
                    ? "#e11d48"
                    : row.source === "reddit"
                      ? "#f97316"
                      : "#059669";
                return (
                  <View key={row.source} className="gap-1">
                    <View className="flex-row justify-between">
                      <Text className="text-xs font-semibold text-[#202124] capitalize">
                        {row.source}
                      </Text>
                      <Text className="text-xs text-[#5f6368]">
                        {row.count} users ({pct}%)
                      </Text>
                    </View>
                    <View className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <View
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: barColor }}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};
