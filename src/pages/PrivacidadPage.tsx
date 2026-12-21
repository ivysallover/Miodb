import React from 'react';
import { LegalPageShell, LegalSectionItem } from '@/components/dom/LegalPageShell';
import { Shield, Lock, Server, Cpu, Database } from 'lucide-react';

const SECTIONS: LegalSectionItem[] = [
  { id: 'sec-1', title: 'Responsable del Tratamiento' },
  { id: 'sec-2', title: 'Datos Recopilados' },
  { id: 'sec-3', title: 'Minimización de Datos' },
  { id: 'sec-4', title: 'Bases Legales' },
  { id: 'sec-5', title: 'Uso de los Datos' },
  { id: 'sec-6', title: 'No-venta y No Entrenamiento' },
  { id: 'sec-7', title: 'Sub-encargados de Tratamiento' },
  { id: 'sec-8', title: 'Transferencias Internacionales' },
  { id: 'sec-9', title: 'Análisis en tu computadora' },
  { id: 'sec-10', title: 'Derechos ARCO' },
  { id: 'sec-11', title: 'Disposiciones CCPA' },
  { id: 'sec-12', title: 'Brechas de Seguridad' },
  { id: 'sec-13', title: 'Leyenda Legal AAIP' },
  { id: 'sec-14', title: 'Privacidad de Menores' },
  { id: 'sec-15', title: 'Retención de Datos' },
  { id: 'sec-16', title: 'Modificaciones' },
];

