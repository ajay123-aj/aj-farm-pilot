import type { Role } from "@/lib/types";

/** Pages each role can open from the account menu / boards page. */
export function accountLinks(role: Role): { href: string; label: string }[] {
  // Boards are added / edited from the ⋮ menu on /dashboard, so there is no boards page link
  if (role === "client") return [];
  const links = [
    { href: "/dashboard/users", label: role === "master" ? "Users & clients" : "Clients" },
  ];
  if (role === "master") {
    links.push(
      { href: "/dashboard/models", label: "Board models" },
      { href: "/dashboard/leads", label: "Visitors & leads" },
      { href: "/dashboard/activity", label: "All activity" },
    );
  }
  return links;
}

export const roleName = (role: Role) => (role === "master" ? "super admin" : role === "admin" ? "sub-admin" : "client");
