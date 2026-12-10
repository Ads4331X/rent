import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/ThemeContext";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function Header() {
  const { palette } = useTheme();
  const [username, setUsername] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [initials, setInitials] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const getUserInfo = async () => {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;

        const metadata = session.user.user_metadata ?? {};

        // OAuth providers (Google, GitHub, Facebook) expose these in metadata
        let name: string =
          metadata.user_name ?? metadata.full_name ?? metadata.name ?? "";
        let pic: string | null = metadata.avatar_url ?? metadata.picture ?? null;

        // Email/password users — read from public.users (may not exist yet)
        const { data } = await supabase
          .from("users")
          .select("username, profile_pic")
          .eq("id", session.user.id)
          .maybeSingle();

        if (data?.username) name = data.username;
        if (data?.profile_pic) pic = data.profile_pic;

        // Last resort: derive a name from the email address
        if (!name && session.user.email) {
          name = session.user.email.split("@")[0];
        }

        if (!active) return;
        setUsername(name);
        setProfilePic(pic);
        setInitials(getInitials(name));
      };

      getUserInfo();
      return () => {
        active = false;
      };
    }, []),
  );

  const chipStyle = {
    backgroundColor: palette.surfaceAlt,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  } as const;

  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: palette.border,
        backgroundColor: palette.background,
      }}
    >
      <View className="flex-row justify-between items-center">
        <View className="flex-row items-center gap-3">
          {profilePic ? (
            <Image
              style={{ width: 36, height: 36, borderRadius: 18 }}
              source={{ uri: profilePic }}
              cachePolicy="memory-disk"
            />
          ) : (
            <View
              style={{
                backgroundColor: palette.primarySoft,
                borderColor: palette.border,
                borderWidth: 1,
              }}
              className="rounded-full w-9 h-9 items-center justify-center"
            >
              <Text style={{ color: palette.primary }} className="text-sm font-bold">
                {initials || "?"}
              </Text>
            </View>
          )}
          <View>
            <Text style={{ color: palette.subtext }} className="text-xs">
              Welcome back
            </Text>
            <Text style={{ color: palette.text }} className="font-semibold text-base">
              {username || "Owner"}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => supabase.auth.signOut()}
          style={{ ...chipStyle, paddingHorizontal: 12 }}
        >
          <Text style={{ color: palette.subtext }} className="text-xs font-medium">
            Logout
          </Text>
        </Pressable>
      </View>
      <View className="flex-row gap-2 mt-3">
        <Pressable onPress={() => router.push("/reports")} style={chipStyle}>
          <Text style={{ color: palette.subtext }} className="text-xs font-medium">
            Reports
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push("/profile")} style={chipStyle}>
          <Text style={{ color: palette.subtext }} className="text-xs font-medium">
            Profile
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push("/settings")} style={chipStyle}>
          <Text style={{ color: palette.subtext }} className="text-xs font-medium">
            Settings
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