export const PrivacidadPage: React.FC = () => {
  return (
    <LegalPageShell
      title="Política de Privacidad y Soberanía de Datos"
      subtitle="Bases legales, gobernanza de modelos predictivos y salvaguardas de confidencialidad de MIO Technologies."
      category="PROTECCIÓN DE ACTIVOS // RGPD · AAIP · CCPA"
      lastUpdated="Diciembre 2026"
      sections={SECTIONS}
    >
      {/* Zero-Training Highlight Card */}
      <div className="p-1 rounded-mio bg-emerald-500/10 ring-1 ring-emerald-500/20">
        <div className="p-6 rounded-[calc(1.5rem-2px)] bg-emerald-500/[0.05] text-sm leading-relaxed text-emerald-950 dark:text-emerald-200 space-y-2">
          <div className="font-bold flex items-center gap-2 text-emerald-900 dark:text-[#bdf559]">
            <Shield className="w-4 h-4 shrink-0" />
            <span>Tu planilla se analiza en tu compu:</span>
          </div>
          <p>
            La app de escritorio lee y analiza tus planillas en tu computadora. No las sube a ningún servidor ni las manda a servicios de inteligencia artificial. MIO Technologies no vende ni alquila tus datos.
          </p>
        </div>
      </div>

      {/* Section 1 */}
      <section id="sec-1" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          01 // RESPONSABLE
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          1. Responsable del Tratamiento
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          El responsable del tratamiento de los datos es MIO Technologies, con sede operativa en la Ciudad de Rosario, Santa Fe, República Argentina. Canal de contacto oficial de privacidad:{' '}
          <a href="mailto:privacidad@mio.app" className="underline font-semibold text-[#7647eb] dark:text-[#a78bfa]">
            privacidad@mio.app
          </a>.
        </p>
      </section>

      {/* Section 2 */}
      <section id="sec-2" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          02 // RECOPILACIÓN
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          2. Datos que recopilamos
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Recopilamos solo estos datos:
        </p>
        <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
          <li className="flex items-start gap-2">
            <span className="font-mono text-[#7647eb] dark:text-[#bdf559]">•</span>
            <span>Tu cuenta: correo electrónico, credenciales de ingreso (con Firebase Auth), tu nombre y foto si entrás con Google, y la versión de los términos que aceptaste, con su fecha.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-[#7647eb] dark:text-[#bdf559]">•</span>
            <span>Dirección IP y navegador, que registran nuestros proveedores de alojamiento e ingreso por seguridad.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-[#7647eb] dark:text-[#bdf559]">•</span>
            <span>Lo que nos escribís en el formulario de contacto o en una solicitud de arrepentimiento o baja.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-[#7647eb] dark:text-[#bdf559]">•</span>
            <span>Los análisis que decidís compartir desde la app: el nombre del archivo o del proyecto y el resultado, con totales, gráficos, nombres de categorías (que pueden ser clientes o productos) y la fecha y el monto de operaciones sueltas que aparecen en los gráficos. Si elegís «Con filas», también hasta 300 filas. Nunca la planilla entera.</span>
          </li>
        </ul>
      </section>

      {/* Section 3 */}
      <section id="sec-3" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          03 // MINIMIZACIÓN
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          3. Principio de minimización
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Aplicamos rigurosamente el principio de minimización (Art. 5 RGPD, Art. 4 Ley 25.326). Solo pedimos los datos necesarios para darte una cuenta, contestarte y mostrar lo que compartís.
        </p>
      </section>

      {/* Section 4 */}
      <section id="sec-4" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          04 // BASES JURÍDICAS
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          4. Bases legales del tratamiento
        </h2>
        <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
          <li className="flex items-start gap-2">
            <span className="font-mono text-emerald-600 font-bold">•</span>
            <span><strong>Consentimiento explícito:</strong> Para publicar los análisis que compartís y contestar lo que nos escribís.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-emerald-600 font-bold">•</span>
            <span><strong>Ejecución contractual:</strong> Para el mantenimiento de la cuenta de usuario y el uso de la app de escritorio.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-emerald-600 font-bold">•</span>
            <span><strong>Interés legítimo:</strong> Para garantizar la seguridad del sistema y prevenir accesos no autorizados o fraude.</span>
          </li>
        </ul>
      </section>

      {/* Section 5 */}
      <section id="sec-5" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          05 // FINALIDADES
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          5. Cómo usamos los datos
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Usamos los datos para que puedas ingresar, para mostrar los análisis que compartís a quien tenga el enlace, para contestar tus mensajes y para tramitar tus solicitudes. El análisis de tus planillas ocurre en tu computadora y no nos llega.
        </p>
      </section>

      {/* Section 6 */}
      <section id="sec-6" className="scroll-mt-24 space-y-4 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-emerald-600 dark:text-[#bdf559] font-semibold">
          06 // BLINDAJE B2B
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          6. No-venta, Confidencialidad y No Entrenamiento
        </h2>
        <div className="p-1 rounded-mio bg-black/[0.04] dark:bg-white/[0.05] ring-1 ring-black/[0.06] dark:ring-white/10">
          <div className="p-5 rounded-[calc(1rem-2px)] bg-white dark:bg-[#0e0c19] text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 space-y-2.5">
            <p className="font-semibold text-zinc-950 dark:text-white">Compromiso inquebrantable de privacidad y blindaje B2B:</p>
            <ul className="list-disc list-inside space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <li><strong>No-Venta:</strong> MIO jamás vende, comercializa, cede ni arrienda tus datos a terceros con fines publicitarios ni de intermediación de datos.</li>
              <li><strong>No Entrenamiento:</strong> MIO Technologies no usa tus planillas ni tus resultados para entrenar modelos de inteligencia artificial, propios o de terceros.</li>
              <li><strong>Propiedad Exclusiva:</strong> La titularidad de tus datos y de los modelos predictivos generados pertenece enteramente al usuario y su organización.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 7 — Sub-encargados Table with Double-Bezel Container */}
      <section id="sec-7" className="scroll-mt-24 space-y-4 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          07 // INFRAESTRUCTURA
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          7. Sub-encargados de Tratamiento
        </h2>

        <div className="overflow-x-auto rounded-mio border border-black/[0.08] dark:border-white/10 shadow-sm">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02]">
                <th className="p-3.5 font-mono font-semibold uppercase tracking-wider text-zinc-900 dark:text-white">Sub-encargado</th>
                <th className="p-3.5 font-mono font-semibold uppercase tracking-wider text-zinc-900 dark:text-white">Función</th>
                <th className="p-3.5 font-mono font-semibold uppercase tracking-wider text-zinc-900 dark:text-white">Seguridad & Certificaciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-zinc-600 dark:text-zinc-300">
              <tr>
                <td className="p-3.5 font-medium text-zinc-950 dark:text-white">Google Cloud / Firebase</td>
                <td className="p-3.5">Cuentas, mensajes, solicitudes y análisis compartidos</td>
                <td className="p-3.5">Infraestructura global, SOC 2, ISO 27001, encriptación en reposo AES-256.</td>
              </tr>
              <tr>
                <td className="p-3.5 font-medium text-zinc-950 dark:text-white">Cloudflare Inc.</td>
                <td className="p-3.5">Alojamiento del sitio y descarga de la app</td>
                <td className="p-3.5">Red global de distribución, con cifrado TLS.</td>
              </tr>
              <tr>
                <td className="p-3.5 font-medium text-zinc-950 dark:text-white">GitHub Inc.</td>
                <td className="p-3.5">Actualizaciones de la app, si Cloudflare no responde</td>
                <td className="p-3.5">Solo recibe el pedido de la versión nueva, con cifrado TLS.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 8 */}
      <section id="sec-8" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          08 // TRANSFRONTERIZO
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          8. Transferencias internacionales
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Los datos de la sección 2 pueden ser transferidos y alojados en servidores ubicados en Estados Unidos. Dichas transferencias se realizan bajo el amparo de Cláusulas Contractuales Tipo (SCCs) aprobadas por la Comisión Europea y estándares de adecuación reconocidos por la AAIP (Argentina).
        </p>
      </section>

      {/* Section 9 */}
      <section id="sec-9" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          09 // EN TU COMPU
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          9. Análisis en tu computadora
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Qué queda en tu computadora y qué puede salir de ella:
        </p>
        <ul className="space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
          <li className="flex items-start gap-2">
            <span className="font-mono text-emerald-600 font-bold">•</span>
            <span><strong>Queda en tu computadora:</strong> tus planillas, los proyectos y análisis guardados, lo que exportás y el registro de errores. Las contraseñas de tus bases de datos van al llavero del sistema.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-emerald-600 font-bold">•</span>
            <span><strong>Sale solo si lo pedís:</strong> el resultado de un análisis cuando tocás Compartir. Lo ve quien tenga el enlace, hasta que vence o lo das de baja.</span>
          </li>
        </ul>
      </section>

      {/* Section 10 */}
      <section id="sec-10" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          10 // DERECHOS ARCO
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          10. Derechos ARCO
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Como usuario, tienes el derecho en todo momento a Acceder, Rectificar, Cancelar u Oponerte al uso de tus datos. Puedes ejercer estos derechos enviando un correo a{' '}
          <a href="mailto:privacidad@mio.app" className="underline font-semibold text-[#7647eb] dark:text-[#a78bfa]">
            privacidad@mio.app
          </a>.
        </p>
      </section>

      {/* Section 11 */}
      <section id="sec-11" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          11 // CCPA (CALIFORNIA)
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          11. Disposiciones CCPA
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Para residentes de California: <strong>No vendemos ni compartimos tus datos personales.</strong> Tienes derecho a conocer qué datos recopilamos, solicitar su eliminación inmediata y no sufrir discriminación alguna.
        </p>
      </section>

      {/* Section 12 */}
      <section id="sec-12" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          12 // INCIDENTES
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          12. Protocolo de Brechas de Seguridad
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          En caso de producirse un incidente de seguridad que afecte datos personales, nos comprometemos a notificarlo a la autoridad de control competente y a los titulares afectados en un plazo no mayor a 72 horas (Art. 33/34 RGPD).
        </p>
      </section>

      {/* Section 13 — AAIP Double-Bezel */}
      <section id="sec-13" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          13 // AAIP (ARGENTINA)
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          13. Leyenda AAIP (República Argentina)
        </h2>
        <div className="p-1 rounded-mio bg-black/[0.04] dark:bg-white/[0.05] ring-1 ring-black/[0.06] dark:ring-white/10">
          <div className="p-5 rounded-[calc(1rem-2px)] bg-white dark:bg-[#0e0c19] text-xs sm:text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 italic">
            "El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326. La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales."
          </div>
        </div>
      </section>

      {/* Section 14 */}
      <section id="sec-14" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          14 // MENORES
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          14. Privacidad de menores
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          El servicio es exclusivo para personas mayores de 18 años. No recopilamos conscientemente información de menores de edad.
        </p>
      </section>

      {/* Section 15 */}
      <section id="sec-15" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          15 // CONSERVACIÓN
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          15. Retención de datos
        </h2>
        <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
          <li><strong>Datos de cuenta:</strong> Se conservan mientras la cuenta esté activa, y hasta 30 días posteriores a la solicitud de baja.</li>
          <li><strong>Planillas:</strong> No las recibimos ni las guardamos.</li>
          <li><strong>Análisis compartidos:</strong> Hasta que los das de baja. Si les pusiste vencimiento, dejan de abrirse en esa fecha.</li>
          <li><strong>Análisis guardados en la versión web anterior:</strong> Siguen en tu cuenta hasta que nos pidas borrarlos.</li>
        </ul>
      </section>

      {/* Section 16 */}
      <section id="sec-16" className="scroll-mt-24 space-y-3 pt-6 border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="font-mono text-[10px] uppercase tracking-widest text-[#7647eb] dark:text-[#bdf559] font-semibold">
          16 // HISTORIAL
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
          16. Modificaciones a la política
        </h2>
        <p className="text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
          Nos reservamos el derecho a modificar esta política en cualquier momento. Los cambios sustanciales serán comunicados con un preaviso mínimo de 30 días en la plataforma.
        </p>
      </section>
    </LegalPageShell>
  );
};

export default PrivacidadPage;
