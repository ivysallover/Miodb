import React from 'react';

export type MioPetMood = 'reposo' | 'trabajando' | 'celebrando' | 'anomalia' | 'durmiendo';
export type MioPetMaterial = 'violet' | 'titanium' | 'blackChrome';

export interface MioPet2DProps {
  mood?: MioPetMood;
  material?: MioPetMaterial;
  size?: number;
  className?: string;
  showShadow?: boolean;
  animateOnHover?: boolean;
  isHovered?: boolean;
  animated?: boolean;
}

/**
 * MIO ESPÉCIMEN 01 — 2D Pixel Taxonomy Engine
 * EXACT 1:1 REPLICA OF USER'S CONCEPT (LÁMINA I & II)
 * With micro-animations tailored to each mood state on hover
 */
export const MioPet2D: React.FC<MioPet2DProps> = ({
  mood = 'reposo',
  material = 'violet',
  size = 180,
  className = '',
  showShadow = true,
  animateOnHover = true,
  isHovered = false,
  animated = false,
}) => {
  // 1 unidad de la grilla = 10 en el espacio del SVG. Todo se mide en unidades (`u`), con la grilla de
  // media unidad de la lámina "Espécimen 01" (la misma forma que el modelo 3D): contorno de ½u y sombra
  // dura desplazada 1u a la derecha y abajo, del mismo obsidiana.
  const U = 10;
  const WIDTH = 21 * U;
  const HEIGHT = 22 * U;
  const u = (n: number) => n * U;

  // El chasis (15u × 12u, esquinas cortadas 1u) empieza en x = 2,5u, y = 6u.
  const CX = u(2.5);
  const CY = u(6);

  // Paletas de la lámina IV: cuerpo, su luz (arriba e izquierda) y su sombra (abajo, derecha y pies).
  const PALETTES = {
    violet: { chassis: '#7647EB', hi: '#9B7AF2', lo: '#5934C4', feet: '#5934C4', screen: '#0E0C19', border: '#0E0C19', shadow: '#0E0C19', arm: '#BDF559' },
    titanium: { chassis: '#8E8E9C', hi: '#ABABB8', lo: '#6C6C79', feet: '#6C6C79', screen: '#0E0C19', border: '#0E0C19', shadow: '#0E0C19', arm: '#BDF559' },
    blackChrome: { chassis: '#1E1C27', hi: '#2E2B3B', lo: '#13111A', feet: '#13111A', screen: '#07060B', border: '#040306', shadow: '#040306', arm: '#BDF559' },
  };

  const p = PALETTES[material] || PALETTES.violet;
  const LIMA = '#BDF559';
  const ANOMALY_WHITE = '#FFFFFF';
  const SLEEP_DIM = '#556B2F';

  // Eye histogram bar heights [bar1, bar2, bar3] in units (max 4u)
  const eyeStates: Record<MioPetMood, { left: number[]; right: number[] }> = {
    reposo: { left: [2, 3, 2], right: [2, 3, 2] },
    trabajando: { left: [1, 2, 3], right: [3, 2, 1] },
    celebrando: { left: [2, 3, 4], right: [2, 3, 4] },
    anomalia: { left: [2, 2, 2], right: [2, 2, 4] },
    durmiendo: { left: [1, 1, 1], right: [1, 1, 1] },
  };

  const { left: leftBars, right: rightBars } = eyeStates[mood] || eyeStates.reposo;

  const isSleeping = mood === 'durmiendo';
  const isAnomaly = mood === 'anomalia';
  const isCelebrating = mood === 'celebrando';

  // Antenna color (white for anomaly as in Lámina II, otherwise lime #BDF559)
  const antennaColor = isAnomaly ? ANOMALY_WHITE : isSleeping ? '#6e8f32' : LIMA;

  // La pantalla (11u × 8u, esquinas rectas): x de 4,5u a 15,5u, y de 8u a 16u.
  const SX = u(4.5);
  const SY = u(8);

  // Los ojos se apoyan en y = 13u; el izquierdo empieza en 5,5u y el derecho en 11,5u (3 barras de 1u).
  const EYE_BASELINE = SY + u(5);
  const LEFT_EYE_X = SX + u(1);
  const RIGHT_EYE_X = SX + u(7);

  // Los brazos (1u × 3u, negro con la punta lima): a los costados, a media altura; festejando, arriba
  // de las esquinas con la punta lima hacia arriba.
  const ARM_Y = isCelebrating ? u(4) : u(12);
  const ARM_TIP_Y = isCelebrating ? u(4) : u(14);

  // El contorno del chasis: el chasis cortado agrandado ½u (`grow`), corrido (ox, oy) para la sombra.
  const chassisPath = (grow: number, ox = 0, oy = 0) => {
    const x0 = CX - u(grow) + ox, x1 = CX + u(15 + grow) + ox;
    const y0 = CY - u(grow) + oy, y1 = CY + u(12 + grow) + oy;
    const c = U;
    return `M ${x0 + c} ${y0} H ${x1 - c} V ${y0 + c} H ${x1} V ${y1 - c} H ${x1 - c} V ${y1} H ${x0 + c} V ${y1 - c} H ${x0} V ${y0 + c} H ${x0 + c} Z`;
  };

  // La silueta con contorno (antena, tallo, chasis, brazos y pies); corrida 1u es la sombra dura.
  const silhouette = (o = 0) => (
    <>
      <rect x={u(8) + o} y={u(0.5) + o} width={u(4)} height={u(4)} />
      <rect x={u(9.5) + o} y={u(4.5) + o} width={u(1)} height={u(1.5)} />
      <path d={chassisPath(0.5, o, o)} />
      <rect x={u(5) + o} y={u(17.5) + o} width={u(4)} height={u(3)} />
      <rect x={u(11) + o} y={u(17.5) + o} width={u(4)} height={u(3)} />
    </>
  );
  const armOutline = (x: number, o = 0) => <rect x={x - u(0.5) + o} y={ARM_Y - u(0.5) + o} width={u(2)} height={u(4)} />;

  const isActive = animated || isHovered;
  const rootClasses = [
    'mio-pet-svg select-none transition-transform duration-200',
    `mood-${mood}`,
    `mat-${material}`,
    animateOnHover ? 'can-hover cursor-pointer' : '',
    isActive ? 'is-active' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <svg
      width={size}
      height={(size * HEIGHT) / WIDTH}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={rootClasses}
      style={{ imageRendering: 'pixelated' }}
      xmlns="http://www.w3.org/2000/svg"
    >
      <style>{`
        /* ========================================================
           EMIL KOWALSKI MOTION PRINCIPLES (Strictly GPU-Accelerated)
           Transitions & Keyframes: Transform & Opacity Only
           ======================================================== */
        @media (prefers-reduced-motion: reduce) {
          .mio-pet-svg * {
            animation: none !important;
            transition: none !important;
          }
        }

        .mio-pet-svg .mio-char-group,
        .mio-pet-svg .mio-shadow-group {
          will-change: transform;
        }

        .mio-pet-svg .mio-eye-bar,
        .mio-pet-svg .mio-mouth,
        .mio-pet-svg .mio-antenna-cube,
        .mio-pet-svg .mio-arm-left,
        .mio-pet-svg .mio-arm-right,
        .mio-pet-svg .mio-shadow-group,
        .mio-pet-svg .mio-confetti {
          transform-box: fill-box;
          transform-origin: 50% 50%;
          will-change: transform;
        }

        /* ========================================================
           01 REPOSO: Gentle idle breath, eye blink & breathing shadow
           ======================================================== */
        .mio-pet-svg.mood-reposo:hover .mio-char-group,
        .mio-pet-svg.mood-reposo.is-active .mio-char-group,
        .group:hover .mio-pet-svg.mood-reposo .mio-char-group {
          animation: mio-reposo-breath 1.8s ease-in-out infinite;
        }
        .mio-pet-svg.mood-reposo:hover .mio-shadow-group,
        .mio-pet-svg.mood-reposo.is-active .mio-shadow-group,
        .group:hover .mio-pet-svg.mood-reposo .mio-shadow-group {
          animation: mio-reposo-shadow 1.8s ease-in-out infinite;
        }
        .mio-pet-svg.mood-reposo:hover .mio-eye-bar,
        .mio-pet-svg.mood-reposo.is-active .mio-eye-bar,
        .group:hover .mio-pet-svg.mood-reposo .mio-eye-bar {
          animation: mio-reposo-blink 3.4s infinite;
        }
        .mio-pet-svg.mood-reposo:hover .mio-antenna-cube,
        .mio-pet-svg.mood-reposo.is-active .mio-antenna-cube,
        .group:hover .mio-pet-svg.mood-reposo .mio-antenna-cube {
          animation: mio-reposo-glow 1.8s ease-in-out infinite;
        }

        @keyframes mio-reposo-breath {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-2.5px); }
        }
        @keyframes mio-reposo-shadow {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(0.95); opacity: 0.75; }
        }
        @keyframes mio-reposo-blink {
          0%, 91%, 100% { transform: scaleY(1); }
          95.5% { transform: scaleY(0.12); }
        }
        @keyframes mio-reposo-glow {
          0%, 100% { filter: drop-shadow(0 0 0px transparent); }
          50% { filter: drop-shadow(0 0 5px rgba(189, 245, 89, 0.85)); }
        }

        /* ========================================================
           02 TRABAJANDO: High-frequency data equalizer & telemetry pip
           ======================================================== */
        .mio-pet-svg.mood-trabajando:hover .mio-char-group,
        .mio-pet-svg.mood-trabajando.is-active .mio-char-group,
        .group:hover .mio-pet-svg.mood-trabajando .mio-char-group {
          animation: mio-work-hum 0.28s ease-in-out infinite;
        }
        .mio-pet-svg.mood-trabajando:hover .mio-shadow-group,
        .mio-pet-svg.mood-trabajando.is-active .mio-shadow-group,
        .group:hover .mio-pet-svg.mood-trabajando .mio-shadow-group {
          animation: mio-work-shadow 0.28s ease-in-out infinite;
        }
        .mio-pet-svg.mood-trabajando:hover .mio-eq-1,
        .mio-pet-svg.mood-trabajando.is-active .mio-eq-1,
        .group:hover .mio-pet-svg.mood-trabajando .mio-eq-1 {
          animation: mio-work-eq-1 0.36s ease-in-out infinite alternate;
        }
        .mio-pet-svg.mood-trabajando:hover .mio-eq-2,
        .mio-pet-svg.mood-trabajando.is-active .mio-eq-2,
        .group:hover .mio-pet-svg.mood-trabajando .mio-eq-2 {
          animation: mio-work-eq-2 0.44s ease-in-out infinite alternate;
        }
        .mio-pet-svg.mood-trabajando:hover .mio-eq-3,
        .mio-pet-svg.mood-trabajando.is-active .mio-eq-3,
        .group:hover .mio-pet-svg.mood-trabajando .mio-eq-3 {
          animation: mio-work-eq-3 0.30s ease-in-out infinite alternate;
        }
        .mio-pet-svg.mood-trabajando:hover .mio-status-pip,
        .mio-pet-svg.mood-trabajando.is-active .mio-status-pip,
        .group:hover .mio-pet-svg.mood-trabajando .mio-status-pip {
          animation: mio-work-pip 0.15s steps(2, end) infinite;
        }

        @keyframes mio-work-hum {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-1px); }
        }
        @keyframes mio-work-shadow {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(0.98); opacity: 0.88; }
        }
        @keyframes mio-work-eq-1 {
          0% { transform: scaleY(0.65); }
          100% { transform: scaleY(1.55); }
        }
        @keyframes mio-work-eq-2 {
          0% { transform: scaleY(1.45); }
          100% { transform: scaleY(0.55); }
        }
        @keyframes mio-work-eq-3 {
          0% { transform: scaleY(0.75); }
          100% { transform: scaleY(1.35); }
        }
        @keyframes mio-work-pip {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.15; }
        }

        /* ========================================================
           03 CELEBRANDO: Cheerful hop & tilt, smile pulse, arm pumps & pixel confetti
           ======================================================== */
        .mio-pet-svg.mood-celebrando:hover .mio-char-group,
        .mio-pet-svg.mood-celebrando.is-active .mio-char-group,
        .group:hover .mio-pet-svg.mood-celebrando .mio-char-group {
          animation: mio-celeb-hop 0.72s ease-in-out infinite;
        }
        .mio-pet-svg.mood-celebrando .mio-arm-left {
          transform-origin: 100% 100% !important;
        }
        .mio-pet-svg.mood-celebrando .mio-arm-right {
          transform-origin: 0% 100% !important;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-arm-left,
        .mio-pet-svg.mood-celebrando.is-active .mio-arm-left,
        .group:hover .mio-pet-svg.mood-celebrando .mio-arm-left {
          animation: mio-celeb-arm-left 0.72s ease-in-out infinite;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-arm-right,
        .mio-pet-svg.mood-celebrando.is-active .mio-arm-right,
        .group:hover .mio-pet-svg.mood-celebrando .mio-arm-right {
          animation: mio-celeb-arm-right 0.72s ease-in-out infinite;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-antenna-cube,
        .mio-pet-svg.mood-celebrando.is-active .mio-antenna-cube,
        .group:hover .mio-pet-svg.mood-celebrando .mio-antenna-cube {
          animation: mio-celeb-antenna 0.72s ease-in-out infinite;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-mouth,
        .mio-pet-svg.mood-celebrando.is-active .mio-mouth,
        .group:hover .mio-pet-svg.mood-celebrando .mio-mouth {
          animation: mio-celeb-smile 0.72s ease-in-out infinite;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-shadow-group,
        .mio-pet-svg.mood-celebrando.is-active .mio-shadow-group,
        .group:hover .mio-pet-svg.mood-celebrando .mio-shadow-group {
          animation: mio-celeb-shadow 0.72s ease-in-out infinite;
        }

        /* Confetti particles are hidden by default, bursting into life on hover / active */
        .mio-confetti {
          opacity: 0;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-1,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-1,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-1 {
          animation: mio-confetti-pop-1 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-2,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-2,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-2 {
          animation: mio-confetti-pop-2 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.12s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-3,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-3,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-3 {
          animation: mio-confetti-pop-3 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.22s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-4,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-4,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-4 {
          animation: mio-confetti-pop-4 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.16s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-5,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-5,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-5 {
          animation: mio-confetti-pop-5 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.08s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-6,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-6,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-6 {
          animation: mio-confetti-pop-6 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.28s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-7,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-7,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-7 {
          animation: mio-confetti-pop-7 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.18s;
        }
        .mio-pet-svg.mood-celebrando:hover .mio-confetti.c-8,
        .mio-pet-svg.mood-celebrando.is-active .mio-confetti.c-8,
        .group:hover .mio-pet-svg.mood-celebrando .mio-confetti.c-8 {
          animation: mio-confetti-pop-8 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite 0.34s;
        }

        @keyframes mio-celeb-hop {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          42% { transform: translateY(-8px) rotate(1.2deg); }
          78% { transform: translateY(0.5px) rotate(-0.5deg); }
        }
        @keyframes mio-celeb-arm-left {
          0%, 100% { transform: rotate(0deg); }
          42% { transform: rotate(-24deg); }
          78% { transform: rotate(-4deg); }
        }
        @keyframes mio-celeb-arm-right {
          0%, 100% { transform: rotate(0deg); }
          42% { transform: rotate(24deg); }
          78% { transform: rotate(4deg); }
        }
        @keyframes mio-celeb-shadow {
          0%, 100% { opacity: 1; transform: scale(1); }
          42% { opacity: 0.38; transform: scale(0.82); }
          78% { opacity: 1; transform: scale(1.02); }
        }
        @keyframes mio-celeb-antenna {
          0%, 100% { transform: scale(1); }
          42% { transform: scale(1.15); }
        }
        @keyframes mio-celeb-smile {
          0%, 100% { transform: scale(1); }
          42% { transform: scale(1.18); }
        }

        /* Pixel Confetti Trajectories */
        @keyframes mio-confetti-pop-1 {
          0% { transform: translate(0, 0) scale(0.3) rotate(0deg); opacity: 0; }
          20% { opacity: 1; transform: translate(-10px, -14px) scale(1.2) rotate(15deg); }
          60% { opacity: 0.9; transform: translate(-18px, -18px) scale(1.0) rotate(35deg); }
          100% { opacity: 0; transform: translate(-24px, -8px) scale(0.5) rotate(60deg); }
        }
        @keyframes mio-confetti-pop-2 {
          0% { transform: translate(0, 0) scale(0.3) rotate(0deg); opacity: 0; }
          20% { opacity: 1; transform: translate(12px, -16px) scale(1.2) rotate(-20deg); }
          60% { opacity: 0.9; transform: translate(20px, -20px) scale(1.0) rotate(-45deg); }
          100% { opacity: 0; transform: translate(26px, -10px) scale(0.5) rotate(-70deg); }
        }
        @keyframes mio-confetti-pop-3 {
          0% { transform: translate(0, 0) scale(0.3); opacity: 0; }
          25% { opacity: 1; transform: translate(1px, -22px) scale(1.3); }
          65% { opacity: 0.85; transform: translate(-2px, -28px) scale(0.9); }
          100% { opacity: 0; transform: translate(0px, -33px) scale(0.5); }
        }
        @keyframes mio-confetti-pop-4 {
          0% { transform: translate(0, 0) scale(0.3); opacity: 0; }
          20% { opacity: 1; transform: translate(-14px, -8px) scale(1.2); }
          65% { opacity: 0.8; transform: translate(-20px, 4px) scale(0.9); }
          100% { opacity: 0; transform: translate(-24px, 16px) scale(0.5); }
        }
        @keyframes mio-confetti-pop-5 {
          0% { transform: translate(0, 0) scale(0.3); opacity: 0; }
          20% { opacity: 1; transform: translate(14px, -9px) scale(1.2); }
          65% { opacity: 0.8; transform: translate(22px, 5px) scale(0.9); }
          100% { opacity: 0; transform: translate(26px, 18px) scale(0.5); }
        }
        @keyframes mio-confetti-pop-6 {
          0% { transform: translate(0, 0) scale(0.2); opacity: 0; }
          25% { opacity: 1; transform: translate(-8px, -18px) scale(1.1); }
          70% { opacity: 0.8; transform: translate(-13px, -24px) scale(0.8); }
          100% { opacity: 0; transform: translate(-16px, -28px) scale(0.4); }
        }
        @keyframes mio-confetti-pop-7 {
          0% { transform: translate(0, 0) scale(0.2); opacity: 0; }
          25% { opacity: 1; transform: translate(9px, -19px) scale(1.1); }
          70% { opacity: 0.8; transform: translate(14px, -25px) scale(0.8); }
          100% { opacity: 0; transform: translate(17px, -29px) scale(0.4); }
        }
        @keyframes mio-confetti-pop-8 {
          0% { transform: translate(0, 0) scale(0.2); opacity: 0; }
          20% { opacity: 1; transform: translate(4px, -16px) scale(1.0); }
          65% { opacity: 0.8; transform: translate(7px, -22px) scale(0.7); }
          100% { opacity: 0; transform: translate(9px, -25px) scale(0.3); }
        }

        /* ========================================================
           04 ANOMALÍA: Glitch jitter, shadow glitch, strobe & spike
           ======================================================== */
        .mio-pet-svg.mood-anomalia:hover .mio-char-group,
        .mio-pet-svg.mood-anomalia.is-active .mio-char-group,
        .group:hover .mio-pet-svg.mood-anomalia .mio-char-group {
          animation: mio-anom-glitch 0.22s steps(2, end) infinite;
        }
        .mio-pet-svg.mood-anomalia:hover .mio-shadow-group,
        .mio-pet-svg.mood-anomalia.is-active .mio-shadow-group,
        .group:hover .mio-pet-svg.mood-anomalia .mio-shadow-group {
          animation: mio-anom-shadow 0.22s steps(2, end) infinite;
        }
        .mio-pet-svg.mood-anomalia:hover .mio-antenna-cube,
        .mio-pet-svg.mood-anomalia.is-active .mio-antenna-cube,
        .group:hover .mio-pet-svg.mood-anomalia .mio-antenna-cube {
          animation: mio-anom-strobe 0.16s steps(2, end) infinite;
        }
        .mio-pet-svg.mood-anomalia:hover .mio-status-pip,
        .mio-pet-svg.mood-anomalia.is-active .mio-status-pip,
        .group:hover .mio-pet-svg.mood-anomalia .mio-status-pip {
          animation: mio-anom-pip 0.14s steps(2, end) infinite;
        }
        .mio-pet-svg.mood-anomalia:hover .mio-mouth,
        .mio-pet-svg.mood-anomalia.is-active .mio-mouth,
        .group:hover .mio-pet-svg.mood-anomalia .mio-mouth {
          animation: mio-anom-mouth 0.22s steps(2, end) infinite;
        }
        .mio-pet-svg.mood-anomalia:hover .mio-eye-spike,
        .mio-pet-svg.mood-anomalia.is-active .mio-eye-spike,
        .group:hover .mio-pet-svg.mood-anomalia .mio-eye-spike {
          animation: mio-anom-spike 0.22s steps(2, end) infinite;
        }

        @keyframes mio-anom-glitch {
          0%, 100% { transform: translate(0, 0); }
          20% { transform: translate(-2px, 0); }
          40% { transform: translate(2px, 0); }
          60% { transform: translate(-1.5px, 0.5px); }
          80% { transform: translate(1px, -0.5px); }
        }
        @keyframes mio-anom-shadow {
          0%, 100% { transform: translate(0, 0); }
          20% { transform: translate(-2px, 0); }
          40% { transform: translate(2px, 0); }
          60% { transform: translate(-1.5px, 0.5px); }
          80% { transform: translate(1px, -0.5px); }
        }
        @keyframes mio-anom-strobe {
          0%, 100% { opacity: 1; filter: drop-shadow(0 0 6px #FFFFFF); }
          50% { opacity: 0.3; filter: none; }
        }
        @keyframes mio-anom-pip {
          0%, 100% { fill: #E879F9; }
          50% { fill: #FFFFFF; }
        }
        @keyframes mio-anom-mouth {
          0%, 100% { transform: scaleX(1); }
          35% { transform: scaleX(1.1) translateX(-0.5px); }
          70% { transform: scaleX(0.9) translateX(0.5px); }
        }
        @keyframes mio-anom-spike {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(1.15); filter: drop-shadow(0 0 3px #BDF559); }
        }

        /* ========================================================
           05 DURMIENDO: Slow heavy breathing, expanding shadow & Z's
           ======================================================== */
        .mio-pet-svg.mood-durmiendo:hover .mio-char-group,
        .mio-pet-svg.mood-durmiendo.is-active .mio-char-group,
        .group:hover .mio-pet-svg.mood-durmiendo .mio-char-group {
          animation: mio-sleep-breath 2.4s ease-in-out infinite;
        }
        .mio-pet-svg.mood-durmiendo:hover .mio-shadow-group,
        .mio-pet-svg.mood-durmiendo.is-active .mio-shadow-group,
        .group:hover .mio-pet-svg.mood-durmiendo .mio-shadow-group {
          animation: mio-sleep-shadow 2.4s ease-in-out infinite;
        }
        .mio-pet-svg.mood-durmiendo:hover .mio-z-big,
        .mio-pet-svg.mood-durmiendo.is-active .mio-z-big,
        .group:hover .mio-pet-svg.mood-durmiendo .mio-z-big {
          animation: mio-sleep-z1 2.2s linear infinite;
        }
        .mio-pet-svg.mood-durmiendo:hover .mio-z-small,
        .mio-pet-svg.mood-durmiendo.is-active .mio-z-small,
        .group:hover .mio-pet-svg.mood-durmiendo .mio-z-small {
          animation: mio-sleep-z2 2.2s linear infinite;
          animation-delay: 0.8s;
        }
        .mio-pet-svg.mood-durmiendo:hover .mio-mouth,
        .mio-pet-svg.mood-durmiendo.is-active .mio-mouth,
        .group:hover .mio-pet-svg.mood-durmiendo .mio-mouth {
          animation: mio-sleep-mouth 2.4s ease-in-out infinite;
        }

        @keyframes mio-sleep-breath {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(1.5px); }
        }
        @keyframes mio-sleep-shadow {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.03); opacity: 0.95; }
        }
        @keyframes mio-sleep-z1 {
          0% { transform: translate(0, 0) scale(0.8); opacity: 0; }
          20% { opacity: 0.95; }
          75% { opacity: 0.8; }
          100% { transform: translate(5px, -18px) scale(1.2); opacity: 0; }
        }
        @keyframes mio-sleep-z2 {
          0% { transform: translate(0, 0) scale(0.7); opacity: 0; }
          25% { opacity: 0.9; }
          75% { opacity: 0.75; }
          100% { transform: translate(7px, -22px) scale(1.1); opacity: 0; }
        }
        @keyframes mio-sleep-mouth {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 0.75; }
        }
      `}</style>

      {/* 1. SOMBRA DURA: la silueta con contorno, corrida 1u a la derecha y abajo. */}
      {showShadow && (
        <g className="mio-shadow-group" fill={p.shadow} style={{ transformOrigin: '50% 50%' }}>
          {silhouette(U)}
          {armOutline(u(1.5), U)}
          {armOutline(u(17.5), U)}
        </g>
      )}

      {/* 2. EL PERSONAJE: se mueve entero, como un solo bloque. */}
      <g className="mio-char-group" style={{ transformOrigin: '50% 100%' }}>
        {/* A. Contorno obsidiana de ½u (y el tallo de la antena). */}
        <g fill={p.border}>{silhouette()}</g>

        {/* B. Brazos: 1u × 3u negros con la punta lima, cada uno se mueve entero. */}
        <g className="mio-arm-left" style={{ transformOrigin: isCelebrating ? '100% 100%' : '100% 0%' }}>
          <g fill={p.border}>{armOutline(u(1.5))}</g>
          <rect x={u(1.5)} y={ARM_TIP_Y} width={U} height={U} fill={isSleeping ? SLEEP_DIM : p.arm} />
        </g>
        <g className="mio-arm-right" style={{ transformOrigin: isCelebrating ? '0% 100%' : '0% 0%' }}>
          <g fill={p.border}>{armOutline(u(17.5))}</g>
          <rect x={u(17.5)} y={ARM_TIP_Y} width={U} height={U} fill={isSleeping ? SLEEP_DIM : p.arm} />
        </g>

        {/* C. Chasis violeta con su luz (arriba e izquierda) y su sombra (abajo y derecha). */}
        <path d={chassisPath(0)} fill={p.chassis} />
        <rect x={CX + U} y={CY} width={u(13)} height={u(0.5)} fill={p.hi} />
        <rect x={CX} y={CY + U} width={u(0.5)} height={u(10)} fill={p.hi} />
        <rect x={CX + u(14.5)} y={CY + U} width={u(0.5)} height={u(10)} fill={p.lo} />
        <rect x={CX + U} y={CY + u(11.5)} width={u(13)} height={u(0.5)} fill={p.lo} />

        {/* D. Pies (3u × 2u). */}
        <rect x={u(5.5)} y={u(18)} width={u(3)} height={u(2)} fill={p.feet} />
        <rect x={u(11.5)} y={u(18)} width={u(3)} height={u(2)} fill={p.feet} />

        {/* E. Antena: cubo lima de 3u. */}
        <rect className="mio-antenna-cube" style={{ transformOrigin: '50% 100%' }} x={u(8.5)} y={u(1)} width={u(3)} height={u(3)} fill={antennaColor} />

        {/* F. Pantalla obsidiana (11u × 8u). */}
        <rect x={SX} y={SY} width={u(11)} height={u(8)} fill={p.screen} />

        {/* E. EYES: HISTOGRAM BARS IN HIGH RELIEF */}
        {/* Left Eye: 3 adjacent bars at SX + 1u (width 3u total) */}
        <g>
          {leftBars.map((h, i) => {
            const barW = 1 * U;
            const barH = h * U;
            const barX = LEFT_EYE_X + i * barW;
            const barY = EYE_BASELINE - barH;
            return (
              <rect
                key={`l-bar-${i}`}
                className={`mio-eye-bar mio-eq-${i + 1}`}
                style={{ transformOrigin: '50% 100%' }}
                x={barX}
                y={barY}
                width={barW}
                height={barH}
                fill={LIMA}
              />
            );
          })}
        </g>

        {/* Right Eye: 3 adjacent bars at SX + 7u (width 3u total) */}
        <g>
          {rightBars.map((h, i) => {
            const barW = 1 * U;
            const barH = h * U;
            const barX = RIGHT_EYE_X + i * barW;
            const barY = EYE_BASELINE - barH;
            const isSpike = isAnomaly && i === 2;
            return (
              <rect
                key={`r-bar-${i}`}
                className={`mio-eye-bar mio-eq-${3 - i} ${isSpike ? 'mio-eye-spike' : ''}`}
                style={{ transformOrigin: '50% 100%' }}
                x={barX}
                y={barY}
                width={barW}
                height={barH}
                fill={LIMA}
              />
            );
          })}
        </g>

        {/* F. MOUTH / BASELINE INDICATOR (3u x 1u) */}
        {isSleeping ? (
          <rect
            className="mio-mouth"
            style={{ transformOrigin: '50% 50%' }}
            x={SX + 4 * U}
            y={SY + 6.2 * U}
            width={3 * U}
            height={0.3 * U}
            fill={LIMA}
            opacity={0.4}
          />
        ) : isAnomaly ? (
          <g className="mio-mouth" style={{ transformOrigin: '50% 50%' }} fill={LIMA}>
            <rect x={SX + 3.6 * U} y={SY + 6.0 * U} width={0.9 * U} height={0.6 * U} />
            <rect x={SX + 4.5 * U} y={SY + 6.5 * U} width={0.9 * U} height={0.6 * U} />
            <rect x={SX + 5.4 * U} y={SY + 6.0 * U} width={0.9 * U} height={0.6 * U} />
            <rect x={SX + 6.3 * U} y={SY + 6.5 * U} width={0.9 * U} height={0.6 * U} />
          </g>
        ) : isCelebrating ? (
          <g className="mio-mouth" style={{ transformOrigin: '50% 50%' }} fill={LIMA}>
            <rect x={SX + 3.8 * U} y={SY + 5.9 * U} width={0.7 * U} height={0.7 * U} />
            <rect x={SX + 4.5 * U} y={SY + 6.3 * U} width={2.0 * U} height={0.7 * U} />
            <rect x={SX + 6.5 * U} y={SY + 5.9 * U} width={0.7 * U} height={0.7 * U} />
          </g>
        ) : (
          <rect
            className="mio-mouth"
            style={{ transformOrigin: '50% 50%' }}
            x={SX + 4 * U}
            y={SY + 6 * U}
            width={3 * U}
            height={1 * U}
            fill={LIMA}
          />
        )}

        {/* G. Rejilla: tres ranuras de ½u × 1u debajo de la pantalla, a la izquierda. */}
        {[5.5, 6.5, 7.5].map((x) => <rect key={x} x={u(x)} y={u(16.5)} width={u(0.5)} height={U} fill={p.border} />)}

        {/* H. Luz de estado (1u), a la derecha. */}
        <rect className="mio-status-pip" x={u(13.5)} y={u(16.5)} width={U} height={U} fill={antennaColor} />

        {/* I. SLEEP "Z z" INDICATOR (Durmiendo) */}
        {isSleeping && (
          <g fill="#A78BFA" style={{ fontFamily: 'monospace', fontWeight: 900 }}>
            <text
              className="mio-z-big"
              style={{ transformOrigin: `${CX + 16 * U}px ${CY - 1.5 * U}px` }}
              x={CX + 15.5 * U}
              y={CY - 1 * U}
              fontSize="17"
              fill="#A78BFA"
            >
              Z
            </text>
            <text
              className="mio-z-small"
              style={{ transformOrigin: `${CX + 17.5 * U}px ${CY - 3.5 * U}px` }}
              x={CX + 17.2 * U}
              y={CY - 3 * U}
              fontSize="12"
              fill="#A78BFA"
            >
              z
            </text>
          </g>
        )}
      </g>

      {/* J. CELEBRATION PIXEL CONFETTI (Celebrando) */}
      {isCelebrating && (
        <g className="mio-confetti-group pointer-events-none">
          {/* Particle 1: Lime pixel, bursts top-left */}
          <rect className="mio-confetti c-1" x={CX + 2 * U} y={CY - 2 * U} width={1.2 * U} height={1.2 * U} fill="#BDF559" />
          {/* Particle 2: Purple pixel, bursts top-right */}
          <rect className="mio-confetti c-2" x={CX + 13 * U} y={CY - 2.5 * U} width={1.0 * U} height={1.0 * U} fill="#A78BFA" />
          {/* Particle 3: White spark, shoots straight up above antenna */}
          <rect className="mio-confetti c-3" x={CX + 7.0 * U} y={CY - 6 * U} width={1.2 * U} height={1.2 * U} fill="#FFFFFF" />
          {/* Particle 4: Fuchsia pixel, bursts mid-left */}
          <rect className="mio-confetti c-4" x={CX - 2 * U} y={CY + 1 * U} width={1.0 * U} height={1.0 * U} fill="#E879F9" />
          {/* Particle 5: Lime pixel, bursts mid-right */}
          <rect className="mio-confetti c-5" x={CX + 16.5 * U} y={CY + 1.5 * U} width={1.2 * U} height={1.2 * U} fill="#BDF559" />
          {/* Particle 6: Cyan data pixel, arcs upper-left */}
          <rect className="mio-confetti c-6" x={CX + 3.5 * U} y={CY - 4.5 * U} width={0.8 * U} height={0.8 * U} fill="#38BDF8" />
          {/* Particle 7: Yellow spark, arcs upper-right */}
          <rect className="mio-confetti c-7" x={CX + 11.5 * U} y={CY - 5 * U} width={0.9 * U} height={0.9 * U} fill="#FDE047" />
          {/* Particle 8: Pure white micro-pixel, floats top */}
          <rect className="mio-confetti c-8" x={CX + 8.5 * U} y={CY - 4 * U} width={0.8 * U} height={0.8 * U} fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
};
