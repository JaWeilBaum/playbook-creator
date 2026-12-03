import { useCallback, useState, type ReactNode } from 'react';
import { AppSidebar, screenLabel } from '@/components/AppSidebar';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import type { ScreenId } from '@/router';

/** localStorage key for the desktop sidebar: "true" = expanded, "false" = collapsed to icons. */
export const SIDEBAR_KEY = 'sidebarOpen';

function readOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'false';
  } catch {
    return true;
  }
}

/**
 * Page layout: collapsible sidebar on the left (a sheet under 768px), a slim top bar
 * with the sidebar toggle and the screen title, and the current screen below it.
 */
export function AppShell({ route, children }: { route: ScreenId; children: ReactNode }) {
  const [open, setOpenState] = useState(readOpen);
  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    try { localStorage.setItem(SIDEBAR_KEY, String(value)); } catch { /* storage unavailable: keep it in memory */ }
  }, []);

  return (
    <SidebarProvider open={open} onOpenChange={setOpen}>
      <AppSidebar route={route} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <h1 className="truncate text-sm font-medium">{screenLabel(route)}</h1>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
