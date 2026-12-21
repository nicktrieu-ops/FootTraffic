import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  PRO_PLANS,
  ProPlanId,
  purchaseProPlan,
  restoreProPurchases,
} from "../services/monetization";

interface PaywallModalProps {
  visible: boolean;
  triggerReason?: string | null;
  onSuccessPro: (planId: ProPlanId) => void;
  onClose: () => void;
}

const PRO_FEATURES: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  desc: string;
}[] = [
  {
    icon: "slash",
    title: "100% Ad-Free Experience",
    desc: "Zero banner ads or rewarded video interruptions",
  },
  {
    icon: "activity",
    title: "Instant 1-Tap Live Traffic",
    desc: "Up to 150 live in-app crowd lookups every month",
  },
  {
    icon: "bookmark",
    title: "Unlimited Saved Venues & Lists",
    desc: "Save more than 3 favorites with custom map markers",
  },
  {
    icon: "bell",
    title: "Smart Busyness Alerts",
    desc: "Get alerted when your favorite spots drop to Quiet",
  },
];

export const PaywallModal: React.FC<PaywallModalProps> = ({
  visible,
  triggerReason,
  onSuccessPro,
  onClose,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<ProPlanId>("pro_annual");
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSubscribe = async () => {
    setIsProcessing(true);
    setStatusMessage(null);
    const res = await purchaseProPlan(selectedPlan);
    setIsProcessing(false);
    if (res.success && res.isPro) {
      onSuccessPro(selectedPlan);
    } else if (res.error) {
      setStatusMessage(res.error);
    }
  };

  const handleRestore = async () => {
    setIsProcessing(true);
    setStatusMessage(null);
    const res = await restoreProPurchases();
    setIsProcessing(false);
    if (res.isPro) {
      onSuccessPro(selectedPlan);
    } else {
      setStatusMessage(res.message);
    }
  };

  const activePlan = PRO_PLANS[selectedPlan];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-slate-900/60 items-center justify-center p-4">
        <View className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 max-h-[90vh]">
          {/* Hero Header */}
          <View className="bg-slate-900 px-6 pt-5 pb-5">
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-2">
                <View className="w-8 h-8 rounded-xl bg-indigo-500 items-center justify-center">
                  <Feather name="zap" size={17} color="#ffffff" />
                </View>
                <View>
                  <Text className="text-base font-extrabold text-white tracking-tight">
                    FootTraffic Pro
                  </Text>
                  <Text className="text-[11px] text-indigo-200">
                    Skip the crowds, effortlessly
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onClose}
                className="p-2 rounded-full bg-white/10 active:bg-white/20"
                accessibilityLabel="Close paywall"
              >
                <Feather name="x" size={16} color="#ffffff" />
              </Pressable>
            </View>

            {triggerReason && (
              <View className="mt-2 bg-indigo-500/25 border border-indigo-400/40 rounded-xl px-3 py-2">
                <Text className="text-xs text-indigo-100 font-medium">
                  {triggerReason}
                </Text>
              </View>
            )}
          </View>

          <ScrollView className="p-5" showsVerticalScrollIndicator={false}>
            {/* Feature List */}
            <View className="gap-3 mb-5">
              {PRO_FEATURES.map((feat) => (
                <View key={feat.title} className="flex-row items-start gap-3">
                  <View className="w-7 h-7 rounded-full bg-indigo-50 items-center justify-center mt-0.5">
                    <Feather name={feat.icon} size={14} color="#4f46e5" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-[#202124]">
                      {feat.title}
                    </Text>
                    <Text className="text-xs text-[#5f6368] mt-0.5">
                      {feat.desc}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Plan Selector Cards (Annual $49.99/yr Save 40% & Monthly $6.99/mo) */}
            <View className="gap-2.5 mb-4">
              {(["pro_annual", "pro_monthly"] as ProPlanId[]).map((planId) => {
                const plan = PRO_PLANS[planId];
                const isSelected = selectedPlan === planId;
                return (
                  <Pressable
                    key={planId}
                    onPress={() => setSelectedPlan(planId)}
                    className={`p-4 rounded-2xl border-2 flex-row items-center justify-between ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <View className="flex-row items-center gap-3 flex-1">
                      <View
                        className={`w-5 h-5 rounded-full border-2 items-center justify-center ${
                          isSelected
                            ? "border-indigo-600 bg-indigo-600"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && (
                          <View className="w-2 h-2 rounded-full bg-white" />
                        )}
                      </View>
                      <View>
                        <View className="flex-row items-center gap-2">
                          <Text className="text-sm font-bold text-[#202124]">
                            {plan.title}
                          </Text>
                          {plan.badge && (
                            <View className="px-2 py-0.5 rounded-full bg-emerald-600">
                              <Text className="text-[10px] font-extrabold text-white">
                                {plan.badge}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text className="text-xs text-[#5f6368] mt-0.5">
                          {plan.monthlyEquivalent}
                        </Text>
                      </View>
                    </View>

                    <View className="items-end">
                      <Text className="text-base font-extrabold text-[#202124]">
                        {plan.priceString}
                      </Text>
                      <Text className="text-[11px] text-[#70757a]">
                        {plan.periodLabel}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {statusMessage && (
              <View className="mb-3 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                <Text className="text-xs text-amber-800">{statusMessage}</Text>
              </View>
            )}

            {/* Primary CTA */}
            <Pressable
              onPress={handleSubscribe}
              disabled={isProcessing}
              className="w-full bg-indigo-600 active:bg-indigo-700 rounded-full py-3.5 items-center justify-center"
            >
              <Text className="text-white font-bold text-sm">
                {isProcessing
                  ? "Connecting to Store…"
                  : `Continue · ${activePlan.priceString} ${activePlan.periodLabel}`}
              </Text>
            </Pressable>

            {/* Footer: Restore Purchases + Store Terms */}
            <View className="flex-row items-center justify-center gap-4 mt-3">
              <Pressable onPress={handleRestore} disabled={isProcessing}>
                <Text className="text-xs font-medium text-[#1a73e8]">
                  Restore Purchases
                </Text>
              </Pressable>
              <Text className="text-xs text-slate-300">|</Text>
              <Pressable onPress={onClose}>
                <Text className="text-xs font-medium text-[#5f6368]">
                  Maybe later
                </Text>
              </Pressable>
            </View>

            <Text className="text-[10px] text-[#70757a] text-center mt-3 leading-4">
              Billed via Apple App Store or Google Play (USD). Auto-renews
              unless cancelled at least 24 hours before the end of the current
              period.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
