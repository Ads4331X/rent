import { formatNepaliDate } from "@/lib/nepaliCalendar";
import { useTheme } from "@/lib/ThemeContext";
import {
  NotificationRecord,
  clearNotifications,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/settingsServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import Feather from "@expo/vector-icons/Feather";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function NotificationCenterScreen() {
  const { palette } = useTheme();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await getNotifications();
    setItems(Array.isArray(res.data) ? res.data : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unread = items.filter((n) => !n.read).length;

  const toggleRead = async (item: NotificationRecord) => {
    setItems((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: !n.read } : n)),
    );
    await markNotificationRead(item.id, !item.read);
  };

  const markAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllNotificationsRead();
  };

  const clearAll = () => {
    Alert.alert("Clear notifications", "Remove all notifications?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: async () => {
          await clearNotifications();
          setItems([]);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <View className="px-4 pt-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <AntDesign name="arrow-left" size={24} color={palette.text} />
          </Pressable>
          <Text style={{ color: palette.text }} className="text-2xl font-bold">
            Notifications
          </Text>
          {unread > 0 && (
            <View
              style={{ backgroundColor: palette.primary, borderRadius: 10 }}
              className="px-2 py-0.5"
            >
              <Text className="text-white text-[11px] font-bold">{unread}</Text>
            </View>
          )}
        </View>
        {items.length > 0 && (
          <Pressable onPress={clearAll} hitSlop={8}>
            <Feather name="trash-2" size={18} color={palette.danger} />
          </Pressable>
        )}
      </View>

      {items.length > 0 && (
        <Pressable onPress={markAll} className="px-4 mt-3">
          <Text style={{ color: palette.primary }} className="text-sm font-medium">
            Mark all as read
          </Text>
        </Pressable>
      )}

      <ScrollView
        className="px-4 mt-3"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {loading ? (
          <ActivityIndicator color={palette.primary} style={{ marginTop: 40 }} />
        ) : items.length === 0 ? (
          <View className="items-center justify-center py-20">
            <Feather name="bell" size={28} color={palette.muted} />
            <Text style={{ color: palette.subtext }} className="mt-3">
              No notifications yet.
            </Text>
          </View>
        ) : (
          <View className="gap-2">
            {items.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => toggleRead(item)}
                style={{
                  backgroundColor: palette.surface,
                  borderColor: item.read ? palette.border : palette.primary,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 14,
                  flexDirection: "row",
                  gap: 12,
                }}
              >
                <View
                  style={{
                    backgroundColor: palette.primarySoft,
                    borderRadius: 10,
                    padding: 9,
                    alignSelf: "flex-start",
                  }}
                >
                  <Feather
                    name={item.read ? "bell" : "bell"}
                    size={16}
                    color={palette.primary}
                  />
                </View>
                <View className="flex-1">
                  <View className="flex-row items-center justify-between">
                    <Text style={{ color: palette.text }} className="font-semibold flex-1 pr-2">
                      {item.title}
                    </Text>
                    {!item.read && (
                      <View
                        style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.primary }}
                      />
                    )}
                  </View>
                  {!!item.body && (
                    <Text style={{ color: palette.subtext }} className="text-sm mt-1">
                      {item.body}
                    </Text>
                  )}
                  <Text style={{ color: palette.muted }} className="text-[11px] mt-2">
                    {formatNepaliDate(item.createdAt)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
