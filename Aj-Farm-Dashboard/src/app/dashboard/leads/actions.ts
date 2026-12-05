"use server";

import { getMasterSession } from "@/lib/session";
import { CONTACT_STATUSES, setContactStatus } from "@/lib/contacts";
import type { ContactStatus } from "@/lib/types";

/** Super admin only: mark a contact request new / contacted / closed. */
export async function updateContactStatus(id: number, status: ContactStatus): Promise<{ error: string | null }> {
  const session = await getMasterSession();
  if (!session) return { error: "Only the super admin can do this." };
  if (!CONTACT_STATUSES.includes(status)) return { error: "Unknown status." };
  try {
    return (await setContactStatus(id, status)) ? { error: null } : { error: "That request no longer exists." };
  } catch (e) {
    console.error("[contacts]", (e as Error).message);
    return { error: "Can't save right now. Try again." };
  }
}
