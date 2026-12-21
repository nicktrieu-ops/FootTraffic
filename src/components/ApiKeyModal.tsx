import React, { useState } from "react";
import { Modal, Pressable, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

interface ApiKeyModalProps {
  visible: boolean;
  currentKey: string;
  lastError: string | null;
  onSave: (key: string) => void;
  onClose: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  visible,
  currentKey,
  lastError,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState(currentKey);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-slate-900/50 items-center justify-center p-5">
        <View className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-lg font-bold text-slate-900">
              Google Places Live Data
            </Text>
            <Pressable
              onPress={onClose}
              className="p-1.5 rounded-full bg-slate-100"
            >
              <Feather name="x" size={18} color="#475569" />
            </Pressable>
          </View>

          <Text className="text-xs text-slate-600 leading-5 mb-3">
            Enter a Google Maps Platform API key with{" "}
            <Text className="font-semibold text-slate-800">
              Maps JavaScript API
            </Text>{" "}
            and{" "}
            <Text className="font-semibold text-slate-800">
              Places API (New)
            </Text>{" "}
            enabled to pull live venues and render the Google Maps SDK +
            HeatmapLayer. On Vercel, set{" "}
            <Text className="font-semibold text-slate-800">
              EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
            </Text>{" "}
            in Project Settings → Environment Variables and redeploy.
          </Text>

          {lastError && (
            <View className="bg-rose-50 border border-rose-200 rounded-xl p-3 mb-3">
              <Text className="text-xs text-rose-700 font-medium">
                {lastError}
              </Text>
            </View>
          )}

          <Text className="text-xs font-semibold text-slate-700 mb-1.5">
            Google Places API Key (or set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY)
          </Text>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="AIzaSy..."
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            autoCorrect={false}
            className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 mb-4"
          />

          <View className="flex-row gap-2.5">
            <Pressable
              onPress={() => {
                setDraft("");
                onSave("");
                onClose();
              }}
              className="flex-1 py-3 rounded-xl border border-slate-200 items-center"
            >
              <Text className="text-xs font-semibold text-slate-700">
                Use Demo Mode
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onSave(draft.trim());
                onClose();
              }}
              className="flex-1 py-3 rounded-xl bg-slate-900 items-center"
            >
              <Text className="text-xs font-semibold text-white">
                Save &amp; Sync Live
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};
