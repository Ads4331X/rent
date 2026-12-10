import { supabase } from "@/lib/supabase";

/* -------------------------
   MULTIPLE PROPERTIES
-------------------------- */

export const getProperties = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("properties")
    .select(`*, floors (id, name)`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  return {
    success: true,
    data: (data ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      address: p.address ?? null,
      floors: p.floors ?? [],
      floorCount: p.floors?.length ?? 0,
      createdAt: p.created_at,
    })),
  };
};

export const createProperty = async (name: string, address?: string) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  const { data, error } = await supabase
    .from("properties")
    .insert({ owner_id: session.user.id, name, address })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505")
      return {
        success: false,
        error: "A property with this name already exists",
      };
    return { success: false, error: error.message };
  }

  return { success: true, data: { id: data.id } };
};

export const updateProperty = async (
  id: number,
  fields: { name?: string; address?: string },
) => {
  const { error } = await supabase
    .from("properties")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const deleteProperty = async (id: number) => {
  const { error } = await supabase.from("properties").delete().eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

/** Assign a floor to a property when it's created. */
export const getFloorProperties = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("properties")
    .select(`id, name`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  return { success: true, data: data ?? [] };
};
