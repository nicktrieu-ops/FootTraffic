import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CrowdPreference } from "../types/place";

interface CrowdPreferenceBarProps {
  preference: CrowdPreference;
  onChangePreference: (pref: CrowdPreference) => void;
  introvertMode: boolean;
  onToggleIntrovertMode: () => void;
  maxCrowdFilter: number | null;
  onChangeMaxCrowd: (val: number | null) => void;
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  wrap?: boolean;
}

export const CrowdPreferenceBar: React.FC<CrowdPreferenceBarProps> = ({
  preference,
  onChangePreference,
  introvertMode,
  onToggleIntrovertMode,
  maxCrowdFilter,
  onChangeMaxCrowd,
  showHeatmap,
  onToggleHeatmap,
  wrap = false,
}) => {
  const prefOptions: {
    id: CrowdPreference;
    label: string;
    icon: keyof typeof Feather.glyphMap;
  }[] = [
    { id: "quiet", label: "Quietest", icon: "volume-x" },
    { id: "balanced", label: "Balanced", icon: "sliders" },
    { id: "lively", label: "Lively", icon: "users" },
  ];

  const content = (
    <>
      {/* Introverts Mode Button: Quiet + Highly Rated on Google Maps */}
      <Pressable
        onPress={onToggleIntrovertMode}
        className={`flex-row items-center px-3 py-1.5 rounded-full border ${
          introvertMode
            ? "bg-indigo-600 border-indigo-600"
            : "bg-indigo-50 border-indigo-200"
        }`}
        accessibilityLabel="Introverts mode: quiet and highly rated spots"
      >
        <Feather
          name="headphones"
          size={12}
          color={introvertMode ? "#ffffff" : "#4f46e5"}
        />
        <Text
          className={`ml-1.5 text-xs font-semibold ${
            introvertMode ? "text-white" : "text-indigo-700"
          }`}
        >
          Introverts
        </Text>
      </Pressable>

      <View className="flex-row items-center bg-[#f1f3f4] rounded-full p-0.5 border border-slate-200/70">
        {prefOptions.map((opt) => {
          const active = !introvertMode && preference === opt.id;
          const activeBg =
            opt.id === "quiet"
              ? "bg-emerald-600"
              : opt.id === "lively"
                ? "bg-orange-500"
                : "bg-[#1a73e8]";
          return (
            <Pressable
              key={opt.id}
              onPress={() => {
                if (introvertMode) onToggleIntrovertMode();
                onChangePreference(opt.id);
              }}
              className={`flex-row items-center px-3 py-1.5 rounded-full ${
                active ? activeBg : "bg-transparent"
              }`}
            >
              <Feather
                name={opt.icon}
                size={12}
                color={active ? "#ffffff" : "#5f6368"}
              />
              <Text
                className={`ml-1 text-xs font-medium ${
                  active ? "text-white" : "text-[#3c4043]"
                }`}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => onChangeMaxCrowd(maxCrowdFilter === 35 ? null : 35)}
        className={`flex-row items-center px-3 py-1.5 rounded-full border ${
          maxCrowdFilter === 35
            ? "bg-emerald-50 border-emerald-300"
            : "bg-white border-slate-200"
        }`}
      >
        <View className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
        <Text
          className={`text-xs font-medium ${
            maxCrowdFilter === 35 ? "text-emerald-800" : "text-[#3c4043]"
          }`}
        >
          {"≤ 35% Quiet"}
        </Text>
      </Pressable>

      <Pressable
        onPress={onToggleHeatmap}
        className={`flex-row items-center px-3 py-1.5 rounded-full border ${
          showHeatmap
            ? "bg-[#e8f0fe] border-[#aecbfa]"
            : "bg-white border-slate-200"
        }`}
      >
        <Feather
          name="layers"
          size={12}
          color={showHeatmap ? "#1967d2" : "#5f6368"}
        />
        <Text
          className={`ml-1.5 text-xs font-medium ${
            showHeatmap ? "text-[#1967d2]" : "text-[#3c4043]"
          }`}
        >
          {showHeatmap ? "Traffic Layer" : "Layer Off"}
        </Text>
      </Pressable>
    </>
  );

  if (wrap) {
    return (
      <View className="flex-row flex-wrap items-center gap-2">{content}</View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, alignItems: "center", paddingRight: 16 }}
    >
      {content}
    </ScrollView>
  );
};
