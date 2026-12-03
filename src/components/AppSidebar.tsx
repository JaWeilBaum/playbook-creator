import {
  BookOpen,
  ClipboardList,
  Flag,
  History,
  PenTool,
  Settings,
  Shield,
  Watch,
  type LucideIcon,
} from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { t, type TextKey } from '@/i18n/en';
import { SCREENS, type ScreenId } from '@/router';

export const SCREEN_ICONS: Record<ScreenId, LucideIcon> = {
  designer: PenTool,
  playbook: BookOpen,
  defense: Shield,
  wristband: Watch,
  scout: ClipboardList,
  settings: Settings,
  history: History,
};

export const screenLabel = (id: ScreenId): string => t(`nav.${id}` as TextKey);

/** Labels inside the sidebar: visible when expanded, screen-reader only when collapsed to icons. */
const LABEL = 'truncate group-data-[collapsible=icon]:sr-only';

/** The app's navigation: header, one link per screen, status badge and theme menu. */
export function AppSidebar({ route }: { route: ScreenId }) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-8 items-center gap-2 px-0.5">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Flag className="size-4" aria-hidden />
          </div>
          <span className={`${LABEL} text-sm font-semibold`}>{t('appName')}</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t('shell.screens')}</SidebarGroupLabel>
          <SidebarMenu>
            {SCREENS.map((id) => {
              const Icon = SCREEN_ICONS[id];
              const active = id === route;
              return (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton asChild isActive={active} tooltip={screenLabel(id)}>
                    <a
                      href={`#/${id}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => { if (isMobile) setOpenMobile(false); }}
                    >
                      <Icon aria-hidden />
                      <span className={LABEL}>{screenLabel(id)}</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <StatusBadge className="mx-1 group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:px-1" />
        <SidebarMenu>
          <SidebarMenuItem>
            <ThemeToggle />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
