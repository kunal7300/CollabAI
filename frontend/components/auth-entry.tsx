import { SignIn, SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { authConfigured } from "../lib/auth-config";
import { Brand } from "./brand";
export function AuthEntry({ register = false }: { register?: boolean }) {
  return (
    <main className="message">
      <Brand />
      {authConfigured ? (
        register ? (
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
            fallbackRedirectUrl="/dashboard"
          />
        ) : (
          <SignIn
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/dashboard"
          />
        )
      ) : (
        <>
          <h1>Account setup required</h1>
          <p>
            To open a private board, configure this installation’s Clerk
            application. The local setup guide lists the environment variables.
          </p>
          <Link className="ui-button" href="/">
            Back to CollabAI
          </Link>
        </>
      )}
    </main>
  );
}
