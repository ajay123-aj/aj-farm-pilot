import { redirect } from "next/navigation";

/** Old "Manage boards" page: adding, editing and deleting boards now happens on /dashboard (⋮ menu on each card). */
export default function ManageBoardsPage() {
  redirect("/dashboard");
}
