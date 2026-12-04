import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { t } from '@/i18n/en';
import { setName, useDesigner } from '@/state/designer';

/**
 * The name of a drawn play (it stands in for the call). Typing stays local; the name is set on blur or Enter,
 * so a rename is one undo step. Escape goes back.
 */
export function NameBox() {
  const { play } = useDesigner();
  // A draft belongs to the name it was typed over; when the name changes elsewhere (undo), the box shows the new name.
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null);
  const id = useId();
  const editing = draft && draft.base === play.name ? draft : null;

  const commit = () => {
    if (editing && editing.text !== play.name) setName(editing.text);
    setDraft(null);
  };

  return (
    <div className="grid min-w-0 flex-1 gap-1">
      <Label htmlFor={id} className="sr-only">{t('designer.name')}</Label>
      <Input
        id={id} autoComplete="off" placeholder={t('designer.drawnDefaultName')}
        value={editing?.text ?? play.name}
        onChange={(e) => setDraft({ base: play.name, text: e.target.value })}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape' && editing) { e.preventDefault(); setDraft(null); }
        }}
        className="h-10 text-base font-medium md:text-base"
      />
      <div className="min-h-4" />
    </div>
  );
}
