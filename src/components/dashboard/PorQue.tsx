import React, { useEffect, useRef, useState } from 'react';
import { CIFRA, DETALLE, FRASE, type Tone } from './blocks';
import type { VariationCategory, VariationSchema, VariationValue } from '../../panel/types/analysis';
import { Segmented } from '@/components/escritorio/Segmented';
import { FOCUS } from '@/components/escritorio/ui';
import { comillas } from '@panel/components/charts/plainText';
import { desktop, inDesktop } from '@/components/escritorio/desktop';
import { Block, H2 } from './blocks';
import { cap, fmt, inSentence, pct, pretty, type Finding } from './insights';

/**
 * "Por qué cambió": el último período contra el anterior y de dónde sale la diferencia, en palabras.
 * Los números los calcula el motor de escritorio (`desktop/engine/src/variation.rs`); acá solo se
 * cuentan. Sin `variation` (la web), no se muestra nada.
 */

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
/** Menos del 1 %: casi lo mismo. */
const SAME = 0.01;

const sign = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '');
const signed = (x: number) => `${sign(x)}${fmt(Math.abs(x))}`;
/** Una parte (0,12) como porcentaje, sin signo: «12 %». */
const share = (x: number) => `${pct(Math.abs(x) * 100)} %`;
const signedShare = (x: number) => `${sign(x)}${share(x)}`;
const dm = (iso: string) => {
  const [, m, d] = parts(iso);
  return `${d}/${m}`;
};
const month = (y: number, m: number, withYear: boolean) => new Date(y, m - 1, 1).toLocaleDateString('es-AR', withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });

const monthOnly = (m: number) => month(2000, m, false);
const lastDay = (iso: string) => {
  const [y, m, d] = parts(iso);
  return d === new Date(y, m, 0).getDate();
};
/** «de julio a septiembre» (con el año al final si hace falta). */
const months = (p: VariationSchema['antes'], withYear: boolean) => {
  const [y, m1] = parts(p.desde);
  const [, m2] = parts(p.hasta);
  return m1 === m2 ? month(y, m2, withYear) : `${monthOnly(m1)} a ${month(y, m2, withYear)}`;
};
/** «del 1 de octubre al 15 de noviembre». */
const days = (p: VariationSchema['antes'], withYear: boolean) => {
  const [, m1, d1] = parts(p.desde);
  const [y2, m2, d2] = parts(p.hasta);
  return `del ${d1} de ${monthOnly(m1)} al ${d2} de ${month(y2, m2, withYear)}`;
};

/**
 * Cómo se llaman los dos períodos: «diciembre» y «noviembre», «del 1 al 15 de marzo» y «los mismos días de
 * febrero», «el trimestre de octubre a diciembre» y «el trimestre de julio a septiembre», o semanas.
 */
export const periodNames = (v: VariationSchema): { after: string; before: string } => {
  const [ya, ma] = parts(v.despues.desde);
  const [yb, mb] = parts(v.antes.desde);
  if (v.periodo === 'semana') return { after: `la semana del ${dm(v.despues.desde)} al ${dm(v.despues.hasta)}`, before: 'la semana anterior' };
  const year = ya !== yb;
  if (v.periodo === 'trimestre') {
    if (!lastDay(v.despues.hasta)) return { after: days(v.despues, year), before: `los mismos días de ${months(v.antes, year).replace(' a ', ' y ')}` };
    return { after: `el trimestre de ${months(v.despues, year)}`, before: `el trimestre de ${months(v.antes, year)}` };
  }
  const name = (y: number, m: number) => month(y, m, year);
  if (v.parcial) return { after: `del 1 al ${parts(v.despues.hasta)[2]} de ${name(ya, ma)}`, before: `los mismos días de ${name(yb, mb)}` };
  return { after: name(ya, ma), before: name(yb, mb) };
};

/** «frente a» un período: «frente a noviembre», «frente al trimestre de…». */
const against = (name: string) => (name.startsWith('el ') ? `al ${name.slice(3)}` : `a ${name}`);
/** «en» un período: «en noviembre», pero «del 1 al 15 de marzo» va solo. */
const during = (name: string) => (name.startsWith('del ') ? name : `en ${name}`);

/** Las comparaciones que se pueden elegir, con su nombre corto. */
export const COMPARE_LABELS: Record<NonNullable<VariationSchema['comparacion']>, string> = {
  mes: 'Mes anterior',
  mes_anio: 'Mismo mes del año pasado',
  trimestre: 'Trimestre anterior',
  trimestre_anio: 'Mismo trimestre del año pasado',
  semana: 'Semana anterior',
};

