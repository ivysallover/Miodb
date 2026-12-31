/**
 * Single source of truth for the landing's narrative structure.
 *
 * Story in five acts after the hero:
 *   02 El problema  ->  03 El método  ->  04 La prueba  ->  05 El equipo  ->  06 Descargar
 * Every consumer (progress rail, floating guide, section plates) reads from here,
 * so the order, numbering and copy of the story live in one place.
 */

export type GuideMood = 'reposo' | 'trabajando' | 'celebrando' | 'anomalia' | 'durmiendo';

export interface LandingSection {
  /** DOM id of the <section> */
  id: string;
  /** Two-digit index shown on plates and in the rail */
  index: string;
  /** Short label for the rail */
  label: string;
  /** What the floating MIO guide does when this section takes over the viewport. */
  guide?: {
    mood: GuideMood;
    line: string;
  };
}

export const LANDING_SECTIONS: readonly LandingSection[] = [
  { id: 'hero', index: '01', label: 'Inicio' },
  {
    id: 'problema',
    index: '02',
    label: 'Problema',
    guide: {
      mood: 'anomalia',
      line: 'Esto es lo que hoy se hace a mano. Fijate cómo se va tachando.',
    },
  },
  {
    id: 'ejemplo',
    index: '03',
    label: 'Ejemplo',
    guide: {
      mood: 'trabajando',
      line: 'Elegí un rubro y mirá qué encuentro en una planilla como la tuya.',
    },
  },
  {
    id: 'como-funciona',
    index: '04',
    label: 'Método',
    // No section-level guide: the stacked method drives the guide phase by phase (see lib/guide.ts);
    // on desktop the method is a flight with its own MIO in the scene.
  },
  {
    id: 'casos-estudio',
    index: '05',
    label: 'Prueba',
    guide: {
      mood: 'celebrando',
      line: 'Cuatro pruebas con ventas reales, día por día.',
    },
  },
  {
    id: 'para-quien',
    index: '06',
    label: 'Para quién',
  },
  {
    id: 'dudas',
    index: '07',
    label: 'Dudas',
  },
  {
    id: 'quienes-somos',
    index: '08',
    label: 'Equipo',
    guide: {
      mood: 'reposo',
      line: 'Nos armaron dos estudiantes de Ciencia de Datos en Rosario.',
    },
  },
  {
    id: 'cta',
    index: '09',
    label: 'Descargar',
    guide: {
      mood: 'celebrando',
      line: 'Bajame y abrí una planilla tuya, o mirá el ejemplo completo.',
    },
  },
] as const;

export const SECTION_BY_ID: Record<string, LandingSection> = Object.fromEntries(
  LANDING_SECTIONS.map((s) => [s.id, s])
);
