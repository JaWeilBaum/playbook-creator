import { CircleDot, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useAppSession } from '@/components/SessionProvider';
import { t } from '@/i18n/en';
import { cn } from '@/lib/utils';

/** "Unsaved" / "Read-only" badge for the session; renders nothing when all is saved. */
export function StatusBadge({ className }: { className?: string }) {
  const { dirty, readOnly, readOnlyReason } = useAppSession();
  if (!readOnly && !dirty) return null;
  const label = readOnly ? t('status.readOnly') : t('status.unsaved');
  return (
    <Badge
      variant="outline"
      role="status"
      title={readOnly ? readOnlyReason ?? label : label}
      data-status={readOnly ? 'read-only' : 'unsaved'}
      className={cn(
        readOnly
          ? 'border-destructive/30 bg-destructive/10 text-destructive'
          : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
        className,
      )}
    >
      {readOnly ? <Lock aria-hidden /> : <CircleDot aria-hidden />}
      <span className="group-data-[collapsible=icon]:sr-only">{label}</span>
    </Badge>
  );
}
