import { supabase } from "@/lib/supabase";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// Configure how notifications are presented while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/* -------------------------
   PERMISSIONS & TOKEN
-------------------------- */
export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === "web") return null;

  if (!Device.isDevice) {
    console.warn("Push notifications require a physical device.");
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) return null;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;

  // Store the token against the current user so we can send reminders.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) {
    await supabase.from("user_push_tokens").upsert({
      user_id: session.user.id,
      token,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    });
  }

  return token;
}

/* -------------------------
   SCHEDULE RENT REMINDERS
-------------------------- */
export async function scheduleRentReminder({
  title,
  body,
  date,
  id,
}: {
  title: string;
  body: string;
  date: Date;
  id?: string;
}) {
  const trigger = {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
  } as any;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { id } },
    trigger,
  });
}

export async function scheduleMonthlyRentReminder(
  floorName: string,
  dayOfMonth: number,
) {
  const now = new Date();
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Rent Reminder 🏠",
      body: `${floorName} rent is due. Please collect the rent!`,
      data: { floorName },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
      hour: 10,
      minute: 0,
      day: Math.max(1, Math.min(dayOfMonth, 31)),
      repeats: true,
    } as any,
  });
}

export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/* -------------------------
   CHANNEL (Android)
-------------------------- */
export function configureAndroidChannel() {
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync("rent-reminders", {
      name: "Rent Reminders",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
}
