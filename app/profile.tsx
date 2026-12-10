import { supabase } from "@/lib/supabase";
import { getUserProfile, updateUserProfile } from "@/services/userServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FIELDS = ["username", "email", "phone"];

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function ProfileScreen() {
  const [form, setForm] = useState<Record<string, string>>({
    username: "",
    email: "",
    phone: "",
  });
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setLoading(false);
        return;
      }

      const metadata = session.user.user_metadata ?? {};
      const res = await getUserProfile(session.user.id);

      if (res.success && res.data) {
        setForm({
          username: res.data.username ?? "",
          email: res.data.email ?? session.user.email ?? "",
          phone: String(res.data.phone ?? ""),
        });
        setProfilePic(res.data.profile_pic ?? metadata.avatar_url ?? null);
      } else {
        // No public.users row yet — fall back to auth details
        const fallbackName =
          metadata.user_name ??
          metadata.full_name ??
          metadata.name ??
          session.user.email?.split("@")[0] ??
          "";
        setForm({
          username: fallbackName,
          email: session.user.email ?? "",
          phone: "",
        });
        setProfilePic(metadata.avatar_url ?? null);
      }

      setLoading(false);
    })();
  }, []);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      setSaving(false);
      return;
    }
    const res = await updateUserProfile(session.user.id, {
      username: form.username,
      email: form.email,
      phone: form.phone,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error ?? "Failed to update profile");
      return;
    }
    setSuccess("Profile updated successfully.");
  };

  const initials = getInitials(form.username);

  return (
    <SafeAreaView className="flex-1 bg-slate-900">
      <View className="px-4 pt-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()}>
          <AntDesign name="arrow-left" size={24} color="white" />
        </Pressable>
        <Text className="text-white text-2xl font-bold">Profile</Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
      ) : (
        <View className="px-4 gap-4 mt-6">
          <View className="items-center">
            {profilePic ? (
              <Image
                style={{ width: 88, height: 88, borderRadius: 44 }}
                source={{ uri: profilePic }}
                cachePolicy="memory-disk"
              />
            ) : (
              <View className="w-[88px] h-[88px] rounded-full bg-rose-500/20 border border-rose-500/30 items-center justify-center">
                <Text className="text-rose-400 text-2xl font-bold">
                  {initials || "?"}
                </Text>
              </View>
            )}
            <Text className="text-white font-semibold text-lg mt-3">
              {form.username || "Owner"}
            </Text>
          </View>

          {FIELDS.map((key) => (
            <View key={key}>
              <Text className="text-slate-300 text-sm mb-1 capitalize">
                {key}
              </Text>
              <TextInput
                value={form[key]}
                onChangeText={(t) => setForm((f) => ({ ...f, [key]: t }))}
                placeholderTextColor="#475569"
                autoCapitalize="none"
                keyboardType={key === "phone" ? "phone-pad" : "default"}
                className="bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 text-white"
              />
            </View>
          ))}

          <Pressable
            onPress={handleSave}
            disabled={saving}
            className="bg-rose-600 rounded-2xl py-4 items-center mt-2 disabled:opacity-50"
          >
            {saving ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-white font-bold">Save Profile</Text>
            )}
          </Pressable>

          {!!error && <Text className="text-red-500">{error}</Text>}
          {!!success && <Text className="text-emerald-400">{success}</Text>}
        </View>
      )}
    </SafeAreaView>
  );
}
