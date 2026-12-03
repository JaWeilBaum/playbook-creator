import { useId, useState, type KeyboardEvent } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppSession } from '@/components/SessionProvider';
import { formatCall, parseCall, spokenWords } from '@/core/call';
import { playCall } from '@/core/play';
import { t } from '@/i18n/en';
import { cn } from '@/lib/utils';
import { applyCall, useDesigner } from '@/state/designer';

const MAX_SUGGESTIONS = 5;

function WordCount({ call }: { call: string }) {
  const words = spokenWords(call);
  return (
    <span className={cn(words > 6 && 'font-medium text-amber-700 dark:text-amber-400')}>
      {words} {t('designer.words')}{words > 6 ? ` – ${t('designer.tooLong')}` : ''}
    </span>
  );
}

/**
 * The call as text: a combobox that parses what you type (spec §10), shows the formatted call or the
 * error as you type, and applies it on Enter or when a suggestion is picked. Escape goes back.
 */
export function CallBox() {
  const { play } = useDesigner();
  const { playbook } = useAppSession();
  const call = playCall(play);
  // A draft belongs to the call it was typed over; when the play changes elsewhere, the box shows the new call.
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const listId = `${id}-list`;

  const editing = draft && draft.base === call ? draft : null;
  const text = editing?.text ?? call;
  const parsed = editing ? parseCall(editing.text) : null;
  const formatted = parsed?.ok ? formatCall(parsed.call) : null;

  const needle = editing?.text.trim().toLowerCase() ?? '';
  const suggestions = editing
    ? [
        ...(formatted ? [formatted] : []),
        ...[...new Set(playbook.plays.map(playCall))].filter((c) => c !== formatted && needle.length > 1 && c.toLowerCase().includes(needle)),
      ].slice(0, MAX_SUGGESTIONS)
    : [];
  const open = focused && suggestions.length > 0;
  const shownError = editing ? (parsed && !parsed.ok ? parsed.error : null) ?? error : null;

  const apply = (value: string) => {
    const r = applyCall(value);
    if (!r.ok) { setError(r.error); return; }
    setDraft(null); setError(null); setActive(-1);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!editing) return;
      apply(open && active >= 0 ? suggestions[active]! : editing.text);
    } else if (e.key === 'Escape') {
      if (editing) { e.preventDefault(); setDraft(null); setError(null); setActive(-1); }
    } else if (e.key === 'ArrowDown' && open) {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    }
  };

  return (
    <div className="relative grid min-w-0 flex-1 gap-1">
      <Label htmlFor={id} className="sr-only">{t('designer.call')}</Label>
      <div className="relative">
        <Input
          id={id} role="combobox" autoComplete="off" spellCheck={false}
          aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={!!shownError || undefined}
          placeholder={t('designer.callHint')}
          value={text}
          onChange={(e) => { setDraft({ base: call, text: e.target.value }); setError(null); setActive(-1); }}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="h-10 pr-10 text-base font-medium md:text-base"
        />
        <CornerDownLeft className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      </div>
      <ul
        id={listId} role="listbox"
        hidden={!open}
        className="absolute top-11 right-0 left-0 z-30 grid gap-0.5 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
      >
        {suggestions.map((s, i) => (
          <li
            key={s} id={`${listId}-${i}`} role="option" aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(s)}
            className={cn('flex cursor-default items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-sm', i === active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60')}
          >
            <span className="truncate font-medium">{s}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{i === 0 && s === formatted ? t('designer.callPreview') : t('designer.fromPlaybook')}</span>
          </li>
        ))}
      </ul>
      <div className="min-h-4 px-1 text-xs text-muted-foreground">
        {shownError
          ? <p role="alert" className="font-medium text-destructive">{shownError}</p>
          : <p><WordCount call={formatted ?? call} /></p>}
      </div>
    </div>
  );
}
