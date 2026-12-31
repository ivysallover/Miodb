import React, { useState } from 'react';
import { useSmoothScroll } from '@/app/providers/SmoothScrollProvider';
import { Sun, Moon, ArrowRight, Activity, Download, Mail } from 'lucide-react';
import { useMioStore } from '@/utils/useMioStore';
import { BubbleArrowButton } from '@/components/ui/BubbleArrowButton';
import { motion, AnimatePresence } from 'framer-motion';
import { playMioDevSound } from '@/lib/sound';
import { useFounderAuth } from '@/utils/useFounderAuth';

export const NavbarDOM: React.FC = () => {
  const { scrollTo } = useSmoothScroll();
  const theme = useMioStore((s) => s.theme);
  const setTheme = useMioStore((s) => s.setTheme);
  const isDark = theme === 'dark';
  
  // State
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Founder Authorization state (Tadeo & Milena)
  const { isAuthorized } = useFounderAuth();

  const navigateTo = (path: string) => {
    playMioDevSound('select');
    setMobileMenuOpen(false);
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNavClick = (targetId: string) => {
    playMioDevSound('select');
    setMobileMenuOpen(false);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/' + targetId);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else {
      scrollTo(targetId);
    }
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 pointer-events-none select-none">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-3.5 sm:pt-4 flex items-center justify-between gap-4">
          
          {/* Brand & Editorial Links (Left Floating Island) */}
          <div
            className={`pointer-events-auto flex items-center gap-6 px-3.5 sm:px-4 py-2 rounded-mio border transition-colors duration-300 ${
              isDark
                ? 'bg-[#0e0d16] border-white/[0.08] text-white'
                : 'bg-white border-zinc-200/80 text-zinc-950'
            }`}
          >
            <button
              onClick={() => navigateTo('/')}
              className="flex items-center gap-2.5 group cursor-pointer focus:outline-none shrink-0"
            >
              {/* 9-Block Pixel Matrix Monogram (Legency Style) */}
              <div className="grid grid-cols-3 gap-0.5 w-5 h-5 shrink-0 group-hover:scale-105 transition-transform">
                {[1, 1, 1, 1, 0, 1, 1, 1, 1].map((val, i) => (
                  <div
                    key={i}
                    className={`w-1.5 h-1.5 rounded-[1px] ${
                      val ? 'bg-[#bdf559]' : 'bg-transparent'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-mono font-bold text-lg tracking-tight ${
                    isDark ? 'text-white' : 'text-zinc-950'
                  }`}
                >
                  MIO
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#bdf559]" />
              </div>
            </button>

            {/* Editorial Navigation Links (Desktop Center) */}
            <nav
              className={`hidden xl:flex items-center gap-6 text-xs uppercase tracking-wider font-semibold transition-colors ${
                isDark ? 'text-zinc-400' : 'text-zinc-600'
              }`}
            >
              <button
                onClick={() => handleNavClick('#problema')}
                className={`transition-colors cursor-pointer ${
                  isDark ? 'hover:text-white' : 'hover:text-zinc-950'
                }`}
              >
                El problema
              </button>
              <button
                onClick={() => handleNavClick('#como-funciona')}
                className={`transition-colors cursor-pointer ${
                  isDark ? 'hover:text-white' : 'hover:text-zinc-950'
                }`}
              >
                Cómo Funciona
              </button>
              <button
                onClick={() => handleNavClick('#quienes-somos')}
                className={`transition-colors cursor-pointer ${
                  isDark ? 'hover:text-white' : 'hover:text-zinc-950'
                }`}
              >
                Equipo
              </button>
            </nav>
          </div>

          {/* Core Action Suite: Admin + Contacto + Theme Switch + CTA (Right Floating Island) */}
          <div
            className={`pointer-events-auto flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 rounded-mio border transition-colors duration-300 ${
              isDark
                ? 'bg-[#0e0d16] border-white/[0.08] text-white'
                : 'bg-white border-zinc-200/80 text-zinc-950'
            }`}
          >
            
            {/* Admin Badge Button (Exclusive for founders/admins) */}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => navigateTo('/admin')}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-mio-sm text-xs font-mono font-bold transition-all border cursor-pointer ${
                  isDark
                    ? 'bg-[#bdf559]/10 text-[#bdf559] border-[#bdf559]/30 hover:bg-[#bdf559]/20'
                    : 'bg-[#bdf559]/20 text-zinc-950 border-[#bdf559] hover:bg-[#bdf559]/30'
                }`}
                title="Solicitudes y mensajes"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}

            {/* Test-Pet Sandbox Button (Exclusive for founders) */}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => navigateTo('/test-pet')}
                className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-mio-sm text-xs font-mono font-bold transition-all border cursor-pointer ${
                  isDark
                    ? 'bg-[#7647eb]/20 text-[#a78bfa] border-[#7647eb]/40 hover:bg-[#7647eb]/30'
                    : 'bg-[#7647eb]/10 text-[#602cd1] border-[#7647eb]/30 hover:bg-[#7647eb]/20'
                }`}
                title="Laboratorio MIO-PET (2D & 3D)"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#bdf559]" />
                <span>TEST-PET</span>
              </button>
            )}

            {/* Contacto */}
            <button
              type="button"
              onClick={() => navigateTo('/contacto')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-mio-sm text-xs font-semibold transition-all border cursor-pointer ${
                isDark
                  ? 'border-white/10 text-white hover:bg-white/[0.08]'
                  : 'border-zinc-300 text-zinc-900 hover:bg-zinc-100'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Contacto</span>
            </button>

            {/* Segmented Light / Dark Switch Button */}
            <div
              className={`hidden lg:flex items-center p-0.5 rounded-mio-sm border transition-colors ${
                isDark
                  ? 'bg-white/[0.05] border-white/10'
                  : 'bg-black/[0.04] border-black/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-mio-sm text-xs font-medium transition-all cursor-pointer ${
                  !isDark
                    ? 'bg-white text-zinc-950 font-semibold shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
                aria-label="Activar modo claro"
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden xl:inline">Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-mio-sm text-xs font-medium transition-all cursor-pointer ${
                  isDark
                    ? 'bg-zinc-800 text-white font-semibold shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
                aria-label="Activar modo oscuro"
              >
                <Moon className="w-3.5 h-3.5 text-[#bdf559]" />
                <span className="hidden xl:inline">Oscuro</span>
              </button>
            </div>

            {/* Primary Desktop CTA */}
            <div className="hidden sm:block">
              <BubbleArrowButton
                size="sm"
                variant="primary"
                onClick={() => navigateTo('/descargar')}
              >
                Descargar
              </BubbleArrowButton>
            </div>

            {/* Mobile Hamburger Toggle Button with fluid kinetic lines */}
            <button
              type="button"
              onClick={() => {
                playMioDevSound('tick');
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              className={`xl:hidden w-9 h-9 rounded-mio-sm border flex items-center justify-center transition-all duration-200 active:scale-[0.95] cursor-pointer ${
                isDark
                  ? 'border-white/10 bg-white/[0.04] text-white hover:bg-white/[0.08]'
                  : 'border-black/10 bg-black/[0.04] text-zinc-950 hover:bg-black/[0.08]'
              }`}
              aria-label="Alternar menú de navegación"
            >
              <div className="w-5 h-4 relative flex items-center justify-center">
                <span
                  className={`absolute h-0.5 w-[18px] bg-current rounded-full transition-all duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    mobileMenuOpen ? 'rotate-45 translate-y-0' : '-translate-y-1.5'
                  }`}
                />
                <span
                  className={`absolute h-0.5 w-[18px] bg-current rounded-full transition-all duration-200 ${
                    mobileMenuOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                  }`}
                />
                <span
                  className={`absolute h-0.5 w-[18px] bg-current rounded-full transition-all duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    mobileMenuOpen ? '-rotate-45 translate-y-0' : 'translate-y-1.5'
                  }`}
                />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 top-20 z-40 bg-black/60 backdrop-blur-md xl:hidden"
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              className={`fixed inset-x-4 top-20 z-50 p-6 rounded-mio border shadow-2xl backdrop-blur-2xl xl:hidden max-h-[85vh] overflow-y-auto ${
                isDark
                  ? 'bg-[#0e0d16] border-white/[0.1] text-white shadow-black/80'
                  : 'bg-white border-zinc-200 text-zinc-950 shadow-zinc-900/10'
              }`}
            >
              <div className="space-y-4">
                {/* Core App Actions Row */}
                <div className={`grid ${isAuthorized ? 'grid-cols-3' : 'grid-cols-2'} gap-2 pb-2 border-b border-black/[0.06] dark:border-white/[0.08]`}>
                  {/* Solo para quien administra (`useFounderAuth`); las reglas de Firestore igual lo comprueban. */}
                  {isAuthorized && (
                    <button
                      type="button"
                      onClick={() => navigateTo('/admin')}
                      className="p-2.5 rounded-mio-sm border border-[#bdf559]/30 bg-[#bdf559]/10 text-xs font-mono font-bold flex flex-col items-center gap-1.5 cursor-pointer text-[#bdf559]"
                    >
                      <Activity className="w-4 h-4" />
                      <span>Admin</span>
                    </button>
                  )}
                  {([['/descargar', 'Descargar', Download], ['/contacto', 'Contacto', Mail]] as const).map(([path, label, Icon]) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => navigateTo(path)}
                      className={`p-2.5 rounded-mio-sm border text-xs font-semibold flex flex-col items-center gap-1.5 cursor-pointer ${
                        isDark ? 'border-white/10 bg-white/[0.04]' : 'border-zinc-200 bg-zinc-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#7647eb]" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Section Anchors */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('#problema')}
                    className={`w-full text-left p-3 rounded-mio-sm text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'
                    }`}
                  >
                    <span>El problema</span>
                    <ArrowRight className="w-4 h-4 text-zinc-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('#como-funciona')}
                    className={`w-full text-left p-3 rounded-mio-sm text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'
                    }`}
                  >
                    <span>Cómo funciona</span>
                    <ArrowRight className="w-4 h-4 text-zinc-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('#quienes-somos')}
                    className={`w-full text-left p-3 rounded-mio-sm text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'
                    }`}
                  >
                    <span>Quiénes somos</span>
                    <ArrowRight className="w-4 h-4 text-zinc-400" />
                  </button>

                  {isAuthorized && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigateTo('/test-pet');
                      }}
                      className={`w-full text-left p-3 rounded-mio-sm text-sm font-mono font-bold flex items-center justify-between transition-colors cursor-pointer border ${
                        isDark
                          ? 'border-[#7647eb]/40 bg-[#7647eb]/15 text-[#a78bfa]'
                          : 'border-[#7647eb]/30 bg-[#7647eb]/10 text-[#602cd1]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#bdf559]" />
                        <span>Laboratorio MIO-PET</span>
                      </span>
                      <span className="text-xs opacity-70">2D + 3D →</span>
                    </button>
                  )}
                </div>

                {/* Theme Selector for Mobile */}
                <div className="pt-2 flex items-center justify-between border-t border-black/[0.06] dark:border-white/[0.08]">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 font-semibold">Tema</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`px-3 py-1 rounded-mio-sm text-xs font-semibold ${
                        !isDark ? 'bg-zinc-950 text-white' : 'text-zinc-400 border border-white/10'
                      }`}
                    >
                      Claro
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`px-3 py-1 rounded-mio-sm text-xs font-semibold ${
                        isDark ? 'bg-white text-zinc-950' : 'text-zinc-600 border border-black/10'
                      }`}
                    >
                      Oscuro
                    </button>
                  </div>
                </div>

                {/* Mobile CTA */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('/descargar')}
                    className="w-full py-3.5 px-4 min-h-[48px] rounded-mio-sm bg-[#7647eb] hover:bg-[#602cd1] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Descargar MIO</span>
                    <ArrowRight className="w-4 h-4 text-[#bdf559]" />
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default NavbarDOM;
