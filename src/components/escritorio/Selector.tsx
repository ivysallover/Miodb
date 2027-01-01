import React, { useEffect, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Esqueleto } from '@panel/components/charts/Esqueleto';
import { pretty } from '@panel/components/charts/plainText';
import { desktop, type Field, type Fields } from './desktop';
import { FROM_FILE } from './panorama';
import { PAD, muted, surface } from './ui';

/**
 * Una palabra de una frase que se puede cambiar ("la suma de monto por mes"): se lee como texto y al tocarla
 * abre el selector del sistema, que va encima, invisible. Toma el tamaño de letra de la frase.
 */
export function Hueco<T extends string>({ label, value, options, dark, shown, quiet = false, onChange }: {
  /** Qué se elige, para el lector de pantalla y al pasar el mouse. */
  label: string;
  value: T;
  options: { id: T; label: string; disabled?: boolean }[];
  /** Sobre un fondo oscuro o de color. */
  dark: boolean;
  /** Lo que se lee en la frase, si no es el nombre de la opción. */
  shown?: string;
  /** Todavía sin elegir (algo para sumar): solo el contorno. */
  quiet?: boolean;
  onChange: (v: T) => void;
}) {
  const skin = quiet
    ? `border border-dashed font-bold ${dark ? 'border-white/40 hover:bg-white/10' : 'border-zinc-400 text-zinc-600 hover:bg-pal-soft-2'}`
    : `font-extrabold ${dark ? 'bg-white/[0.16] hover:bg-white/[0.24]' : 'bg-pal-soft hover:bg-pal-soft-4'}`;
  return (
    <span title={label} className={`relative inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-mio-sm px-3 align-middle transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pal-violet ${skin}`}>
      <span className="truncate">{shown ?? options.find((o) => o.id === value)?.label ?? value}</span>
      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="absolute inset-0 w-full cursor-pointer text-base opacity-0">
        {options.map((o) => <option key={o.id} value={o.id} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </span>
  );
}

/** El nombre de una columna adentro de una frase: en minúscula, salvo una sigla (IVA). */
export const enFrase = (name: string) => {
  const nice = pretty(name);
  return /^\p{Lu}{2}/u.test(nice) ? nice : nice.charAt(0).toLowerCase() + nice.slice(1);
};

/** Mientras se lee la planilla (o lo que diga `children`), con la forma de lo que viene: la primera vez tarda (lo guardado se abre sin leerla); después es al instante. */
export const Leyendo: React.FC<{ isDark: boolean; children?: string }> = ({ isDark, children = 'Leyendo tu planilla. Tarda solo esta vez: después es al instante.' }) => (
  <section className={`mio-aparece rounded-mio ${PAD.normal} [animation-delay:150ms] ${surface(isDark)}`}>
    <p className={`flex items-center gap-2 ${muted(isDark)}`} role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {children}
    </p>
    <div className="mt-6 h-72"><Esqueleto /></div>
  </section>
);

/** Lo que se puede elegir de cada columna de la planilla abierta; `error` si no se pudo leer. */
export function useCampos() {
  const [fields, setFields] = useState<Fields | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    desktop.fields().then(setFields, (e) => setError(String(e?.message || e)));
  }, []);
  return { fields, error };
}

/** Una columna con pocos valores o de números que en realidad son grupos (un año, un código de zona). */
const FEW_NUMBERS = 31;
/** Las columnas por las que se puede agrupar. */
export const groupable = (f: Field) => !!f.desde || (!!f.valores && f.valores.length >= 1 && (f.tipo !== 'numérica' || f.valores.length <= FEW_NUMBERS));
/** Las columnas de números. */
export const numeric = (f: Field) => f.tipo === 'numérica';
/** Cuántos grupos tiene, como mucho, una columna para empezar por ella; ni el archivo de origen ni un código dicen mucho. */
const FEW_GROUPS = 12;
const plain = (name: string) => name !== FROM_FILE && !/(^|[_\s])(id|cod|codigo|código)($|[_\s])/i.test(name);
/** Las categorías que conviene ofrecer primero: con nombre propio y pocos grupos. */
export const telling = (f: Field) => plain(f.nombre) && (f.valores?.length ?? 0) <= FEW_GROUPS;