/** El titular: cuánto subió o bajó lo que se mira, y entre qué períodos. */
export const headline = (v: VariationSchema): string => {
  const { after, before } = periodNames(v);
  const what = `«${inSentence(pretty(v.columna))}»`;
  const when = cap(during(after));
  if (v.variacion != null && Math.abs(v.variacion) < SAME) return `${when}, ${what} quedó casi igual que ${during(before)}.`;
  const how = v.diferencia > 0 ? 'subió' : 'bajó';
  const much = v.variacion != null ? ` ${share(v.variacion)}` : '';
  return `${when}, ${what} ${how}${much} frente ${against(before)}.`;
};

/** "pablo (+5,3 M, no estaba en noviembre)": cuánto movió y, si llegó o se fue, contra qué período. */
const mover = (v: VariationSchema) => (x: VariationValue) => {
  const tags = stateTags(v);
  const state = x.estado === 'nuevo' ? `, ${tags.nuevo}` : x.estado === 'perdido' ? `, ${tags.perdido}` : '';
  return `${x.valor} (${signed(x.diferencia)}${state})`;
};
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0]);

/** De dónde sale, en la categoría que mejor lo explica: los dos valores que más empujaron hacia el mismo lado (o, si se compensó, el que más subió y el que más bajó). */
export const explanation = (v: VariationSchema, c: VariationCategory): string => {
  const real = c.valores.filter((x) => x.estado != null);
  const flat = v.variacion != null && Math.abs(v.variacion) < SAME;
  if (flat) {
    const up = real.find((x) => x.diferencia > 0);
    const down = real.find((x) => x.diferencia < 0);
    if (!up || !down) return '';
    return `Se compensó: en «${inSentence(pretty(c.nombre))}», ${mover(v)(up)} subió y ${mover(v)(down)} bajó.`;
  }
  const toward = real.filter((x) => x.diferencia * v.diferencia > 0).slice(0, 2);
  if (!toward.length) return '';
  const most = c.explica >= 0.5 ? ` ${toward.length > 1 ? 'Entre los dos explican' : 'Explica'} el ${share(c.explica)} de la diferencia.` : '';
  return `Lo que más pesó, por «${inSentence(pretty(c.nombre))}»: ${list(toward.map(mover(v)))}.${most}`;
};

/** Los que llegaron y los que se fueron en una categoría, si hay. */
export const comings = (v: VariationSchema, c: VariationCategory): string => {
  const { after, before } = periodNames(v);
  const out: string[] = [];
  if (c.nuevos.cantidad) out.push(`${c.nuevos.cantidad === 1 ? '1 que no estaba' : `${c.nuevos.cantidad} que no estaban`} ${during(before)} ${c.nuevos.cantidad === 1 ? 'sumó' : 'sumaron'} ${signed(c.nuevos.suma)}`);
  if (c.perdidos.cantidad) out.push(`${c.perdidos.cantidad === 1 ? '1 que estaba no aparece' : `${c.perdidos.cantidad} que estaban no aparecen`} ${during(after)} (${signed(c.perdidos.suma)})`);
  return out.length ? `En «${inSentence(pretty(c.nombre))}», ${list(out)}.` : '';
};

/** Precio o cantidad: qué pesó más y cuánto cambiaron las unidades y los precios. */
export const priceText = (v: VariationSchema): { title: string; text: string; byPrice: boolean } | null => {
  const p = v.precio_cantidad;
  if (!p || Math.abs(p.precio) + Math.abs(p.cantidad) === 0) return null;
  const byPrice = Math.abs(p.precio) > Math.abs(p.cantidad);
  const title = byPrice ? 'Pesó más el precio que la cantidad.' : 'Pesó más la cantidad que el precio.';
  const [u0, u1] = p.unidades;
  const units = u0 > 0 ? `Se vendieron ${share(u1 / u0 - 1)} ${u1 >= u0 ? 'más' : 'menos'} unidades` : '';
  const prices = p.precios != null ? `los precios ${p.precios >= 0 ? 'subieron' : 'bajaron'} ${share(p.precios)} (en lo que se vendió en los dos períodos)` : '';
  const text = [units, prices].filter(Boolean).join(' y ');
  return { title, text: text ? `${text}.` : '', byPrice };
};

/** De cuánto a cuánto pasó, y contra el mismo período del año anterior si está. */
export const totals = (v: VariationSchema): string => {
  const year = v.anio_anterior?.total ? (v.despues.total ?? 0) / v.anio_anterior.total - 1 : null;
  return `${fmt(v.antes.total ?? 0)} → ${fmt(v.despues.total ?? 0)} (${signed(v.diferencia)}).${year != null ? ` Contra el mismo período del año anterior: ${signedShare(year)}.` : ''}`;
};

/** Todo "por qué cambió" en frases, para el informe y el mail: el titular, los totales, de dónde sale, quién llegó o se fue y precio o cantidad. */
export const whyLines = (v: VariationSchema): string[] => {
  const first = v.categorias[0];
  const price = priceText(v);
  return [headline(v), totals(v), first ? explanation(v, first) : '', first ? comings(v, first) : '', price ? `${price.title}${price.text ? ` ${price.text}` : ''}` : ''].filter(Boolean).map(comillas);
};

