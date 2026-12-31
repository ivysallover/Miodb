import React, { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { SitioShell } from '@/components/dom/SitioShell';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { LINK, PAD, PRIMARY, TITLE, field, muted, slab } from '@/components/escritorio/ui';
import { TOPES, enviarMensaje, problemaMensaje } from '@/lib/contacto';
import { useMioStore } from '@/utils/useMioStore';
import { ir } from '@/lib/ir';

const VACIO = { nombre: '', email: '', empresa: '', mensaje: '' };

/** Escribirle a MIO: el mensaje queda en Firestore (`contacto.ts`) y se contesta por mail. */
export const ContactoPage: React.FC = () => {
  const isDark = useMioStore((s) => s.theme) === 'dark';
  const [m, setM] = useState(VACIO);
  const [estado, setEstado] = useState<'escribiendo' | 'enviando' | 'enviado'>('escribiendo');
  const [error, setError] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (estado === 'enviando') return;
    const p = problemaMensaje(m);
    setError(p);
    if (p) return;
    setEstado('enviando');
    try {
      await enviarMensaje(m);
      setEstado('enviado');
    } catch (err) {
      console.warn('[contacto] no se pudo guardar el mensaje', err);
      setError('No pudimos enviar tu mensaje. Revisá tu conexión y probá de nuevo.');
      setEstado('escribiendo');
    }
  };

  const campo = (id: 'nombre' | 'email' | 'empresa', label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      <input {...extra} value={m[id]} maxLength={TOPES[id]} onChange={(e) => setM({ ...m, [id]: e.target.value })} className={`${field(isDark)} w-full`} />
    </label>
  );

  return (
    <SitioShell actual="/contacto">
      <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:grid-cols-12">
        <section className={`flex flex-col justify-between gap-10 rounded-mio bg-pal-violet text-white lg:col-span-5 ${PAD.big}`}>
          <div>
            <h1 className={TITLE}>Escribinos.</h1>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-pal-on-dark">Contanos qué hacés y qué querés ver en tus planillas. Te contestamos por mail.</p>
          </div>
          <div>
            <MioPet2D mood={estado === 'enviado' ? 'celebrando' : estado === 'enviando' ? 'trabajando' : 'reposo'} size={130} showShadow={false} animated />
            <p className="mt-6 text-[15px] leading-relaxed text-pal-on-dark">Para arrepentirte de una contratación o pedir una baja, usá su formulario: te da una constancia.</p>
            <button type="button" onClick={() => ir('/arrepentimiento')} className={`${LINK} px-0 text-white`}>Arrepentimiento y bajas</button>
          </div>
        </section>
        <section className={`rounded-mio lg:col-span-7 ${PAD.big} ${slab(isDark)}`}>
          {estado === 'enviado' ? (
            <div role="status" className="flex h-full flex-col items-start justify-center gap-4">
              <h2 className={TITLE}>Nos llegó tu mensaje.</h2>
              <p className={`text-lg ${muted(isDark)}`}>Te contestamos a {m.email.trim()}.</p>
              <button type="button" onClick={() => { setM(VACIO); setEstado('escribiendo'); }} className={`${LINK} px-0`}>Escribir otro</button>
            </div>
          ) : (
            <form onSubmit={enviar} noValidate className="space-y-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {campo('nombre', 'Tu nombre', { autoComplete: 'name', required: true })}
                {campo('email', 'Tu mail', { type: 'email', autoComplete: 'email', required: true })}
              </div>
              {campo('empresa', 'Tu negocio o empresa (opcional)', { autoComplete: 'organization' })}
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Tu mensaje</span>
                <textarea required rows={7} value={m.mensaje} maxLength={TOPES.mensaje} onChange={(e) => setM({ ...m, mensaje: e.target.value })} className={`${field(isDark)} w-full py-3`} />
              </label>
              {error && <p role="alert" className={`text-sm font-bold ${isDark ? 'text-[#ff9aa8]' : 'text-[#c2283f]'}`}>{error}</p>}
              <div className="flex flex-wrap items-center gap-4">
                <button type="submit" disabled={estado === 'enviando'} className={PRIMARY}>
                  {estado === 'enviando' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Send className="h-5 w-5" aria-hidden />}
                  {estado === 'enviando' ? 'Enviando…' : 'Enviar'}
                </button>
                <p className={`min-w-0 flex-1 text-[13px] leading-snug ${muted(isDark)}`}>Guardamos lo que escribís solo para contestarte. No adjuntes planillas ni contraseñas.</p>
              </div>
            </form>
          )}
        </section>
      </div>
    </SitioShell>
  );
};

export default ContactoPage;
