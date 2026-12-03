import { useId, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Radix Select items can't have an empty value; this stands for "nothing chosen". */
export const NONE = '__none';

/** A label above its control. */
export function Labelled({ label, children, className }: { label: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children(id)}
    </div>
  );
}

export interface SelectFieldProps {
  label: string;
  /** '' maps to the NONE item. */
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /** Accessible name when it differs from the visible label. */
  ariaLabel?: string;
}

/** A labelled shadcn Select. Options are [value, text]; an option with value '' becomes the NONE item. */
export function SelectField({ label, value, options, onChange, disabled, placeholder, className, ariaLabel }: SelectFieldProps) {
  return (
    <Labelled label={label} className={className}>
      {(id) => (
        <Select value={value === '' ? NONE : value} onValueChange={(v) => onChange(v === NONE ? '' : v)} disabled={disabled}>
          <SelectTrigger id={id} size="sm" className="w-full" aria-label={ariaLabel}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map(([v, text]) => <SelectItem key={v || NONE} value={v || NONE}>{text}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </Labelled>
  );
}

export interface NumberInputProps {
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  /** Called on blur or Enter with the clamped value; with `allowEmpty`, an empty field commits undefined. */
  onCommit: (value: number | undefined) => void;
  allowEmpty?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  title?: string;
}

/** A number box that commits when you leave it (or press Enter), like the old "change" event. */
export function NumberInput({ value, min, max, step = 1, onCommit, allowEmpty, className, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    if (draft === '') { if (allowEmpty) onCommit(undefined); return; }
    const v = Number(draft);
    if (Number.isFinite(v)) onCommit(Math.min(max, Math.max(min, v)));
  };
  return (
    <Input
      type="number" inputMode="decimal" min={min} max={max} step={step}
      value={draft ?? (value === undefined ? '' : String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      className={cn('h-8', className)}
      {...rest}
    />
  );
}

/** A text box that commits on blur or Enter (for fields that are parsed, so typing isn't reformatted mid-word). */
export function CommitInput({ value, onCommit, id, className, ...rest }: { value: string; onCommit: (text: string) => void; id?: string; className?: string; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    onCommit(draft);
  };
  return (
    <Input
      id={id} type="text" value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      className={cn('h-8', className)}
      {...rest}
    />
  );
}

/** A small uppercase heading for a group of controls. */
export function GroupHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h3>;
}
