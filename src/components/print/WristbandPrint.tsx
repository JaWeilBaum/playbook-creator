import type { CSSProperties } from 'react';
import type { Band as BandData } from '@/core/wristband';
import { t } from '@/i18n/en';
import { cn } from '@/lib/utils';
import { PageStyle } from './printView';

/** Header colours of the Blue / Red / White columns: printed ink, the same in light and dark mode. */
const COLUMN_COLOURS: Record<'Blue' | 'Red' | 'White', CSSProperties> = {
  Blue: { backgroundColor: '#1d4ed8', color: '#ffffff' },
  Red: { backgroundColor: '#d62828', color: '#ffffff' },
  White: { backgroundColor: '#ffffff', color: '#000000', border: '1px solid #000000' },
};

interface BandProps { band: BandData; widthMm: number; heightMm: number; rows: number; className?: string }

/** One wristband at its physical size in millimetres; the text shrinks with more rows. */
export function Band({ band, widthMm, heightMm, rows, className }: BandProps) {
  const cellSize = `${(((heightMm - 8) / rows) * 0.4).toFixed(2)}mm`;
  return (
    <section aria-label={`${t('wristband.band')} ${band.title}`} style={{ width: `${widthMm}mm`, height: `${heightMm}mm` }}
      className={cn('box-border flex shrink-0 break-inside-avoid flex-col overflow-hidden border border-black bg-white p-[1.5mm] text-black', className)}>
      <div className="text-[3.2mm] leading-tight font-extrabold">{band.title}</div>
      <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: `repeat(${band.columns.length}, minmax(0, 1fr))` }}>
        {band.columns.map((c, i) => (
          <div key={i} className="flex flex-col border-l border-[#999] pl-[1mm] first:border-l-0 first:pl-0">
            {c.name && (
              <div className="text-center text-[3mm] leading-tight font-extrabold" style={COLUMN_COLOURS[c.name]}>{c.name}</div>
            )}
            {c.cells.map((cell, j) => (
              <div key={j} className="leading-[1.1] wrap-anywhere" style={{ fontSize: cellSize }}>
                <b className="font-extrabold">{cell.number}</b> {cell.text}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/** The wristbands for print: A4 portrait, one under the other. */
export function WristbandPrint({ bands, ...size }: { bands: BandData[]; widthMm: number; heightMm: number; rows: number }) {
  return (
    <>
      <PageStyle size="A4 portrait" margin="10mm" />
      {bands.map((b) => <Band key={b.title} band={b} {...size} className="mb-[6mm]" />)}
    </>
  );
}
