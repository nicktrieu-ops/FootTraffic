import React from "react";
import { Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { AuthUser } from "../services/firebaseAuth";
import { CrowdPreference, UserTier } from "../types/place";

interface ProfileMenuDrawerProps {
  visible: boolean;
  userId: string;
  userTier: UserTier;
  authUser: AuthUser | null;
  isAdmin: boolean;
  areaLabel?: string;
  savedCount: number;
  reportsCount: number;
  sidebarOpen: boolean;
  preference: CrowdPreference;
  onToggleSidebar: (next: boolean) => void;
  onSelectSaved: () => void;
  onSelectExplore: () => void;
  onSelectIntrovertMode: () => void;
  onChangePreference: (pref: CrowdPreference) => void;
  onOpenPaywall: () => void;
  onOpenLogin: () => void;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onClose: () => void;
}

export const ProfileMenuDrawer: React.FC<ProfileMenuDrawerProps> = ({
  visible,
  userId,
  userTier,
  authUser,
  isAdmin,
  areaLabel,
  savedCount,
  reportsCount,
  sidebarOpen,
  preference,
  onToggleSidebar,
  onSelectSaved,
  onSelectExplore,
  onSelectIntrovertMode,
  onChangePreference,
  onOpenPaywall,
  onOpenLogin,
  onSignOut,
  onOpenAdmin,
  onClose,
}) => {
  const isPro = userTier === "pro";
  const shortId = userId.slice(0, 8).toUpperCase();
  const profileTitle =
    authUser?.displayName?.trim() || authUser?.email || `Explorer #${shortId}`;
  const profileSubtitle = authUser?.email
    ? authUser.displayName
      ? authUser.email
      : areaLabel
        ? `Current area: ${areaLabel}`
        : "Signed in"
    : areaLabel
      ? `Current area: ${areaLabel}`
      : "Global Explorer";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 flex-row bg-black/35">
        {/* Left Slide-Over Drawer (Google Maps style) */}
        <View
          className="w-[310px] max-w-[85vw] bg-white h-full border-r border-slate-200"
          style={{
            shadowColor: "#000",
            shadowOpacity: 0.22,
            shadowRadius: 20,
            elevation: 14,
          }}
        >
          {/* Brand Header */}
          <View className="px-5 py-4 border-b border-slate-100 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <View className="w-7 h-7 rounded-full bg-[#1a73e8] items-center justify-center">
                <Feather name="navigation" size={14} color="#ffffff" />
              </View>
              <Text className="text-lg font-semibold text-[#202124]">
                Foot<Text className="text-[#1a73e8]">Traffic</Text>
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="p-2 rounded-full active:bg-slate-100"
              accessibilityLabel="Close profile menu"
            >
              <Feather name="x" size={18} color="#5f6368" />
            </Pressable>
          </View>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            {/* User Profile Card */}
            <View className="px-5 py-4 border-b border-slate-100 bg-[#f8fafd]">
              <View className="flex-row items-center gap-3">
                <View className="w-12 h-12 rounded-full bg-indigo-600 items-center justify-center">
                  <Feather name="user" size={22} color="#ffffff" />
                </View>
                <View className="flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-[15px] font-semibold text-[#202124] flex-shrink" numberOfLines={1}>
                      {profileTitle}
                    </Text>
                    <View
                      className={`px-2 py-0.5 rounded-full ${
                        isPro ? "bg-indigo-100" : "bg-slate-200"
                      }`}
                    >
                      <Text
                        className={`text-[10px] font-bold uppercase ${
                          isPro ? "text-indigo-700" : "text-[#3c4043]"
                        }`}
                      >
                        {isPro ? "Pro" : "Free"}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs text-[#5f6368] mt-0.5" numberOfLines={1}>
                    {profileSubtitle}
                  </Text>
                </View>
              </View>

              {/* Profile Quick Stats */}
              <View className="flex-row gap-2 mt-3.5">
                <View className="flex-1 bg-white rounded-xl p-2.5 border border-slate-200/80 items-center">
                  <Text className="text-base font-bold text-[#202124]">
                    {savedCount}
                  </Text>
                  <Text className="text-[10px] text-[#5f6368]">Saved</Text>
                </View>
                <View className="flex-1 bg-white rounded-xl p-2.5 border border-slate-200/80 items-center">
                  <Text className="text-base font-bold text-[#202124]">
                    {reportsCount}
                  </Text>
                  <Text className="text-[10px] text-[#5f6368]">Reports</Text>
                </View>
                <View className="flex-1 bg-white rounded-xl p-2.5 border border-slate-200/80 items-center">
                  <Text className="text-base font-bold text-indigo-600">
                    {isPro ? "120" : "Ad"}
                  </Text>
                  <Text className="text-[10px] text-[#5f6368]">Live Checks</Text>
                </View>
              </View>

              {!isPro && (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenPaywall();
                  }}
                  className="mt-3 w-full py-2 rounded-full bg-indigo-600 active:bg-indigo-700 flex-row items-center justify-center"
                >
                  <Feather name="zap" size={13} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white ml-1.5">
                    Upgrade to FootTraffic Pro
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Show side bar toggle (Google Maps style) */}
            <View className="px-5 py-3.5 border-b border-slate-100 flex-row items-center justify-between">
              <View className="flex-row items-center gap-3">
                <Feather name="sidebar" size={17} color="#5f6368" />
                <Text className="text-sm font-medium text-[#202124]">
                  Show side bar
                </Text>
              </View>
              <Switch
                value={sidebarOpen}
                onValueChange={onToggleSidebar}
                trackColor={{ false: "#dadce0", true: "#b2ebf2" }}
                thumbColor={sidebarOpen ? "#00796b" : "#f1f3f4"}
              />
            </View>

            {/* Primary Navigation Links */}
            <View className="py-2 border-b border-slate-100">
              <Pressable
                onPress={() => {
                  onSelectSaved();
                  onClose();
                }}
                className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
              >
                <Feather name="bookmark" size={17} color="#5f6368" />
                <Text className="text-sm text-[#202124] font-medium">Saved</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  onSelectExplore();
                  onClose();
                }}
                className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
              >
                <Feather name="compass" size={17} color="#5f6368" />
                <Text className="text-sm text-[#202124] font-medium">
                  Explore nearby
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  onSelectIntrovertMode();
                  onClose();
                }}
                className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
              >
                <Feather name="headphones" size={17} color="#4f46e5" />
                <Text className="text-sm text-indigo-700 font-medium">
                  Introvert quiet spots
                </Text>
              </Pressable>
            </View>

            {/* Personalization / Default Crowd Vibe */}
            <View className="px-5 py-3.5 border-b border-slate-100">
              <View className="flex-row items-center gap-2 mb-2.5">
                <Feather name="sliders" size={15} color="#5f6368" />
                <Text className="text-xs font-semibold uppercase tracking-wider text-[#5f6368]">
                  Default Crowd Preference
                </Text>
              </View>
              <View className="flex-row gap-1.5">
                {(
                  [
                    { id: "quiet", label: "Quietest" },
                    { id: "balanced", label: "Balanced" },
                    { id: "lively", label: "Lively" },
                  ] as const
                ).map((opt) => {
                  const active = preference === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => onChangePreference(opt.id)}
                      className={`flex-1 py-1.5 rounded-full items-center border ${
                        active
                          ? "bg-[#1a73e8] border-[#1a73e8]"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <Text
                        className={`text-xs font-medium ${
                          active ? "text-white" : "text-[#3c4043]"
                        }`}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Account & Admin */}
            <View className="py-2">
              {authUser ? (
                <Pressable
                  onPress={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
                >
                  <Feather name="log-out" size={17} color="#5f6368" />
                  <View className="flex-1">
                    <Text className="text-sm text-[#202124]">Sign out</Text>
                    {authUser.email && (
                      <Text className="text-[11px] text-[#70757a]" numberOfLines={1}>
                        {authUser.email}
                      </Text>
                    )}
                  </View>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenLogin();
                  }}
                  className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
                >
                  <Feather name="log-in" size={17} color="#1a73e8" />
                  <Text className="text-sm font-medium text-[#1a73e8]">
                    Log in account
                  </Text>
                </Pressable>
              )}

              {isAdmin && (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
                >
                  <Feather name="shield" size={17} color="#4f46e5" />
                  <Text className="text-sm font-medium text-indigo-700">
                    Admin & CRM Dashboard
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  onClose();
                  onOpenPaywall();
                }}
                className="px-5 py-3 flex-row items-center gap-3.5 active:bg-slate-50"
              >
                <Feather name="credit-card" size={17} color="#5f6368" />
                <Text className="text-sm text-[#202124]">
                  Subscription & Billing
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>

        {/* Backdrop click to close */}
        <Pressable className="flex-1" onPress={onClose} />
      </View>
    </Modal>
  );
};
