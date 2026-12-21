import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CrowdPreference, VibeMode } from "../types/place";

interface CrowdPreferenceBarProps {
  preference: CrowdPreference;
  onChangePreference: (pref: CrowdPreference) => void;
  vibeMode: VibeMode;
  onChangeVibeMode: (mode: VibeMode) => void;
  extrovertMinCrowd: number;
  onChangeExtrovertMinCrowd: (val: number) => void;
  wrap?: boolean;
}

const EXTROVERT_THRESHOLDS: { value: number; label: string; desc: string }[] = [
  { value: 35, label: "35%+", desc: "Warming up · some buzz" },
  { value: 50, label: "50%+", desc: "Lively · active crowd" },
  { value: 65, label: "65%+", desc: "Busy · energetic atmosphere" },
  { value: 75, label: "75%+", desc: "Very busy · peak energy" },
  { value: 85, label: "85%+", desc: "Packed · hottest spots" },
];

export const CrowdPreferenceBar: React.FC<CrowdPreferenceBarProps> = ({
  preference,
  onChangePreference,
  vibeMode,
  onChangeVibeMode,
  extrovertMinCrowd,
  onChangeExtrovertMinCrowd,
  wrap = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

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

      {/* Extroverts Split Pill with Percentage Dropdown */}
      <View
        className={`flex-row items-center rounded-full overflow-hidden ${
          isExtrovert
            ? "bg-rose-600"
            : "bg-rose-50/90 border border-rose-200/80"
        }`}
      >
        <Pressable
          onPress={() => onChangeVibeMode(isExtrovert ? "none" : "extrovert")}
          className="flex-row items-center pl-3 pr-1.5 py-1.5"
          accessibilityLabel={`Extroverts mode: spots ${extrovertMinCrowd}%+ busy`}
        >
          <Feather
            name="zap"
            size={12}
            color={isExtrovert ? "#ffffff" : "#e11d48"}
          />
          <Text
            className={`ml-1 text-xs font-medium ${
              isExtrovert ? "text-white" : "text-rose-700"
            }`}
          >
            Extroverts {extrovertMinCrowd}%+
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setMenuOpen(true)}
          className={`pl-1 pr-2.5 py-1.5 border-l ${
            isExtrovert ? "border-rose-400/60" : "border-rose-200"
          }`}
          accessibilityLabel="Choose Extroverts minimum crowd percentage"
        >
          <Feather
            name="chevron-down"
            size={13}
            color={isExtrovert ? "#ffffff" : "#e11d48"}
          />
        </Pressable>
      </View>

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

  return (
    <>
      {wrap ? (
        <View className="flex-row flex-wrap items-center gap-2">{content}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            gap: 8,
            alignItems: "center",
            paddingRight: 16,
          }}
        >
          {content}
        </ScrollView>
      )}

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          onPress={() => setMenuOpen(false)}
          className="flex-1 bg-slate-900/35 items-center justify-center p-5"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white rounded-3xl p-4 shadow-2xl border border-slate-200"
          >
            <View className="flex-row items-center justify-between mb-2 px-1">
              <View className="flex-row items-center gap-1.5">
                <Feather name="zap" size={14} color="#e11d48" />
                <Text className="text-sm font-semibold text-[#202124]">
                  Extroverts minimum crowd
                </Text>
              </View>
              <Pressable
                onPress={() => setMenuOpen(false)}
                className="p-1 rounded-full bg-[#f1f3f4]"
              >
                <Feather name="x" size={14} color="#5f6368" />
              </Pressable>
            </View>

            <View className="gap-1">
              {EXTROVERT_THRESHOLDS.map((opt) => {
                const selected = extrovertMinCrowd === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      onChangeExtrovertMinCrowd(opt.value);
                      onChangeVibeMode("extrovert");
                      setMenuOpen(false);
                    }}
                    className={`flex-row items-center justify-between px-3 py-2.5 rounded-2xl ${
                      selected
                        ? "bg-rose-50 border border-rose-200"
                        : "bg-white active:bg-slate-50"
                    }`}
                  >
                    <View>
                      <Text
                        className={`text-sm font-semibold ${
                          selected ? "text-rose-700" : "text-[#202124]"
                        }`}
                      >
                        {opt.label} busy
                      </Text>
                      <Text className="text-[11px] text-[#70757a]">
                        {opt.desc}
                      </Text>
                    </View>
                    {selected && (
                      <Feather name="check" size={16} color="#e11d48" />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};
