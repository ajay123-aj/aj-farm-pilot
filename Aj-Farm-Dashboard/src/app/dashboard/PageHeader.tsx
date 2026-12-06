import type { Session } from "@/lib/session";
import { AppHeader, Breadcrumb } from "./AppHeader";

/**
 * Header for the admin pages (users, leads, activity): the shared top bar plus
 * the breadcrumb "▦ All boards › [parents ›] <title>" under it.
 */
export function PageHeader({ session, title, parents }: {
  session: Pick<Session, "user" | "role">;
  title: string;
  parents?: { label: string; href: string }[];
}) {
  return (
    <AppHeader section={title} logoHref="/dashboard" user={session.user} role={session.role}>
      <Breadcrumb current={{ name: title }} parents={parents} />
    </AppHeader>
  );
}
