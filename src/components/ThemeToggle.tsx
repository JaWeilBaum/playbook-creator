import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemeContext } from '@/components/ThemeProvider';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import type { Theme } from '@/hooks/useTheme';
import { t } from '@/i18n/en';

const OPTIONS = [
  { value: 'light', label: 'theme.light', Icon: Sun },
  { value: 'dark', label: 'theme.dark', Icon: Moon },
  { value: 'system', label: 'theme.system', Icon: Monitor },
] as const;

/** Sidebar menu entry that opens a light / dark / system menu. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useThemeContext();
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const Icon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton tooltip={t('theme.label')}>
          <Icon aria-hidden />
          <span>{t('theme.label')}</span>
          <span className="ml-auto text-xs text-muted-foreground" aria-hidden>{t(current.label)}</span>
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-40">
        <DropdownMenuLabel>{t('theme.label')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
          {OPTIONS.map(({ value, label, Icon: ItemIcon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <ItemIcon aria-hidden className="text-muted-foreground" />
              {t(label)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