/** Cuánto movió cada valor, con su signo: para la tabla del informe. */
export const moved = signed;

/**
 * Qué dicen «nuevo» y «ya no está», con el período: un valor que no estaba en el anterior, o que estaba y en
 * el último no aparece. Corto, para que entre al lado del nombre.
 */
export const stateTags = (v: VariationSchema): { nuevo: string; perdido: string } => {
  if (v.periodo === 'semana') return { nuevo: 'no estaba la semana anterior', perdido: 'no está esta semana' };
  const year = parts(v.despues.desde)[0] !== parts(v.antes.desde)[0];
  if (v.periodo === 'trimestre') {
    const at = (p: VariationSchema['antes']) => (lastDay(p.hasta) ? `de ${months(p, year)}` : days(p, year));
    return { nuevo: `no estaba ${at(v.antes)}`, perdido: `no está ${at(v.despues)}` };
  }
  const [ya, ma] = parts(v.despues.desde);
  const [yb, mb] = parts(v.antes.desde);
  return { nuevo: `no estaba en ${month(yb, mb, year)}`, perdido: `no está en ${month(ya, ma, year)}` };
};

/** Una fila del puente: el valor, si es nuevo o se fue (contra qué período), y su barra. */
const Row: React.FC<{ x: VariationValue; max: number; tags: { nuevo: string; perdido: string }; isDark: boolean; onRows?: () => void }> = ({ x, max, tags, isDark, onRows }) => {
  // Raíz cuadrada: con un valor que se lleva casi todo (+349 M), los de +5 M siguen viéndose y en orden. La cifra de al lado es la exacta.
  const width = `${Math.max(3, Math.sqrt(Math.abs(x.diferencia) / max) * 100)}%`;
  const up = x.diferencia >= 0;
  const bar = up ? 'bg-pal-violet' : isDark ? 'bg-zinc-500' : 'bg-pal-ink';
  const tag = x.estado === 'nuevo' ? tags.nuevo : x.estado === 'perdido' ? tags.perdido : null;
  const name = (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate font-bold">{x.valor}</span>
      {tag && <span className={`shrink-0 rounded-mio-sm px-2 py-0.5 text-[11px] font-bold ${up ? 'bg-pal-violet text-white' : isDark ? 'bg-white/[0.12]' : 'bg-pal-mute'}`}>{tag}</span>}
    </span>
  );
  // Todas las barras arrancan en el mismo lugar: el largo es cuánto movió, el color si subió (el acento) o bajó (gris).
  return (
    <li className="col-span-3 grid grid-cols-subgrid items-center text-sm">
      {onRows ? (
        <button type="button" onClick={onRows} className="min-w-0 text-left underline-offset-4 hover:underline cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-pal-violet" title="Ver las filas">
          {name}
        </button>
      ) : name}
      <span className="flex" aria-hidden>
        <span className={`h-4 rounded-mio-sm ${bar}`} style={{ width }} />
      </span>
      <span className="text-right font-mono text-[13px] tabular-nums">{signed(x.diferencia)}</span>
    </li>
  );
};

/**
 * Una tarjeta con lo principal; "Ver de dónde sale" abre abajo, de lado a lado, el reparto y precio o cantidad.
 * `slide`: en una sola pantalla (Presentar), los dos bloques a lo alto y precio o cantidad como frase.
 */
