import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import { SitioShell } from '@/components/dom/SitioShell';
import { SolicitudesAdmin } from '@/components/dom/SolicitudesAdmin';
import { MensajesAdmin } from '@/components/dom/MensajesAdmin';
import { PAD, PRIMARY, TITLE, muted, slab, soft } from '@/components/escritorio/ui';
import { authMessage } from '@/lib/authErrors';
import { auth } from '@/lib/firebaseAuth';
import { useFounderAuth } from '@/utils/useFounderAuth';
import { useMioStore } from '@/utils/useMioStore';

/**
 * Lo que le llega a MIO por la web: las solicitudes de arrepentimiento y baja, y los mensajes de contacto.
 * Solo para quien administra (`useFounderAuth`); además, las reglas de Firestore no dejan leerlos a nadie más.
 */
export const AdminPage: React.FC = () => {
  const isDark = useMioStore((s) => s.theme) === 'dark';
  const { isAuthorized, currentUser } = useFounderAuth();
  const [error, setError] = useState<string | null>(null);

  const entrar = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      setError(authMessage(e));
    }
  };

  return (
    <SitioShell>
      <section className={`flex flex-wrap items-end justify-between gap-6 rounded-mio ${PAD.normal} ${slab(isDark)}`}>
        <div>
          <h1 className={TITLE}>Administración</h1>
          <p className={`mt-3 text-base ${muted(isDark)}`} role="status">
            {isAuthorized === null ? 'Comprobando tu cuenta…' : !currentUser ? 'Entrá con la cuenta que administra MIO.' : isAuthorized ? currentUser.email : `${currentUser.email} no administra MIO.`}
          </p>
          {error && <p role="alert" className="mt-2 text-sm font-bold text-[#c2283f]">{error}</p>}
        </div>
        {currentUser ? (
          <button type="button" onClick={() => signOut(auth)} className={soft(isDark)}><LogOut className="h-4 w-4" aria-hidden /> Salir</button>
        ) : (
          isAuthorized !== null && <button type="button" onClick={entrar} className={PRIMARY}><LogIn className="h-5 w-5" aria-hidden /> Entrar con Google</button>
        )}
      </section>
      {isAuthorized && currentUser && (
        <React.Fragment key={currentUser.uid}>
          <SolicitudesAdmin />
          <MensajesAdmin />
        </React.Fragment>
      )}
    </SitioShell>
  );
};

export default AdminPage;
