import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CrowdPreference, VibeMode } from "../types/place";

interface CrowdPreferenceBarProps {
  preference: CrowdPreference;
  onChangePreference: (pref: CrowdPreference) => void;
  vibeMode: VibeMode;
  onChangeVibeMode: (mode: VibeMode) => void;
  wrap?: boolean;
}

export const CrowdPreferenceBar: React.FC<CrowdPreferenceBarProps> = ({
  preference,
  onChangePreference,
  vibeMode,
  onChangeVibeMode,
  wrap = false,
}) => {
  const prefOptions: {
    id: CrowdPreference;
    label: string;
  }[] = [
    { id: "quiet", label: "Quietest" },
    { id: "balanced", label: "Balanced" },
    { id: "lively", label: "Lively" },
  ];

  const isIntrovert = vibeMode === "introvert";
  const isExtrovert = vibeMode === "extrovert";

  const content = (
    <>
      <Pressable
        onPress={() => onChangeVibeMode(isIntrovert ? "none" : "introvert")}
        className={`flex-row items-center px-3 py-1.5 rounded-full ${
          isIntrovert
            ? "bg-indigo-600"
            : "bg-indigo-50/90 border border-indigo-200/80"
        }`}
        accessibilityLabel="Introverts mode: quiet and highly rated spots"
      >
        <Feather
          name="headphones"
          size={12}
          color={isIntrovert ? "#ffffff" : "#4f46e5"}
        />
        <Text
          className={`ml-1.5 text-xs font-medium ${
            isIntrovert ? "text-white" : "text-indigo-700"
          }`}
        >
          Introverts
        </Text>
      </Pressable>

      <Pressable
        onPress={() => onChangeVibeMode(isExtrovert ? "none" : "extrovert")}
        className={`flex-row items-center px-3 py-1.5 rounded-full ${
          isExtrovert
            ? "bg-rose-600"
            : "bg-rose-50/90 border border-rose-200/80"
        }`}
        accessibilityLabel="Extroverts mode: lively and highly rated social hotspots"
      >
        <Feather
          name="zap"
          size={12}
          color={isExtrovert ? "#ffffff" : "#e11d48"}
        />
        <Text
          className={`ml-1.5 text-xs font-medium ${
            isExtrovert ? "text-white" : "text-rose-700"
          }`}
        >
          Extroverts
        </Text>
      </Pressable>

      <View className="flex-row items-center bg-[#f1f3f4] rounded-full p-0.5">
        {prefOptions.map((opt) => {
          const active = vibeMode === "none" && preference === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => {
                if (vibeMode !== "none") onChangeVibeMode("none");
                onChangePreference(opt.id);
              }}
              className={`px-2.5 py-1 rounded-full ${
                active ? "bg-white" : "bg-transparent"
              }`}
              style={
                active
                  ? {
                      shadowColor: "#000",
                      shadowOpacity: 0.1,
                      shadowRadius: 3,
                      elevation: 2,
                    }
                  : undefined
              }
            >
              <Text
                className={`text-xs font-medium ${
                  active ? "text-[#1a73e8]" : "text-[#5f6368]"
                }`}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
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
