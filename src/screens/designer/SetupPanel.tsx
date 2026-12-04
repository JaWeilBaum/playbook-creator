import { BookmarkPlus, TriangleAlert } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useSessionContext } from '@/components/SessionProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CONCEPTS } from '@/core/concept';
import { allowedModifiers, formationNames, formationQDepth } from '@/core/formation';
import { MOTIONS } from '@/core/motion';
import { playWarnings } from '@/core/play';
import { ROUTES } from '@/core/routes';
import { RUNS } from '@/core/runs';
import { t, type TextKey } from '@/i18n/en';
import { changeCall, saveFormation, setPlay, setQDepth, useDesigner } from '@/state/designer';
import type { Id, Modifier, Play, Side } from '@/types';
import { GroupHeading, Labelled, NumberInput, SelectField } from './controls';

const TAG_PLAYERS: Id[] = ['C', 'X', 'Y', 'Z'];
const MOTION_PLAYERS: Id[] = ['X', 'Y', 'Z'];
const LAUNCHES: Play['launch'][] = ['Quick', 'Drop', 'Sprint', 'Boot'];
type Motion = (typeof MOTIONS)[number];
const pairs = (xs: readonly string[]) => xs.map((x) => [x, x] as const);
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** "Save as formation" button and its name dialog. */
function SaveFormationDialog() {
  const session = useSessionContext();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<TextKey | null>(null);
  const inputId = useId();
  const errorId = useId();

  const openChange = (next: boolean) => {
    setOpen(next);
    if (next) { setName(''); setError(null); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = saveFormation(session, name.trim());
    if (!r.ok) { setError(r.error); return; }
    setOpen(false);
    toast.success(t('formation.saved'));
  };

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="justify-self-start"><BookmarkPlus />{t('formation.saveAs')}</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('formation.saveAs')}</DialogTitle>
            <DialogDescription>{t('formation.saveAsDetail')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={inputId}>{t('formation.name')}</Label>
            <Input
              id={inputId} value={name} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
              onChange={(e) => { setName(e.target.value); setError(null); }}
            />
            {error && <p id={errorId} role="alert" className="text-sm text-destructive">{t(error)}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t('formation.cancel')}</Button></DialogClose>
            <Button type="submit">{t('formation.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Left panel: formation, play (concept / digits / run), motion, tags and launch. */
export function SetupPanel() {
  const { play } = useDesigner();
  const mods = allowedModifiers(play.formation);
  const mode = play.source.kind === 'digits' ? 'digits' : play.source.kind === 'run' ? 'run' : 'concept';
  const concept = play.source.kind === 'concept' ? play.source.id : CONCEPTS[0]!.id;
  const digits = play.source.kind === 'digits' ? play.source : { x: 6, y: 2, z: 9 };
  const runId = play.source.kind === 'run' ? play.source.id : RUNS[0]!.id;
  const warnings = playWarnings(play);

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <GroupHeading>{t('designer.formation')}</GroupHeading>
        <SelectField label={t('designer.formation')} value={play.formation} options={pairs(formationNames())} onChange={(v) => changeCall({ formation: v })} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label={t('designer.strength')} value={play.strength}
            options={[['R', t('designer.strength.R')], ['L', t('designer.strength.L')]]}
            onChange={(v) => changeCall({ strength: v as Side })}
          />
          <SelectField
            label={t('designer.modifier')} value={play.modifier ?? ''} disabled={mods.length === 0}
            options={[['', t('designer.modifier.none')], ...pairs(mods)]}
            onChange={(v) => changeCall({ modifier: (v || undefined) as Modifier | undefined })}
          />
        </div>
        <Labelled label={t('designer.qDepth')}>
          {(id) => <NumberInput id={id} min={3} max={5} step={0.5} value={play.qDepth ?? formationQDepth(play.formation)} onCommit={(v) => setQDepth(v!)} />}
        </Labelled>
        <SaveFormationDialog />
      </section>

      <section className="grid gap-3">
        <GroupHeading>{t('designer.section.play')}</GroupHeading>
        <SelectField
          label={t('designer.mode')} value={mode}
          options={[['concept', t('designer.mode.concept')], ['digits', t('designer.mode.digits')], ['run', t('designer.mode.run')]]}
          onChange={(v) => changeCall({ source: v === 'digits' ? { kind: 'digits', x: 6, y: 2, z: 9 } : v === 'run' ? { kind: 'run', id: RUNS[0]!.id } : { kind: 'concept', id: 'mesh' } }, true)}
        />
        {mode === 'run' && (
          <SelectField label={t('designer.run')} value={runId} options={RUNS.map((r) => [r.id, r.label] as const)} onChange={(v) => changeCall({ source: { kind: 'run', id: v } }, true)} />
        )}
        {mode === 'concept' && (
          <SelectField label={t('designer.concept')} value={concept} options={CONCEPTS.map((c) => [c.id, capital(c.id)] as const)} onChange={(v) => changeCall({ source: { kind: 'concept', id: v } }, true)} />
        )}
        {mode === 'digits' && (
          <div className="grid grid-cols-3 gap-3">
            {(['x', 'y', 'z'] as const).map((k) => (
              <Labelled key={k} label={k.toUpperCase()}>
                {(id) => <NumberInput id={id} min={0} max={9} value={digits[k]} onCommit={(v) => changeCall({ source: { kind: 'digits', ...digits, [k]: v! } }, true)} />}
              </Labelled>
            ))}
          </div>
        )}
        {warnings.map((w) => (
          <p key={w} data-warning="" className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />{w}
          </p>
        ))}
        <SelectField label={t('designer.launch')} value={play.launch} options={pairs(LAUNCHES)} onChange={(v) => setPlay((p) => ({ ...p, launch: v as Play['launch'] }))} />
      </section>

      <section className="grid gap-3">
        <GroupHeading>{t('designer.motion')}</GroupHeading>
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label={t('designer.motion')} value={play.motion?.type ?? ''}
            options={[['', t('designer.motion.none')], ...pairs(MOTIONS)]}
            onChange={(v) => changeCall({ motion: v ? { type: v as Motion, player: play.motion?.player ?? 'Y' } : undefined })}
          />
          <SelectField
            label={t('designer.motionPlayer')} value={play.motion?.player ?? 'Y'} disabled={!play.motion}
            options={pairs(MOTION_PLAYERS)}
            onChange={(v) => { if (play.motion) changeCall({ motion: { type: play.motion.type as Motion, player: v as Id } }); }}
          />
        </div>
      </section>

      <section className="grid gap-3">
        <GroupHeading>{t('designer.tags')}</GroupHeading>
        <div className="grid grid-cols-2 gap-3">
          {TAG_PLAYERS.map((p) => (
            <SelectField
              key={p} label={p} ariaLabel={`${t('designer.tagFor')} ${p}`}
              value={play.tags.find((x) => x.player === p)?.routeId ?? ''}
              options={[['', t('designer.tag.generated')], ...pairs(Object.keys(ROUTES))]}
              onChange={(v) => changeCall({ tags: [...play.tags.filter((x) => x.player !== p), ...(v ? [{ player: p, routeId: v }] : [])] })}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
