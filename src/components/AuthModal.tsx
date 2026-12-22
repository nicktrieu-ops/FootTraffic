import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  AuthUser,
  formatFirebaseAuthError,
  isFirebaseConfigured,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../services/firebaseAuth";

interface AuthModalProps {
  visible: boolean;
  reason?: string | null;
  onSuccess?: (user: AuthUser) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  visible,
  reason,
  onSuccess,
  onClose,
}) => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = isFirebaseConfigured();

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setLoading(true);
    try {
      const user =
        mode === "signin"
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password);
      setPassword("");
      onSuccess?.(user);
      onClose();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const user = await signInWithGoogle();
      onSuccess?.(user);
      onClose();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        className="flex-1 bg-black/45 items-center justify-center px-4"
      >
        <Pressable
          onPress={() => {}}
          className="w-full max-w-sm bg-white rounded-3xl p-6 border border-slate-200"
          style={{
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 20,
            elevation: 12,
          }}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <View className="w-8 h-8 rounded-full bg-[#1a73e8] items-center justify-center">
                <Feather name="user" size={16} color="#ffffff" />
              </View>
              <Text className="text-lg font-semibold text-[#202124]">
                {mode === "signin" ? "Log in to FootTraffic" : "Create Account"}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="p-2 rounded-full active:bg-slate-100"
              accessibilityLabel="Close login dialog"
            >
              <Feather name="x" size={18} color="#5f6368" />
            </Pressable>
          </View>

          <Text className="text-xs text-[#5f6368] mt-1.5">
            {reason ?? "Sign in securely with Firebase to sync your account."}
          </Text>

          {!configured && (
            <View className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
              <Text className="text-[11px] font-semibold text-amber-900">
                Firebase setup required
              </Text>
              <Text className="text-[11px] text-amber-800 mt-0.5 leading-4">
                Add EXPO_PUBLIC_FIREBASE_API_KEY, AUTH_DOMAIN, PROJECT_ID, and
                APP_ID to your environment variables (Vercel / .env) and enable
                Google or Email/Password sign-in in Firebase Console.
              </Text>
            </View>
          )}

          {/* Google Sign-In */}
          <Pressable
            onPress={handleGoogle}
            disabled={loading || !configured}
            className={`mt-4 py-2.5 px-4 rounded-full border border-slate-300 flex-row items-center justify-center ${
              configured ? "bg-white active:bg-slate-50" : "bg-slate-100 opacity-60"
            }`}
          >
            <Feather name="chrome" size={15} color="#1a73e8" />
            <Text className="text-sm font-medium text-[#202124] ml-2">
              Continue with Google
            </Text>
          </Pressable>

          {/* Divider */}
          <View className="flex-row items-center my-4">
            <View className="flex-1 h-px bg-slate-200" />
            <Text className="mx-3 text-[11px] text-[#70757a] uppercase">or</Text>
            <View className="flex-1 h-px bg-slate-200" />
          </View>

          {/* Email / Password */}
          <View className="gap-2.5">
            <View>
              <Text className="text-[11px] font-medium text-[#5f6368] mb-1">
                Email
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor="#9aa0a6"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#202124]"
              />
            </View>

            <View>
              <Text className="text-[11px] font-medium text-[#5f6368] mb-1">
                Password
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor="#9aa0a6"
                onSubmitEditing={handleSubmit}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#202124]"
              />
            </View>
          </View>

          {error && (
            <View className="mt-3 p-2.5 rounded-xl bg-red-50 border border-red-200">
              <Text className="text-xs text-red-700">{error}</Text>
            </View>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={loading || !configured}
            className={`mt-4 py-2.5 rounded-full items-center justify-center flex-row ${
              configured
                ? "bg-[#1a73e8] active:bg-[#1558b0]"
                : "bg-slate-300"
            }`}
          >
            {loading && <ActivityIndicator size="small" color="#ffffff" className="mr-2" />}
            <Text className="text-sm font-semibold text-white">
              {mode === "signin" ? "Sign in" : "Create account"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setMode((m) => (m === "signin" ? "signup" : "signin"));
              setError(null);
            }}
            className="mt-3 items-center py-1"
          >
            <Text className="text-xs text-[#1a73e8] font-medium">
              {mode === "signin"
                ? "Don't have an account? Sign up"
                : "Already have an account? Sign in"}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
