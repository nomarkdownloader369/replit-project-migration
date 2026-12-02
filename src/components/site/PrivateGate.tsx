import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Loader2, Lock } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
const PUBLIC_PATHS = ["/login", "/reset-password"];
/** UX only. Database policies and server middleware remain the security boundary. */
export function PrivateGate({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth(); const { pathname } = useLocation(); const { lang } = useI18n(); const ar = lang === "ar";
  if (PUBLIC_PATHS.includes(pathname)) return <>{children}</>;
  if (!ready) return <div role="status" className="flex min-h-[50vh] items-center justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>;
  if (!user) return <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center"><Lock className="size-8 text-primary" /><h1 className="font-display text-2xl font-bold uppercase">{ar ? "موقع خاص" : "Private website"}</h1><p className="text-sm text-muted-foreground">{ar ? "سجّل الدخول للوصول إلى PureXDark." : "Sign in to access PureXDark."}</p><Button asChild><Link to="/login" search={{ redirect: pathname, reason: undefined }}>{ar ? "تسجيل الدخول" : "Sign in"}</Link></Button></div>;
  return <>{children}</>;
}
