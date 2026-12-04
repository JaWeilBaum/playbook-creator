import { useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppSession } from '@/components/SessionProvider';
import { adviceFor, adviceRow, playsThatBeat } from '@/core/advice';
import { isDrawn, playCall } from '@/core/play';
import { ADVICE, MOTION_TEST, QB_CHECKLIST, type AdviceItem } from '@/data/advice';
import { t } from '@/i18n/en';
import { changeCall, setAdviceRow, useDesigner } from '@/state/designer';
import { GroupHeading, SelectField } from './controls';

/** Apply an advice item that names a concept, run or formation. */
function apply(item: AdviceItem): void {
  if (item.concept) changeCall({ source: { kind: 'concept', id: item.concept } }, true);
  else if (item.run) changeCall({ source: { kind: 'run', id: item.run } }, true);
  else if (item.formation) changeCall({ formation: item.formation });
}

/**
 * Advice for the look the defense shows (spec §13). Items that name a concept, run or formation apply with one click.
 * A drawn play gets none: applying an item would replace the drawing.
 */
export function AdvicePanel() {
  const { playbook } = useAppSession();
  const { adviceRow: chosen, play } = useDesigner();
  const [fromCall, setFromCall] = useState('');
  const row = adviceRow(chosen);
  const saved = playbook.defense;
  const mine = row ? playsThatBeat(playbook, row.id) : [];

  return (
    <div className="grid gap-4">
      {isDrawn(play) ? <p className="text-xs text-muted-foreground">{t('advice.drawn')}</p> : (<>
        <SelectField
          label={t('advice.shows')} value={chosen} placeholder={t('advice.pick')}
          options={[['', t('advice.pick')], ...ADVICE.map((a) => [a.id, a.shows] as const)]}
          onChange={setAdviceRow}
        />
        {saved.length > 0 && (
          <SelectField
            label={t('advice.fromCall')} value={fromCall} placeholder={t('advice.pick')}
            options={[['', t('advice.pick')], ...saved.map((d, i) => [String(i), [d.rush, d.coverage, ...d.tags].join(' ')] as const)]}
            onChange={(v) => {
              setFromCall(v);
              const d = saved[Number(v)];
              if (v !== '' && d) setAdviceRow(adviceFor(d)[0] ?? '');
            }}
          />
        )}
        {row && (
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="grid gap-2">
              <GroupHeading>{t('advice.suggest')}</GroupHeading>
              <div className="flex flex-wrap gap-1.5">
                {row.suggest.map((item) => (item.concept || item.run || item.formation
                  ? <Button key={item.label} type="button" size="sm" variant="secondary" className="h-7" onClick={() => apply(item)}>{item.label}</Button>
                  : <Badge key={item.label} variant="outline" className="h-7 font-normal text-muted-foreground">{item.label}</Badge>))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{t('advice.weak')}:</span> {row.weak}</p>
            <div className="grid gap-1.5">
              <GroupHeading>{t('advice.yours')}</GroupHeading>
              {mine.length
                ? (
                  <ul aria-label={t('advice.yours')} className="grid gap-1 text-sm">
                    {mine.map((p) => (
                      <li key={p.id} className="flex gap-2">
                        <span className="w-6 shrink-0 text-right font-mono text-muted-foreground tabular-nums">{p.wristband ?? '–'}</span>{playCall(p)}
                      </li>
                    ))}
                  </ul>
                )
                : <p className="text-xs text-muted-foreground">{t('advice.none')}</p>}
            </div>
          </div>
        )}
      </>)}
      <Accordion type="multiple" className="rounded-lg border px-3">
        <AccordionItem value="motion">
          <AccordionTrigger className="py-2.5">{t('advice.motionTest')}</AccordionTrigger>
          <AccordionContent className="grid gap-1.5 text-muted-foreground">
            <p>{MOTION_TEST.man}</p>
            <p>{MOTION_TEST.zone}</p>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="checklist">
          <AccordionTrigger className="py-2.5">{t('advice.checklist')}</AccordionTrigger>
          <AccordionContent>
            <ol className="ml-4 grid list-decimal gap-1 text-muted-foreground">
              {QB_CHECKLIST.map((item) => <li key={item}>{item}</li>)}
            </ol>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
