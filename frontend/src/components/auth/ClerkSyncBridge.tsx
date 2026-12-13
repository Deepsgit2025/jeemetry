import { useEffect, useRef } from 'react';
import { useClerk, useUser } from '@clerk/clerk-react';
import { useAuth } from '../../context/AuthContext';

export function ClerkSyncBridge() {
  const { isSignedIn, user: clerkUser } = useUser();
  const { signOut } = useClerk();
  const { user, clerkSync, registerClerkSignOut } = useAuth();
  const syncingRef = useRef(false);

  useEffect(() => {
    registerClerkSignOut(async () => {
      await signOut();
    });
  }, [registerClerkSignOut, signOut]);

  useEffect(() => {
    if (!isSignedIn || !clerkUser || user || syncingRef.current) return;
    const email = clerkUser.primaryEmailAddress?.emailAddress;
    if (!email) return;

    syncingRef.current = true;
    void clerkSync(
      clerkUser.id,
      email,
      clerkUser.fullName || clerkUser.firstName || email.split('@')[0],
    ).finally(() => {
      syncingRef.current = false;
    });
  }, [isSignedIn, clerkUser, user, clerkSync]);

  return null;
}
