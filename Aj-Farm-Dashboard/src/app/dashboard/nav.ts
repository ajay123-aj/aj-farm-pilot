import type { Role } from "@/lib/types";

/** Pages each role can open from the account menu / boards page. */
export function accountLinks(role: Role): { href: string; label: string }[] {
  if (role === "client") return [{ href: "/dashboard/boards", label: "My boards" }];
  const links = [
    { href: "/dashboard/boards", label: "Manage boards" },
    { href: "/dashboard/users", label: role === "master" ? "Users & clients" : "Clients" },
  ];
  if (role === "master") {
    links.push({ href: "/dashboard/leads", label: "Visitors & leads" }, { href: "/dashboard/activity", label: "All activity" });
  }
  return links;
}

export const roleName = (role: Role) => (role === "master" ? "super admin" : role === "admin" ? "sub-admin" : "client");
