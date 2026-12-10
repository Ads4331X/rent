import { InputEmail } from "@/components/ui/input/InputEmail";
import { resetPassword } from "@/services/authServices";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (loading) return;
    if (!email) {
      setError("Email is required");
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError("Please enter a valid email address");
      return;
    }
    setError("");
    setLoading(true);
    const result = await resetPassword(email);
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Failed to send reset link");
      return;
    }
    setSuccess("Password reset link sent to your email.");
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900 px-6 py-4">
      <View className="mb-8 mt-4">
        <Text className="text-center text-xs font-bold uppercase tracking-[6px] text-rose-500">
          Rent Tracker
        </Text>
        <Text className="mt-3 text-center text-3xl font-bold text-slate-100">
          Forgot Password
        </Text>
        <Text className="mt-1 text-center text-sm text-slate-500">
          Enter your email to receive a reset link
        </Text>
      </View>

      <View className="rounded-3xl border border-slate-700 bg-slate-800 p-6">
        <View className="gap-5">
          <InputEmail value={email} onChangeText={setEmail} />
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
                Send Reset Link
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <View className="flex-1 flex-row items-center justify-center">
        <Pressable onPress={() => router.replace("/auth/Login")}>
          <Text className="font-semibold text-rose-400">Back to Login</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
