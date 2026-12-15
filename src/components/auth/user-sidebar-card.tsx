import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/types/database";

interface UserSidebarCardProps {
  profile: Profile;
}

export function UserSidebarCard({ profile }: UserSidebarCardProps) {
  const initial = (profile.display_name.trim()[0] ?? "P").toUpperCase();

  return (
    <div className="flex items-center justify-between gap-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#357D39]/40 bg-[#357D39]/15 text-xs font-bold text-[#85BB65]">
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight text-[#F3F5F0]">
            {profile.display_name}
          </p>
          <p className="truncate font-mono text-xs text-[#93A190]">
            @{profile.username}
          </p>
        </div>
      </div>

      <form action="/auth/signout" method="post">
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          title="Sign out"
          aria-label="Sign out"
          className="size-8 rounded-full border border-[#253525] text-[#93A190] hover:border-[#357D39]/50 hover:text-[#F3F5F0]"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
