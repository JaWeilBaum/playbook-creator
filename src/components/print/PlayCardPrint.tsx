import { Field } from '@/components/field/Field';
import { assignmentLines, familyOf, sortForPrint } from '@/core/card';
import { exchangeText } from '@/core/fieldDraw';
import { buildPaths } from '@/core/geometry';
import { playCall } from '@/core/play';
import { scoutTotals } from '@/core/scout';
import { categoryLabel } from '@/data/categories';
import { t } from '@/i18n/en';
import type { Play, Playbook } from '@/types';
import { PageStyle } from './printView';

/** Paper and card height: 2 cards per A4 page (portrait) or 1 per A5 page (landscape). */
const PAGES = {
  2: { size: 'A4 portrait', margin: '8mm', cardHeight: '138mm' },
  1: { size: 'A5 landscape', margin: '6mm', cardHeight: '135mm' },
} as const;

/** Play cards for print (spec §14), sorted by wristband number. */
export function PlayCardPrint({ plays, playbook, perPage }: { plays: Play[]; playbook: Playbook; perPage: 1 | 2 }) {
  const page = PAGES[perPage];
  return (
    <>
      <PageStyle size={page.size} margin={page.margin} />
      {sortForPrint(plays).map((p) => <PlayCard key={p.id} play={p} playbook={playbook} height={page.cardHeight} />)}
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return <p className="mb-[1mm]"><strong className="font-bold">{label}:</strong> {value}</p>;
}

function PlayCard({ play: p, playbook, height }: { play: Play; playbook: Playbook; height: string }) {
  const number = p.wristband !== undefined ? String(p.wristband) : '–';
  const call = playCall(p);
  const geo = buildPaths(p);
  const counter = p.counterId ? playbook.plays.find((x) => x.id === p.counterId) : undefined;
  const totals = scoutTotals(playbook.log, p.id);
  const escape = p.read.escape === 'R' ? t('print.escapeRight') : p.read.escape === 'L' ? t('print.escapeLeft') : '';
  const scout = totals.calls
    ? t('print.scoutTotals').replace('{calls}', String(totals.calls)).replace('{pct}', String(totals.completionPct)).replace('{yards}', String(totals.avgYards))
    : '';

  return (
    <article aria-label={`${number} ${call}`} data-play-id={p.id} style={{ height }}
      className="box-border flex break-inside-avoid flex-col overflow-hidden border border-black bg-white p-[4mm] text-black">
      <header className="mb-[2mm] flex items-baseline gap-[4mm] border-b border-black pb-[1mm]">
        <span className="text-[22pt] leading-none font-extrabold tabular-nums">{number}</span>
        <h3 className="text-[16pt] leading-tight font-bold">{call}</h3>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[62mm_1fr] gap-[4mm]">
        <Field players={geo.players} d={25} geometry={geo} progression={p.read.progression} readOnly label={call}
          className="h-auto max-h-full w-[62mm] border border-black" />
        <div className="overflow-hidden text-[8.5pt] leading-[1.25]">
          <Line label={t('print.family')} value={[familyOf(p), categoryLabel(p.category)].filter(Boolean).join(' · ')} />
          <Line label={t('card.beats')} value={p.beats.join(', ')} />
          <Line label={t('card.weakVs')} value={p.weakVs.join(', ')} />
          <Line label={t('print.situation')} value={p.situations.join(', ')} />
          <Line label={t('print.exchanges')} value={p.exchanges.map(exchangeText).join('; ')} />
          <ul aria-label={t('print.assignments')} className="my-[1mm] list-disc columns-2 pl-[4mm]">
            {assignmentLines(p).map((l) => <li key={l}>{l}</li>)}
          </ul>
          <Line label={t('card.read')} value={p.read.preSnap} />
          <Line label={t('card.progression')} value={p.read.progression.join(' → ')} />
          <Line label={t('card.hot')} value={`${p.read.hot ?? 'C'} ${t('print.sit')}`} />
          <Line label={t('card.escape')} value={escape} />
          <Line label={t('card.counter')} value={counter ? `${counter.wristband ?? '–'} ${playCall(counter)}` : ''} />
          <Line label={t('card.coaching')} value={p.coachingPoints} />
          <Line label={t('card.scout')} value={scout} />
          <p className="mt-[1mm] text-[7pt]">{t('card.scramble')}</p>
        </div>
      </div>
    </article>
  );
}
