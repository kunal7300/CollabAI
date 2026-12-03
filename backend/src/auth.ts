import { createClerkClient, verifyToken } from "@clerk/backend";
import { eq } from "drizzle-orm";
import { users } from "./db/schema.js";
import type { Database } from "./db/index.js";
import { HttpError } from "./middleware/errors.js";
import type { Environment } from "./config/env.js";
export type Identity = {
  clerkId: string;
  name: string;
  email: string;
  imageUrl: string | null;
};
export function clerkIdentity(env: Environment) {
  const client = env.CLERK_SECRET_KEY
    ? createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
    : undefined;
  const profiles = new Map<string, { identity: Identity; expires: number }>();
  return async (token: string): Promise<Identity> => {
    if (!client || !env.CLERK_SECRET_KEY)
      throw new HttpError(
        503,
        "AUTH_UNAVAILABLE",
        "Account sign-in needs configuration.",
      );
    let subject: string;
    try {
      const claims = await verifyToken(token, {
        secretKey: env.CLERK_SECRET_KEY,
        authorizedParties: [env.FRONTEND_ORIGIN],
      });
      if (!claims.sub || !claims.sid || claims.azp !== env.FRONTEND_ORIGIN)
        throw new Error("Invalid session");
      subject = claims.sub;
    } catch {
      throw new HttpError(401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const cached = profiles.get(subject);
    if (cached && cached.expires > Date.now()) return cached.identity;
    const account = await client.users.getUser(subject);
    const identity: Identity = {
      clerkId: account.id,
      name:
        [account.firstName, account.lastName].filter(Boolean).join(" ") ||
        account.username ||
        "Member",
      email:
        account.emailAddresses.find(
          (e) => e.id === account.primaryEmailAddressId,
        )?.emailAddress || "",
      imageUrl: account.imageUrl,
    };
    if (profiles.size >= 1024) profiles.delete(profiles.keys().next().value!);
    profiles.set(subject, { identity, expires: Date.now() + 300000 });
    return identity;
  };
}
export async function syncUser(db: Database, identity: Identity) {
  const [profile] = await db
    .insert(users)
    .values(identity)
    .onConflictDoUpdate({
      target: users.clerkId,
      set: {
        name: identity.name,
        email: identity.email,
        imageUrl: identity.imageUrl,
        updatedAt: new Date(),
      },
    })
    .returning();
  return profile;
}
export async function userBySubject(db: Database, clerkId: string) {
  return db.query.users.findFirst({ where: eq(users.clerkId, clerkId) });
}
