'use client';

import React from 'react';
import { ArrowRight, Database, Link2 } from 'lucide-react';
import { Block } from '../../../../src/components/dashboard/blocks';
import { HEADING, tool } from '../../../../src/components/escritorio/ui';

/** Cómo se unió, en palabras («LEFT JOIN» es jerga). */
const JOIN_WORDS: Record<string, string> = { left: 'Todas las filas de la primera', inner: 'Solo lo que está en las dos', outer: 'Todo, esté o no en las dos', right: 'Todas las filas de la segunda' };

interface JoinStep {
  left: string;
  right: string;
  key: string;
  type: string;
  rows_before?: number;
  rows_after?: number;
  rowsBefore?: number;
  rowsAfter?: number;
}

interface JoinSummary {
  tables_detected?: string[];
  tablesDetected?: string[];
  join_keys?: string[];
  joinKeys?: string[];
  total_rows?: number;
  totalRows?: number;
  total_columns?: number;
  totalColumns?: number;
  message?: string;
  join_log?: JoinStep[];
  joinLog?: JoinStep[];
}

interface DatasetJoinPanelProps {
  joinSummary?: JoinSummary | null;
  isDark?: boolean;
}

function fmtNum(n?: number): string {
  if (n == null) return '0';
  return n.toLocaleString('es-AR');
}

export default function DatasetJoinPanel({ joinSummary, isDark = false }: DatasetJoinPanelProps) {
  if (!joinSummary) return null;

  const tables: string[] = joinSummary.tables_detected || joinSummary.tablesDetected || [];
  const keys: string[] = joinSummary.join_keys || joinSummary.joinKeys || [];
  const totalRows: number = joinSummary.total_rows ?? joinSummary.totalRows ?? 0;
  const totalCols: number | undefined = joinSummary.total_columns ?? joinSummary.totalColumns;
  const joinLog: JoinStep[] = joinSummary.join_log || joinSummary.joinLog || [];

  if (tables.length <= 1) return null;

  const t = isDark ? 'text-pal-on-dark-2' : 'text-zinc-600';
  const chip = isDark ? 'bg-white/[0.08] text-white' : 'bg-[rgb(var(--pal-well))] text-zinc-900';

  return (
    <Block span={12} tone="white" isDark={isDark}>
      <div className="flex items-start gap-3">
        <Link2 className={`mt-1.5 h-5 w-5 shrink-0 ${isDark ? 'text-pal-lavender' : 'text-pal-violet'}`} aria-hidden />
        <div>
          <h3 className={HEADING}>MIO unió tus {tables.length} archivos en una sola tabla</h3>
          <p className={`mt-1.5 text-sm leading-relaxed ${t}`}>
            Quedaron {fmtNum(totalRows)} filas
            {totalCols ? ` y ${totalCols} columnas` : ''}. Todo el análisis se hizo sobre esa tabla.
          </p>
        </div>
      </div>

      {/* Los archivos, en el orden en que se unieron */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {tables.map((table, idx) => (
          <React.Fragment key={table}>
            <span className={`inline-flex min-h-[40px] items-center gap-2 rounded-mio-sm px-3.5 ${isDark ? 'bg-pal-night-2 text-white' : 'bg-pal-soft text-zinc-950'}`}>
              <Database className="h-4 w-4 shrink-0" aria-hidden />
              <span className="font-mono text-[13px] font-bold">{table}</span>
            </span>
            {idx < tables.length - 1 && <ArrowRight className={`h-4 w-4 shrink-0 ${t}`} aria-hidden />}
          </React.Fragment>
        ))}
      </div>

      {keys.length > 0 && (
        <div className="mt-5">
          <p className={`mb-2 text-[13px] font-bold ${t}`}>Columnas que tienen en común</p>
          <div className="flex flex-wrap gap-2">
            {keys.map((key) => (
              <span key={key} className={`inline-flex min-h-[32px] items-center rounded-mio-sm px-3 font-mono text-[13px] font-bold ${chip}`}>{key}</span>
            ))}
          </div>
        </div>
      )}

      {joinLog.length > 0 && (
        <details className="group mt-5">
          <summary className={`${tool(isDark)} -ml-4 w-fit select-none list-none [&::-webkit-details-marker]:hidden`}>
            Ver cómo los unió ({joinLog.length} {joinLog.length === 1 ? 'paso' : 'pasos'})
          </summary>
          <div className="mt-2 space-y-1.5">
            {joinLog.map((step, idx) => {
              const rowsBefore = step.rows_before ?? step.rowsBefore ?? 0;
              const rowsAfter = step.rows_after ?? step.rowsAfter ?? 0;
              return (
                <div key={idx} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-mio-sm px-3.5 py-2.5 text-[13px] ${isDark ? 'bg-white/[0.06]' : 'bg-[rgb(var(--pal-well))]'}`}>
                  <span className={`font-bold ${isDark ? 'text-pal-lavender' : 'text-pal-violet-deep'}`} title={`${String(step.type).toUpperCase()} JOIN`}>{JOIN_WORDS[String(step.type).toLowerCase()] ?? String(step.type)}</span>
                  <span className={t}>
                    <span className={`font-bold ${isDark ? 'text-white' : 'text-zinc-950'}`}>{step.left}</span>
                    {' + '}
                    <span className={`font-bold ${isDark ? 'text-white' : 'text-zinc-950'}`}>{step.right}</span>
                    {' por '}
                    <code className={`rounded-mio-sm px-1.5 py-0.5 font-mono ${isDark ? 'bg-white/10 text-white' : 'bg-white text-zinc-900'}`}>{step.key}</code>
                  </span>
                  <span className={`ml-auto tabular-nums ${t}`}>
                    {fmtNum(rowsBefore)} → <span className={`font-bold ${isDark ? 'text-white' : 'text-zinc-950'}`}>{fmtNum(rowsAfter)}</span> filas
                  </span>
                </div>
              );
            })}
          </div>
        </details>
      )}

      {joinSummary.message && <p className={`mt-3 text-[13px] ${t}`}>{joinSummary.message}</p>}
    </Block>
  );
}