export const PorQue: React.FC<{ v: VariationSchema; isDark: boolean; onRows?: (rows: NonNullable<Finding['rows']>) => void; slide?: boolean; tone?: Tone; span?: number }> = ({ v: first, isDark, onRows, slide, tone = 'ink', span = 5 }) => {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);
  // Otra comparación elegida (la pide al motor); con otro análisis, vuelve a la de siempre.
  const [chosen, setChosen] = useState<VariationSchema | null>(null);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);
  useEffect(() => {
    asked.current++;
    setChosen(null);
    setFailed(false);
  }, [first]);
  const v = chosen ?? first;
  const ids = first.comparaciones ?? [];
  const canChoose = !slide && inDesktop() && ids.length > 1 && first.comparacion != null;
  const choose = (id: (typeof ids)[number]) => {
    const n = ++asked.current;
    setFailed(false);
    if (id === first.comparacion || id === 'semana') return setChosen(null);
    desktop.why(first.columna, id).then(
      (r) => n === asked.current && (r ? setChosen(r) : setFailed(true)),
      () => n === asked.current && setFailed(true),
    );
  };
  const cats = v.categorias;
  const at = Math.min(pick, cats.length - 1);
  const c = cats[at];
  const { before } = periodNames(v);
  const big = v.variacion != null ? signedShare(v.variacion) : signed(v.diferencia);
  // El titular se explica con la categoría que mejor lo cuenta (la primera), mire lo que mire la persona abajo.
  const why = cats.length ? comillas(explanation(v, cats[0])) : '';
  const came = cats.length ? comillas(comings(v, cats[0])) : '';
  const price = priceText(v);
  const tall = slide ? 'lg:h-full lg:overflow-y-auto' : '';
  const max = c ? Math.max(...c.valores.map((x) => Math.abs(x.diferencia)), 1e-9) : 1;
  const tags = stateTags(v);
  const p = v.precio_cantidad;
  const tiles = p && price
    ? ([
        ['Por cantidad', p.cantidad, !price.byPrice],
        ['Por precio', p.precio, price.byPrice],
        ['Productos nuevos', p.nuevos, false],
        ['Los que no se vendieron', p.perdidos, false],
      ] as const).filter(([, x, lead]) => lead || x !== 0)
    : [];

  /** Contra qué período comparar: con el detalle, o en la tarjeta si no hay detalle que abrir (que es oscura en los dos modos). */
  const periods = (dark: boolean) => canChoose && (
    <div className={c ? '' : 'mb-6'}>
      <Segmented label="Comparar con" group="por-que-periodo" value={v.comparacion ?? first.comparacion!} isDark={dark} onChange={choose} options={ids.map((id) => ({ id, label: COMPARE_LABELS[id] }))} />
      {failed && <p className="mt-2 text-sm opacity-80">No pude calcular esa comparación. Probá de nuevo.</p>}
    </div>
  );

  return (
    <>
      <Block span={slide && !c ? 12 : span} tone={tone} kicker="Por qué cambió" isDark={isDark} sheet className={tall}>
        {!c && periods(true)}
        <p className={`${CIFRA} text-pal-lime`}>{big}</p>
        <h3 className={`mt-4 ${FRASE}`}>{comillas(headline(v))}</h3>
        <p className={`mt-2 text-white/80 ${DETALLE}`}>{totals(v)}</p>
        {slide && (why || came || price) && (
          <div className="mt-5 space-y-2 text-[15px] leading-relaxed text-white/90">
            {why && <p>{why}</p>}
            {came && <p>{came}</p>}
            {price && <p>{price.title} {price.text}</p>}
          </div>
        )}
        {!slide && (c || price) && (
          <button type="button" data-no-print aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`mt-auto self-start rounded-mio-sm pt-4 text-sm font-bold underline underline-offset-4 cursor-pointer ${FOCUS}`}>
            {open ? 'Ocultar de dónde sale' : 'Ver de dónde sale →'}
          </button>
        )}
      </Block>
      {(slide || open) && c && (
        <Block span={7} tone="white" kicker="De dónde sale la diferencia" isDark={isDark} className={tall}>
          <div className="mb-5 flex flex-wrap items-start gap-3">
            {periods(isDark)}
            {cats.length > 1 && (
              <Segmented label="Mirar por" group="por-que" value={at} isDark={isDark} onChange={setPick} options={cats.map((x, i) => ({ id: i, label: `Por ${x.nombre}` }))} />
            )}
          </div>
          <p className={`mb-4 text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
            {!slide && why && <span className={`mb-2 block text-[15px] leading-relaxed ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>{why} {came}</span>}
            Cuánto subió o bajó cada valor de &quot;{c.nombre}&quot; frente {against(before)}. Suman la diferencia total.
          </p>
          {/* El nombre toma solo lo que necesita (hasta 20rem, con su etiqueta) y la barra arranca enseguida. */}
          <ul className="grid grid-cols-[fit-content(20rem)_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5">
            {c.valores.map((x) => (
              <Row key={x.valor} x={x} max={max} tags={tags} isDark={isDark} onRows={onRows && x.estado != null ? () => onRows({ column: c.nombre, values: [x.valor] }) : undefined} />
            ))}
          </ul>
        </Block>
      )}
      {open && price && !slide && (
        <Block span={6} tone="violet" kicker="Precio o cantidad" isDark={isDark} className="[container-type:inline-size]">
          <div className="mio-dos flex-1 gap-x-10 gap-y-6">
            <div>
              <h3 className={H2}>{price.title}</h3>
              {price.text && <p className="mt-3 text-base leading-relaxed text-white/90">{price.text}</p>}
            </div>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2 self-end">
              {tiles.map(([label, x, lead]) => (
                <div key={label} className="min-w-0 rounded-mio-sm bg-white/[0.1] px-4 py-3.5">
                  <dt className="text-xs text-white/85">{label}</dt>
                  <dd className={`mt-1 text-xl font-extrabold tabular-nums tracking-[-0.02em] ${lead ? 'text-pal-lime' : ''}`}>{signed(x)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Block>
      )}
    </>
  );
};
