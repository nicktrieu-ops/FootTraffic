import React from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { CATEGORIES } from "../services/crowdEngine";
import { PlaceCategory } from "../types/place";

interface SearchHeaderProps {
  searchQuery: string;
  onChangeSearch: (text: string) => void;
  onSubmitSearch: () => void;
  selectedCategory: PlaceCategory;
  onSelectCategory: (category: PlaceCategory) => void;
  onLocateMe: () => void;
  isLiveGoogle: boolean;
  onOpenSettings: () => void;
  isLoading: boolean;
  showCategories?: boolean;
}

const ICON_MAP: Record<string, keyof typeof Feather.glyphMap> = {
  compass: "compass",
  coffee: "coffee",
  utensils: "disc",
  camera: "camera",
  landmark: "award",
  "shopping-bag": "shopping-bag",
  "graduation-cap": "book",
  trees: "sun",
  dumbbell: "activity",
  "book-open": "book-open",
  moon: "moon",
  train: "navigation",
};

export const SearchBarPill: React.FC<
  Pick<
    SearchHeaderProps,
    | "searchQuery"
    | "onChangeSearch"
    | "onSubmitSearch"
    | "onLocateMe"
    | "isLiveGoogle"
    | "onOpenSettings"
    | "isLoading"
  >
> = ({
  searchQuery,
  onChangeSearch,
  onSubmitSearch,
  onLocateMe,
  isLiveGoogle,
  onOpenSettings,
  isLoading,
}) => (
  <View
    className="flex-row items-center bg-white rounded-full px-4 py-2.5 border border-slate-200/80"
    style={{
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    }}
  >
    <View className="w-6 h-6 rounded-full bg-[#e8f0fe] items-center justify-center">
      <Feather name="map-pin" size={13} color="#1a73e8" />
    </View>
    <TextInput
      value={searchQuery}
      onChangeText={onChangeSearch}
      onSubmitEditing={onSubmitSearch}
      returnKeyType="search"
      placeholder="Search any city, attraction, coffee..."
      placeholderTextColor="#5f6368"
      className="flex-1 ml-2.5 text-sm text-[#202124] font-normal"
    />
    {searchQuery.length > 0 && (
      <Pressable
        onPress={() => onChangeSearch("")}
        className="p-1 mr-1 rounded-full active:bg-slate-100"
        accessibilityLabel="Clear search"
      >
        <Feather name="x" size={16} color="#5f6368" />
      </Pressable>
    )}

    <View className="w-[1px] h-5 bg-slate-200 mx-1.5" />

    <Pressable
      onPress={onLocateMe}
      className="p-1.5 rounded-full active:bg-slate-100 mr-1"
      accessibilityLabel="Use my location"
    >
      <Feather name="crosshair" size={16} color="#1a73e8" />
    </Pressable>

    <Pressable
      onPress={onOpenSettings}
      className={`flex-row items-center px-2.5 py-1 rounded-full border ${
        isLiveGoogle
          ? "bg-emerald-50 border-emerald-200"
          : "bg-[#f8f9fa] border-slate-200"
      }`}
      accessibilityLabel="Configure Google Places API key"
    >
      <View
        className={`w-2 h-2 rounded-full mr-1.5 ${
          isLiveGoogle ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      <Text
        className={`text-[11px] font-semibold ${
          isLiveGoogle ? "text-emerald-800" : "text-[#3c4043]"
        }`}
      >
        {isLoading ? "Syncing…" : isLiveGoogle ? "Live" : "Demo"}
      </Text>
    </Pressable>
  </View>
);

export const CategoryChipsRow: React.FC<{
  selectedCategory: PlaceCategory;
  onSelectCategory: (category: PlaceCategory) => void;
}> = ({ selectedCategory, onSelectCategory }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={{ gap: 8, paddingRight: 16, paddingVertical: 2 }}
  >
    {CATEGORIES.map((cat) => {
      const active = selectedCategory === cat.id;
      const iconName = ICON_MAP[cat.icon] ?? "map-pin";
      return (
        <Pressable
          key={cat.id}
          onPress={() => onSelectCategory(cat.id)}
          className={`flex-row items-center px-3.5 py-1.5 rounded-full border ${
            active
              ? "bg-[#e8f0fe] border-[#aecbfa]"
              : "bg-white border-slate-200/80"
          }`}
          style={{
            shadowColor: "#000",
            shadowOpacity: 0.08,
            shadowRadius: 4,
            shadowOffset: { width: 0, height: 1 },
            elevation: 2,
          }}
        >
          <Feather
            name={iconName}
            size={13}
            color={active ? "#1967d2" : "#5f6368"}
          />
          <Text
            className={`ml-1.5 text-xs font-medium ${
              active ? "text-[#1967d2]" : "text-[#3c4043]"
            }`}
          >
            {cat.label}
          </Text>
        </Pressable>
      );
    })}
  </ScrollView>
);

export const SearchHeader: React.FC<SearchHeaderProps> = ({
  showCategories = true,
  ...props
}) => {
  return (
    <View className="w-full gap-2.5">
      <SearchBarPill
        searchQuery={props.searchQuery}
        onChangeSearch={props.onChangeSearch}
        onSubmitSearch={props.onSubmitSearch}
        onLocateMe={props.onLocateMe}
        isLiveGoogle={props.isLiveGoogle}
        onOpenSettings={props.onOpenSettings}
        isLoading={props.isLoading}
      />
      {showCategories && (
        <CategoryChipsRow
          selectedCategory={props.selectedCategory}
          onSelectCategory={props.onSelectCategory}
        />
      )}
    </View>
  );
};
