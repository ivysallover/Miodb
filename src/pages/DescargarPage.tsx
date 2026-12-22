import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SitioShell } from '@/components/dom/SitioShell';
import { BajarMio } from '@/components/ejemplo/BajarMio';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { HEADING, LINK, PAD, TITLE, lilac, muted, slab, slabText, surface } from '@/components/escritorio/ui';
import { useMioStore } from '@/utils/useMioStore';
import { ir } from '@/lib/ir';

/** Lo que avisa cada sistema al abrirla por primera vez (ver DEPLOY.md §3: todavía sin la firma de Apple ni la de Windows). */
const INSTALAR = [
  { sistema: 'En Mac', pasos: ['Abrí el archivo y arrastrá MIO a Aplicaciones.', 'La primera vez, la Mac avisa que no puede verificar al desarrollador: todavía no tenemos la firma de Apple.', 'Andá a Ajustes del Sistema, Privacidad y seguridad, y tocá «Abrir igualmente».'] },
  { sistema: 'En Windows', pasos: ['Abrí el instalador.', 'Si aparece «Windows protegió tu PC», es porque todavía no tenemos el certificado de Windows.', 'Tocá «Más información» y después «Ejecutar de todas formas».'] },
];

/** De dónde se baja MIO. También llegan acá las direcciones de la app web que se retiró (`/login`, `/projects`, `/dashboard`). */
export const DescargarPage: React.FC<{ retirada?: boolean }> = ({ retirada = false }) => {
  const isDark = useMioStore((s) => s.theme) === 'dark';
  return (
    <SitioShell actual="/descargar">
      <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:grid-cols-12">
        <section className={`flex flex-col justify-between gap-10 rounded-mio ${PAD.big} lg:col-span-8 ${slab(isDark)}`}>
          <div>
            <h1 className={TITLE}>{retirada ? 'MIO ahora es un programa para tu compu.' : 'Descargá MIO.'}</h1>
            <p className={`mt-4 max-w-xl text-lg leading-relaxed ${slabText(isDark)}`}>
              {retirada
                ? 'Ya no se usa desde la web. Bajalo, entrá con la misma cuenta y abrí tu planilla.'
                : 'Abrís tu planilla y ves qué se vende, qué se salió de lo normal y qué viene. Funciona sin internet una vez que ingresaste.'}
            </p>
          </div>
          <div><BajarMio isDark={isDark} /></div>
        </section>
        <section className={`flex flex-col justify-between gap-8 rounded-mio bg-pal-violet text-white lg:col-span-4 ${PAD.normal}`}>
          <MioPet2D mood="reposo" size={110} showShadow={false} animated />
          <div>
            <p className="text-[19px] font-extrabold leading-snug tracking-[-0.02em]">Tu planilla no sale de tu compu: se analiza ahí.</p>
            <button type="button" onClick={() => ir('/ejemplo')} className={`${LINK} mt-2 px-0 text-white`}>
              Verlo antes con un ejemplo <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </section>
        {INSTALAR.map((s) => (
          <section key={s.sistema} className={`rounded-mio lg:col-span-6 ${PAD.normal} ${surface(isDark)}`}>
            <h2 className={HEADING}>{s.sistema}</h2>
            <ol className={`mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed ${muted(isDark)}`}>
              {s.pasos.map((p) => <li key={p}>{p}</li>)}
            </ol>
          </section>
        ))}
        <section className={`flex flex-wrap items-center justify-between gap-4 rounded-mio lg:col-span-12 ${PAD.compact} ${lilac(isDark)}`}>
          <p className="text-[16px] font-bold">{retirada ? '¿Tenías análisis guardados en la web? Escribinos.' : '¿No te abre o tenés una duda? Escribinos.'}</p>
          <button type="button" onClick={() => ir('/contacto')} className={LINK}>Contacto <ArrowRight className="h-4 w-4" aria-hidden /></button>
        </section>
      </div>
    </SitioShell>
  );
};

export default DescargarPage;
