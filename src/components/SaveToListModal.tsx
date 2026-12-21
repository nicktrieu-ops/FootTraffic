import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { PlaceTraffic } from "../types/place";
import {
  MARKER_COLOR_OPTIONS,
  MARKER_ICON_OPTIONS,
  MarkerIconType,
  SavedList,
} from "../types/savedList";

interface SaveToListModalProps {
  visible: boolean;
  place: PlaceTraffic | null;
  lists: SavedList[];
  onTogglePlaceInList: (listId: string, place: PlaceTraffic) => void;
  onCreateListAndSave: (
    name: string,
    icon: MarkerIconType,
    color: string,
    place: PlaceTraffic
  ) => void;
  onClose: () => void;
}

const FEATHER_ICON: Record<MarkerIconType, keyof typeof Feather.glyphMap> = {
  bookmark: "bookmark",
  heart: "heart",
  star: "star",
  flag: "flag",
  coffee: "coffee",
  "map-pin": "map-pin",
};

export const SaveToListModal: React.FC<SaveToListModalProps> = ({
  visible,
  place,
  lists,
  onTogglePlaceInList,
  onCreateListAndSave,
  onClose,
}) => {
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<MarkerIconType>("bookmark");
  const [color, setColor] = useState(MARKER_COLOR_OPTIONS[0]);

  if (!place) return null;

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateListAndSave(trimmed, icon, color, place);
    setName("");
    setShowNew(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-slate-900/45 items-center justify-center p-5">
        <View className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200">
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-base font-semibold text-[#202124]">
              Save to list
            </Text>
            <Pressable
              onPress={onClose}
              className="p-1.5 rounded-full bg-[#f1f3f4]"
            >
              <Feather name="x" size={16} color="#5f6368" />
            </Pressable>
          </View>
          <Text className="text-xs text-[#70757a] mb-3" numberOfLines={1}>
            {place.name}
          </Text>

          <ScrollView className="max-h-60">
            {lists.map((list) => {
              const isSaved = list.places.some((p) => p.id === place.id);
              return (
                <Pressable
                  key={list.id}
                  onPress={() => onTogglePlaceInList(list.id, place)}
                  className="flex-row items-center justify-between py-2.5 px-2 rounded-xl active:bg-slate-50"
                >
                  <View className="flex-row items-center flex-1 pr-2">
                    <View
                      className="w-8 h-8 rounded-full items-center justify-center mr-3"
                      style={{ backgroundColor: `${list.color}18` }}
                    >
                      <Feather
                        name={FEATHER_ICON[list.icon]}
                        size={14}
                        color={list.color}
                      />
                    </View>
                    <View className="flex-1">
                      <Text
                        className="text-sm font-medium text-[#202124]"
                        numberOfLines={1}
                      >
                        {list.name}
                      </Text>
                      <Text className="text-[11px] text-[#70757a]">
                        {list.places.length}{" "}
                        {list.places.length === 1 ? "place" : "places"}
                      </Text>
                    </View>
                  </View>

                  <View
                    className={`w-5 h-5 rounded-md items-center justify-center border ${
                      isSaved
                        ? "bg-[#1a73e8] border-[#1a73e8]"
                        : "bg-white border-slate-300"
                    }`}
                  >
                    {isSaved && <Feather name="check" size={13} color="#fff" />}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {!showNew ? (
            <Pressable
              onPress={() => setShowNew(true)}
              className="mt-3 py-2.5 rounded-full bg-[#c2e7ff] flex-row items-center justify-center"
            >
              <Feather name="plus" size={15} color="#004a77" />
              <Text className="text-xs font-semibold text-[#004a77] ml-1.5">
                New list
              </Text>
            </Pressable>
          ) : (
            <View className="mt-3 bg-[#f8f9fa] rounded-2xl p-3 border border-slate-200 gap-2.5">
              <TextInput
                value={name}
                onChangeText={setName}
                onSubmitEditing={handleCreate}
                placeholder="New list name..."
                placeholderTextColor="#70757a"
                autoFocus
                className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-[#202124]"
              />
              <View className="flex-row items-center justify-between">
                <View className="flex-row gap-1.5">
                  {MARKER_ICON_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt.id}
                      onPress={() => setIcon(opt.id)}
                      className={`w-7 h-7 rounded-full items-center justify-center border ${
                        icon === opt.id
                          ? "bg-[#e8f0fe] border-[#1a73e8]"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <Feather
                        name={FEATHER_ICON[opt.id]}
                        size={12}
                        color={icon === opt.id ? "#1a73e8" : "#5f6368"}
                      />
                    </Pressable>
                  ))}
                </View>
                <View className="flex-row gap-1.5">
                  {MARKER_COLOR_OPTIONS.slice(0, 4).map((col) => (
                    <Pressable
                      key={col}
                      onPress={() => setColor(col)}
                      className="w-5 h-5 rounded-full"
                      style={{
                        backgroundColor: col,
                        borderWidth: color === col ? 2 : 0,
                        borderColor: "#202124",
                      }}
                    />
                  ))}
                </View>
              </View>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => setShowNew(false)}
                  className="flex-1 py-2 rounded-full border border-slate-300 bg-white items-center"
                >
                  <Text className="text-xs font-medium text-[#3c4043]">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleCreate}
                  className="flex-1 py-2 rounded-full bg-[#1a73e8] items-center"
                >
                  <Text className="text-xs font-medium text-white">
                    Create &amp; Save
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};
