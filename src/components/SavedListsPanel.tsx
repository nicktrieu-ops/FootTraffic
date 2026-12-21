import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  INTROVERT_SPOT_SHORTCUTS,
  IntrovertSpotShortcut,
} from "../constants/introvertSpots";
import {
  MARKER_COLOR_OPTIONS,
  MARKER_ICON_OPTIONS,
  MarkerIconType,
  SavedList,
  SavedPlaceItem,
} from "../types/savedList";

interface SavedListsPanelProps {
  lists: SavedList[];
  activeListId: string | null;
  onSelectList: (listId: string | null) => void;
  onCreateList: (name: string, icon: MarkerIconType, color: string) => void;
  onDeleteList: (listId: string) => void;
  onSelectSavedPlace: (place: SavedPlaceItem) => void;
  onRemovePlaceFromList: (listId: string, placeId: string) => void;
  onSelectIntrovertSpot?: (spot: IntrovertSpotShortcut) => void;
}

const FEATHER_ICON: Record<MarkerIconType, keyof typeof Feather.glyphMap> = {
  bookmark: "bookmark",
  heart: "heart",
  star: "star",
  flag: "flag",
  coffee: "coffee",
  "map-pin": "map-pin",
};

export const SavedListsPanel: React.FC<SavedListsPanelProps> = ({
  lists,
  activeListId,
  onSelectList,
  onCreateList,
  onDeleteList,
  onSelectSavedPlace,
  onRemovePlaceFromList,
  onSelectIntrovertSpot,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState<MarkerIconType>("bookmark");
  const [newColor, setNewColor] = useState<string>(MARKER_COLOR_OPTIONS[0]);

  const activeList = lists.find((l) => l.id === activeListId) ?? null;

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateList(trimmed, newIcon, newColor);
    setNewName("");
    setNewIcon("bookmark");
    setNewColor(MARKER_COLOR_OPTIONS[0]);
    setCreating(false);
  };

  if (activeList) {
    return (
      <View className="flex-1 bg-white">
        {/* List Detail Header */}
        <View className="px-4 py-3 border-b border-slate-100 flex-row items-center justify-between">
          <Pressable
            onPress={() => onSelectList(null)}
            className="flex-row items-center py-1 pr-2"
          >
            <Feather name="arrow-left" size={18} color="#3c4043" />
            <View className="ml-2.5">
              <View className="flex-row items-center gap-1.5">
                <Feather
                  name={FEATHER_ICON[activeList.icon]}
                  size={14}
                  color={activeList.color}
                />
                <Text className="text-base font-medium text-[#202124]">
                  {activeList.name}
                </Text>
              </View>
              <Text className="text-xs text-[#70757a]">
                Private · {activeList.places.length}{" "}
                {activeList.places.length === 1 ? "place" : "places"}
              </Text>
            </View>
          </Pressable>
        </View>

        {activeList.places.length === 0 ? (
          <View className="flex-1 items-center justify-center p-8">
            <View
              className="w-12 h-12 rounded-full items-center justify-center mb-3"
              style={{ backgroundColor: `${activeList.color}18` }}
            >
              <Feather
                name={FEATHER_ICON[activeList.icon]}
                size={22}
                color={activeList.color}
              />
            </View>
            <Text className="text-sm font-medium text-[#202124] text-center">
              No places saved in {activeList.name}
            </Text>
            <Text className="text-xs text-[#70757a] mt-1 text-center">
              Click any place on the map and tap Save to add it here with a
              marker.
            </Text>
          </View>
        ) : (
          <FlatList
            data={activeList.places}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => onSelectSavedPlace(item)}
                className="px-4 py-3.5 border-b border-slate-100 flex-row items-center justify-between bg-white active:bg-slate-50"
              >
                <View className="flex-1 pr-3">
                  <Text
                    className="text-[15px] font-medium text-[#202124]"
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                  <Text
                    className="text-xs text-[#70757a] mt-0.5 capitalize"
                    numberOfLines={1}
                  >
                    {item.rating !== undefined ? `${item.rating.toFixed(1)} ★ · ` : ""}
                    {item.category} · {item.address}
                  </Text>
                </View>

                <Pressable
                  onPress={() => onRemovePlaceFromList(activeList.id, item.id)}
                  className="p-2 rounded-full active:bg-slate-100"
                  accessibilityLabel={`Remove ${item.name}`}
                >
                  <Feather name="trash-2" size={14} color="#70757a" />
                </Pressable>
              </Pressable>
            )}
          />
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      {/* Google Maps style Lists header tab */}
      <View className="px-4 pt-2 border-b border-slate-200/80 flex-row items-center gap-6">
        <View className="pb-2.5 border-b-2 border-[#00796b]">
          <Text className="text-sm font-medium text-[#00796b]">Lists</Text>
        </View>
        <View className="pb-2.5">
          <Text className="text-xs text-[#70757a]">
            {lists.reduce((acc, l) => acc + l.places.length, 0)} saved markers
          </Text>
        </View>
      </View>

      {/* Google Maps style "+ New list" pill button */}
      <View className="px-4 py-3.5">
        {!creating ? (
          <Pressable
            onPress={() => setCreating(true)}
            className="w-full py-2.5 rounded-full bg-[#c2e7ff] active:bg-[#a8d8f8] flex-row items-center justify-center"
          >
            <Feather name="plus" size={16} color="#004a77" />
            <Text className="text-sm font-medium text-[#004a77] ml-1.5">
              New list
            </Text>
          </Pressable>
        ) : (
          <View className="bg-[#f8f9fa] rounded-2xl p-3.5 border border-slate-200 gap-3">
            <Text className="text-xs font-semibold text-[#202124]">
              Create a new list
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={handleCreate}
              placeholder="e.g. Food Saigon, Quiet Coffee..."
              placeholderTextColor="#70757a"
              autoFocus
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-[#202124]"
            />

            {/* Marker Icon Picker */}
            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] font-medium text-[#5f6368]">
                Marker icon
              </Text>
              <View className="flex-row gap-1.5">
                {MARKER_ICON_OPTIONS.map((opt) => {
                  const selected = newIcon === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setNewIcon(opt.id)}
                      className={`w-7 h-7 rounded-full items-center justify-center border ${
                        selected
                          ? "bg-[#e8f0fe] border-[#1a73e8]"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <Feather
                        name={FEATHER_ICON[opt.id]}
                        size={13}
                        color={selected ? "#1a73e8" : "#5f6368"}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Marker Color Picker */}
            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] font-medium text-[#5f6368]">
                Marker color
              </Text>
              <View className="flex-row gap-2">
                {MARKER_COLOR_OPTIONS.map((col) => {
                  const selected = newColor === col;
                  return (
                    <Pressable
                      key={col}
                      onPress={() => setNewColor(col)}
                      className="w-6 h-6 rounded-full items-center justify-center"
                      style={{
                        backgroundColor: col,
                        borderWidth: selected ? 2.5 : 0,
                        borderColor: "#202124",
                      }}
                    />
                  );
                })}
              </View>
            </View>

            <View className="flex-row gap-2 pt-1">
              <Pressable
                onPress={() => {
                  setCreating(false);
                  setNewName("");
                }}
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
                <Text className="text-xs font-medium text-white">Create</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* Lists Rows + Common Introvert Places */}
      <FlatList
        data={lists}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onSelectList(item.id)}
            className="px-4 py-3.5 border-b border-slate-100 flex-row items-center justify-between bg-white active:bg-slate-50"
          >
            <View className="flex-row items-center flex-1 pr-2">
              <View
                className="w-8 h-8 rounded-full items-center justify-center mr-3"
                style={{ backgroundColor: `${item.color}18` }}
              >
                <Feather
                  name={FEATHER_ICON[item.icon]}
                  size={15}
                  color={item.color}
                />
              </View>
              <View className="flex-1">
                <Text
                  className="text-[15px] font-medium text-[#202124]"
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                <Text className="text-xs text-[#70757a] mt-0.5">
                  Private · {item.places.length}{" "}
                  {item.places.length === 1 ? "place" : "places"}
                </Text>
              </View>
            </View>

            {!item.isDefault && (
              <Pressable
                onPress={() => onDeleteList(item.id)}
                className="p-2 rounded-full active:bg-slate-100"
                accessibilityLabel={`Delete ${item.name}`}
              >
                <Feather name="trash-2" size={14} color="#70757a" />
              </Pressable>
            )}
          </Pressable>
        )}
        ListFooterComponent={
          onSelectIntrovertSpot ? (
            <View className="px-4 pt-4 pb-6">
              <View className="flex-row items-center gap-1.5 mb-2.5">
                <Feather name="headphones" size={13} color="#4f46e5" />
                <Text className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  Introvert Go-To Places
                </Text>
              </View>
              <View className="flex-row flex-wrap gap-2">
                {INTROVERT_SPOT_SHORTCUTS.map((spot) => (
                  <Pressable
                    key={spot.id}
                    onPress={() => onSelectIntrovertSpot(spot)}
                    className="flex-row items-center px-3 py-2 rounded-xl border border-slate-200/80 bg-white active:bg-slate-50"
                  >
                    <View
                      className="w-6 h-6 rounded-full items-center justify-center mr-2"
                      style={{ backgroundColor: spot.bg }}
                    >
                      <Feather name={spot.icon} size={12} color={spot.color} />
                    </View>
                    <Text className="text-xs font-medium text-[#202124]">
                      {spot.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : undefined
        }
      />
    </View>
  );
};
