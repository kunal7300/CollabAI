import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import { authConfigured } from "./lib/auth-config";
const protectedRoute = createRouteMatcher(["/dashboard(.*)", "/workspace(.*)"]);
const handler = clerkMiddleware(
  async (auth, req) => {
    if (protectedRoute(req)) {
      const session = await auth();
      if (!session.userId) return session.redirectToSignIn();
    }
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);
export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (authConfigured) return handler(req, event);
  if (protectedRoute(req))
    return NextResponse.redirect(new URL("/sign-in", req.url));
  return NextResponse.next();
}
export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|png|svg|jpe?g|ico|woff2?)).*)",
  ],
};
