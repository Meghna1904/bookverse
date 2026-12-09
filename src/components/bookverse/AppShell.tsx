import { api } from "@/lib/data-api";
import { lockRoom } from "@/lib/room-access";
import { cn } from "@/lib/utils";
import { useQueryState } from "@/lib/data-hooks";
import { supabase } from "@/lib/supabase";
import {
  ChartNoAxesCombined,
  BookOpen,
  ChevronDown,
  Heart,
  House,
  Images,
  Library,
  LockKeyhole,
  Network,
  Search,
  UserRound,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link, Navigate, NavLink, useLocation, useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar } from "./primitives";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { to: "/home", label: "Home", icon: House },
  { to: "/shelf", label: "Our Shelf", icon: BookOpen },
  { to: "/book-map", label: "Book Map", icon: Network },
  { to: "/library", label: "E-Book", icon: Library },
  { to: "/wishlist", label: "Wishlist", icon: Heart },
  { to: "/memories", label: "Our Memories", icon: Images },
  { to: "/discover", label: "Discover", icon: Search, iconOnly: true },
  { to: "/stats", label: "Our Stats", icon: ChartNoAxesCombined, iconOnly: true },
  { to: "/profiles", label: "Profiles", icon: UserRound },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { data, error } = useQueryState(api.households.bootstrap);
  const navigate = useNavigate();
  const location = useLocation();
  const onMemories = location.pathname.startsWith("/memories");
  const onBookDetail = location.pathname.startsWith("/book/");
  const onBookRoute = location.pathname === "/shelf" || onBookDetail;
  const onMap = location.pathname === "/book-map";

  const signedInWithHousehold =
    data && "hasHousehold" in data && data.hasHousehold ? data : null;

  useEffect(() => {
    if (data && "hasHousehold" in data && !data.hasHousehold) {
      navigate("/welcome", { replace: true });
    }
  }, [data, navigate]);

  const me = signedInWithHousehold?.me;

  if (!data) {
    return (
      <div className="flex min-h-app flex-col items-center justify-center gap-4 px-6 text-center">
        <BrandMark />
        {error ? (
          <div className="max-w-xl space-y-2">
            <p className="font-display text-xl">{supabase ? "Finish setting up your library" : "Connect your Supabase project"}</p>
            <p className="text-sm text-muted-foreground">
              {supabase
                ? "Run supabase/schema.sql in your Supabase SQL Editor, then refresh this page."
                : "Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your local .env file and Vercel environment variables."}
            </p>
            <p className="break-words text-xs text-muted-foreground">{error.message}</p>
          </div>
        ) : <p className="font-display text-lg">Opening your reading room…</p>}
      </div>
    );
  }

  if ("hasHousehold" in data && !data.hasHousehold) {
    return <Navigate to="/welcome" replace />;
  }

  return (
    <div className="flex min-h-app flex-col">
      <header className="sticky top-(--safe-area-top) z-40 border-b border-border/80 bg-background/95 shadow-[0_6px_24px_-22px_rgba(53,38,20,0.55)] backdrop-blur-md">
        <div className="page-shell flex h-[4.8rem] items-center justify-between gap-4 md:grid md:h-[3.5rem] md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-2 md:px-4 lg:h-[3.85rem] lg:gap-5 lg:px-8 xl:px-10">
          <NavLink to="/home" className="group flex min-w-0 items-center gap-3 md:gap-2 lg:gap-2.5">
            <BrandMark className="md:size-8 lg:size-9" markClassName="md:size-6 lg:size-7" />
            <span className="min-w-0 leading-none">
              <span className="font-display block truncate text-[1.35rem] tracking-[-0.02em] text-foreground md:text-base lg:text-[1.12rem]">
                Our BookVerse
              </span>
              <span className="font-display-italic mt-1 hidden truncate text-[0.74rem] text-muted-foreground sm:block md:mt-0.5 md:max-w-[7.25rem] md:text-[0.54rem] lg:max-w-none lg:text-[0.64rem]">
                Two readers. One universe of stories.
              </span>
            </span>
          </NavLink>

          <nav aria-label="Main navigation" className="hidden items-stretch justify-center self-stretch md:flex lg:gap-0.5">
            {NAV.filter((item) => !item.iconOnly).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "relative inline-flex items-center justify-center gap-0.5 px-[3px] text-[0.65rem] transition-colors min-[56.25rem]:gap-1 min-[56.25rem]:px-1.5 min-[56.25rem]:text-[0.7rem] lg:gap-1.5 lg:px-2 lg:text-[0.75rem] xl:px-3",
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon aria-hidden className="size-[11px] shrink-0 min-[56.25rem]:size-3 lg:size-3.5" strokeWidth={1.7} />
                      <span className="whitespace-nowrap">{item.label}</span>
                      <span
                        className={cn(
                          "absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-forest/70 transition-opacity lg:inset-x-2.5",
                          isActive ? "opacity-100" : "opacity-0",
                        )}
                      />
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center justify-self-end gap-1 lg:gap-1.5">
            <Link
              to="/discover"
              aria-label="Search books"
              title="Search books"
              className="inline-flex size-9 items-center justify-center rounded-full border border-border/70 bg-card/60 text-muted-foreground transition hover:border-olive/60 hover:bg-secondary hover:text-foreground md:size-8 lg:size-9"
            >
              <Search className="size-[1.05rem]" strokeWidth={1.7} />
            </Link>
            <ThemeToggle className="hidden sm:inline-flex md:size-8 lg:size-9" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="group ml-1 inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-secondary p-0.5 pr-1.5 transition hover:border-olive/70 md:ml-0 md:gap-1"
                  aria-label="Open account menu"
                >
                  <Avatar
                    name={me?.displayName ?? "Reader"}
                    src={me?.avatarUrl}
                    tone="olive"
                    className="size-9 border-background bg-forest text-primary-foreground md:size-7 lg:size-8"
                  />
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <span className="font-display block text-base">
                    {me?.displayName ?? "Reader"}
                  </span>
                  <span className="text-[0.68rem] text-muted-foreground">
                    {signedInWithHousehold?.household.name ?? "Our BookVerse"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/profiles")}>
                  Profiles & privacy
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/memories")}>
                  Our memories
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/stats")}>
                  <ChartNoAxesCombined className="mr-2 size-3.5" />
                  Our Stats
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    lockRoom();
                    navigate("/login", { replace: true });
                  }}
                >
                  <LockKeyhole className="mr-2 size-3.5" />
                  Lock reading room
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="border-t border-border/70 md:hidden">
          <nav aria-label="Main navigation" className="no-scrollbar page-shell flex gap-1 overflow-x-auto py-2">
            {NAV.filter((item) => !item.iconOnly).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-label={item.iconOnly ? item.label : undefined}
                  title={item.iconOnly ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border py-1.5 text-[0.71rem] whitespace-nowrap transition",
                      item.iconOnly ? "w-8 justify-center px-0" : "px-3",
                      isActive
                        ? "border-forest/30 bg-forest text-primary-foreground"
                        : "border-transparent text-muted-foreground",
                    )
                  }
                >
                  <Icon className="size-3.5" strokeWidth={1.8} />
                  {item.iconOnly ? null : item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </header>

      <main className={cn("flex-1", onBookDetail || onMap ? "pt-3 pb-6 sm:pt-6" : !onMemories && "py-8 sm:py-10")}>
        <div className={cn(onMap ? "map-shell" : !onMemories && "page-shell", !onBookRoute && !onMap && "fade-up")}>
          {children}
        </div>
      </main>

      {!onMemories ? (
        <footer className="border-t border-border/60 py-5">
          <div className="page-shell flex flex-wrap items-center justify-between gap-2 text-[0.7rem] text-muted-foreground">
            <span className="font-display text-sm">
              Our BookVerse — two readers, one universe of stories.
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="ornament text-[0.6rem]">✦ ✦ ✦</span>
              Shared with anyone who has this link
            </span>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
