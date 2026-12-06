import { LogOut } from "lucide-react";
import { logOut } from "@/features/auth/actions";

export function SignOutButton() {
  return (
    <form action={logOut}>
      <button
        type="submit"
        aria-label="Sign out"
        title="Sign out"
        className="l-btn l-btn--quiet px-3"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </form>
  );
}
