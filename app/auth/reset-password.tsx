import { InputPassword } from "@/components/ui/input/InputPassword";
import { updatePassword } from "@/services/authServices";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (loading) return;
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setLoading(true);
    const result = await updatePassword(password);
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Failed to update password");
      return;
    }
    setSuccess("Password updated. Please log in.");
    setTimeout(() => router.replace("/auth/Login"), 1500);
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900 px-6 py-4">
      <View className="mb-8 mt-4">
        <Text className="text-center text-xs font-bold uppercase tracking-[6px] text-rose-500">
          Rent Tracker
        </Text>
        <Text className="mt-3 text-center text-3xl font-bold text-slate-100">
          Reset Password
        </Text>
        <Text className="mt-1 text-center text-sm text-slate-500">
          Enter your new password
        </Text>
      </View>

      <View className="rounded-3xl border border-slate-700 bg-slate-800 p-6">
        <View className="gap-5">
          <InputPassword
            label="New Password"
            placeholder="Enter new password"
            icon="lock"
            value={password}
            onChangeText={setPassword}
            secure={true}
          />
          <InputPassword
            label="Confirm Password"
            placeholder="Confirm new password"
            icon="lock"
            value={confirm}
            onChangeText={setConfirm}
            secure={true}
          />
          {!!error && <Text className="text-red-500">{error}</Text>}
          {!!success && <Text className="text-emerald-400">{success}</Text>}

          <Pressable
            onPress={handleSubmit}
            disabled={loading}
            className="mt-1 rounded-2xl bg-rose-600 p-4 active:opacity-80 disabled:opacity-50"
          >
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-center text-base font-bold text-white">
                Update Password
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
