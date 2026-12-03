import type { ReactNode } from 'react';
import type { SheetSection } from '@/core/callsheet';
import { cn } from '@/lib/utils';
import { PageStyle } from './printView';

const ROW = 'min-h-[5.5mm] border-b border-dotted border-[#888] leading-[5.5mm]';

/** The game-day call sheet: sections in two columns, each with its plays, group headings and blank lines to fill in. */
export function CallSheet({ sections, className }: { sections: SheetSection[]; className?: string }) {
  return (
    <div className={cn('columns-2 gap-x-[8mm] bg-white text-[10pt] text-black', className)}>
      {sections.map((s) => {
        let lastGroup: string | undefined;
        const rows: ReactNode[] = [];
        s.items.forEach((it, i) => {
          if (it.group && it.group !== lastGroup) {
            rows.push(<li key={`g${i}`} role="presentation" className="text-[9pt] leading-[5.5mm] font-bold">{it.group.toUpperCase()}</li>);
            lastGroup = it.group;
          }
          rows.push(<li key={i} className={ROW}>{`${it.number !== undefined ? it.number + '  ' : ''}${it.call}`}</li>);
        });
        for (let i = s.items.length; i < s.slots; i++) rows.push(<li key={`b${i}`} className={ROW} />);
        return (
          <section key={s.id} aria-label={s.title} className="mb-[4mm] break-inside-avoid">
            <h3 className="mb-[1mm] border-b border-black text-[11pt] font-semibold">{s.title}</h3>
            <ul>{rows}</ul>
          </section>
        );
      })}
    </div>
  );
}

/** The call sheet for print: A4 portrait. */
export function CallSheetPrint({ sections }: { sections: SheetSection[] }) {
  return (
    <>
      <PageStyle size="A4 portrait" margin="10mm" />
      <CallSheet sections={sections} />
    </>
  );
}
