import React, { useRef } from "react";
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
  userTier: "free" | "pro";
  onToggleTier: () => void;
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
    | "userTier"
    | "onToggleTier"
    | "isLoading"
  >
> = ({
  searchQuery,
  onChangeSearch,
  onSubmitSearch,
  onLocateMe,
  userTier,
  onToggleTier,
  isLoading,
}) => (
  <View
    className="flex-row items-center bg-white rounded-full px-4 py-2.5"
    style={{
      shadowColor: "#000",
      shadowOpacity: 0.16,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 5,
    }}
  >
    <Feather name="search" size={17} color="#5f6368" />
    <TextInput
      value={searchQuery}
      onChangeText={onChangeSearch}
      onSubmitEditing={onSubmitSearch}
      returnKeyType="search"
      placeholder="Search any city or place..."
      placeholderTextColor="#70757a"
      className="flex-1 ml-3 text-sm text-[#202124] font-normal"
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
      onPress={onToggleTier}
      className={`flex-row items-center px-2.5 py-1 rounded-full ${
        userTier === "pro" ? "bg-indigo-600" : "bg-[#f1f3f4]"
      }`}
      accessibilityLabel={`Current plan: ${userTier}. Tap to toggle Free or Pro`}
    >
      <View
        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
          userTier === "pro" ? "bg-emerald-300" : "bg-slate-400"
        }`}
      />
      <Text
        className={`text-[11px] font-semibold ${
          userTier === "pro" ? "text-white" : "text-[#3c4043]"
        }`}
      >
        {isLoading ? "Syncing…" : userTier === "pro" ? "Pro" : "Free"}
      </Text>
    </Pressable>
  </View>
);

export const CategoryChipsRow: React.FC<{
  selectedCategory: PlaceCategory;
  onSelectCategory: (category: PlaceCategory) => void;
}> = ({ selectedCategory, onSelectCategory }) => {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const offsetRef = useRef(0);

  const handleScrollRight = () => {
    const next = offsetRef.current + 260;
    scrollRef.current?.scrollTo({ x: next, animated: true });
    offsetRef.current = next;
  };

  return (
    <View className="flex-row items-center max-w-full">
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => {
          offsetRef.current = e.nativeEvent.contentOffset.x;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ gap: 8, paddingRight: 12, paddingVertical: 4 }}
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          const iconName = ICON_MAP[cat.icon] ?? "map-pin";
          return (
            <Pressable
              key={cat.id}
              onPress={() => onSelectCategory(cat.id)}
              className={`flex-row items-center px-3.5 py-2 rounded-full ${
                active ? "bg-[#e8f0fe]" : "bg-white"
              }`}
              style={{
                shadowColor: "#000",
                shadowOpacity: 0.14,
                shadowRadius: 5,
                shadowOffset: { width: 0, height: 1 },
                elevation: 3,
              }}
            >
              <Feather
                name={iconName}
                size={14}
                color={active ? "#1967d2" : "#202124"}
              />
              <Text
                className={`ml-1.5 text-[13px] font-medium ${
                  active ? "text-[#1967d2]" : "text-[#202124]"
                }`}
              >
                {cat.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        onPress={handleScrollRight}
        className="w-8 h-8 rounded-full bg-white items-center justify-center ml-1.5"
        style={{
          shadowColor: "#000",
          shadowOpacity: 0.16,
          shadowRadius: 5,
          shadowOffset: { width: 0, height: 1 },
          elevation: 3,
        }}
        accessibilityLabel="More categories"
      >
        <Feather name="chevron-right" size={16} color="#3c4043" />
      </Pressable>
    </View>
  );
};

export const SearchHeader: React.FC<SearchHeaderProps> = ({
  showCategories = true,
  ...props
}) => {
  return (
    <View className="w-full gap-2">
      <SearchBarPill
        searchQuery={props.searchQuery}
        onChangeSearch={props.onChangeSearch}
        onSubmitSearch={props.onSubmitSearch}
        onLocateMe={props.onLocateMe}
        userTier={props.userTier}
        onToggleTier={props.onToggleTier}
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
