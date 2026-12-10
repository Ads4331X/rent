import { supabase } from "@/lib/supabase";

/* -------------------------
   CREATE / UPDATE PROFILE
-------------------------- */
type CreateProfileParams = {
  userId: string;
  username: string;
  email: string;
};

export const createUserProfile = async ({
  userId,
  username,
  email,
}: CreateProfileParams) => {
  if (!userId) {
    return { success: false, error: "userId is required" };
  }

  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("users")
      .update({ username, email })
      .eq("id", userId);

    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase.from("users").insert({
      id: userId,
      username,
      email,
    });

    if (error) return { success: false, error: error.message };
  }

  return { success: true };
};

/* -------------------------
   UPDATE PROFILE
-------------------------- */
export const updateUserProfile = async (
  userId: string,
  fields: {
    username?: string;
    email?: string;
    phone?: string;
    profilePic?: string;
  },
) => {
  if (!userId) return { success: false, error: "userId is required" };

  const update: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (fields.username !== undefined) update.username = fields.username;
  if (fields.email !== undefined) update.email = fields.email;
  if (fields.phone !== undefined) update.phone = fields.phone;
  if (fields.profilePic !== undefined) update.profile_pic = fields.profilePic;

  const { error } = await supabase
    .from("users")
    .update(update)
    .eq("id", userId);
  if (error) return { success: false, error: error.message };

  // Also update auth metadata so Header reads the new username
  if (fields.username !== undefined) {
    await supabase.auth.updateUser({ data: { user_name: fields.username } });
  }

  return { success: true };
};

/* -------------------------
   GET PROFILE
-------------------------- */
export const getUserProfile = async (userId: string) => {
  if (!userId) {
    return { success: false, error: "userId is required" };
  }

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) return { success: false, error: error.message };

  return { success: true, data };
};
