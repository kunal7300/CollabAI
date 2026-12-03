import type { Metadata } from "next";
import { connection } from "next/server";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import { authConfigured } from "../lib/auth-config";
import "./globals.css";
import "./ui.css";
export const metadata: Metadata = {
  title: "CollabAI",
  description: "An AI whiteboard for ideas, systems, and strategy.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) await connection();
  const content = (
    <>
      {children}
      <Toaster richColors position="bottom-right" />
    </>
  );
  return (
    <html lang="en">
      <body>
        {authConfigured ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/dashboard"
            signUpFallbackRedirectUrl="/dashboard"
          >
            {content}
          </ClerkProvider>
        ) : (
          content
        )}
      </body>
    </html>
  );
}
