import { supabase } from "@/lib/supabase";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

export default function Header() {
  const [username, setUsername] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);

  useEffect(() => {
    const getUserInfo = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;

      const metadata = session.user.user_metadata;

      // OAuth users (Google, GitHub, Facebook) have these in metadata
      if (metadata?.user_name || metadata?.full_name) {
        setUsername(metadata.user_name ?? metadata.full_name);
        setProfilePic(metadata.avatar_url ?? null);
        return;
      }

      // Email/password users — fetch from public.users table
      const { data, error } = await supabase
        .from("users")
        .select("username")
        .eq("id", session.user.id)
        .single();

      if (!error && data?.username) {
        setUsername(data.username);
      }
    };

    getUserInfo();
  }, []);

  return (
    <View className="px-4 pt-2 pb-3 border-b border-slate-800 bg-slate-950">
      <View className="flex-row justify-between items-center">
        <View className="flex-row items-center gap-3">
          {profilePic ? (
            <Image style={{ width: 36, height: 36, borderRadius: 18 }} source={{ uri: profilePic }} cachePolicy="memory-disk" />
          ) : (
            <View className="rounded-full bg-rose-500/20 border border-rose-500/30 w-9 h-9 items-center justify-center">
              <Text className="text-rose-400 text-sm font-bold">{username ? username[0].toUpperCase() : "?"}</Text>
            </View>
          )}
          <View>
            <Text className="text-slate-400 text-xs">Welcome back</Text>
            <Text className="text-white font-semibold text-base">{username || "Owner"}</Text>
          </View>
        </View>
        <Pressable className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2" onPress={() => supabase.auth.signOut()}>
          <Text className="text-slate-200 text-xs font-medium">Logout</Text>
        </Pressable>
      </View>
      <View className="flex-row gap-2 mt-3">
        <Pressable onPress={() => router.push("/reports")} className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2">
          <Text className="text-slate-200 text-xs font-medium">Reports</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/profile")} className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2">
          <Text className="text-slate-200 text-xs font-medium">Profile</Text>
        </Pressable>
      </View>
    </View>
  );
}
