import { useEffect, useRef } from 'react';

interface NeonConfettiProps {
  active: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  height: number;
  color: string;
  alpha: number;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'spark';
}

const NEON_COLORS = [
  '#00e5ff',
  '#ff47e6',
  '#9d6bff',
  '#22ff99',
  '#ffd154',
  '#f4f7ff',
];

export default function NeonConfetti({ active }: NeonConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (!active || hasTriggeredRef.current) {
      return;
    }
    hasTriggeredRef.current = true;

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles: Particle[] = [];
    const total = 130;

    // Two celebratory neon bursts from left-center and right-center upper-middle
    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      const originX = fromLeft ? width * 0.28 : width * 0.72;
      const originY = height * 0.35;
      const angle =
        (fromLeft ? -Math.PI * 0.32 : -Math.PI * 0.68) +
        (Math.random() - 0.5) * 1.15;
      const speed = 5 + Math.random() * 11;

      particles.push({
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: 5 + Math.random() * 6,
        height: 3 + Math.random() * 4,
        color: NEON_COLORS[i % NEON_COLORS.length],
        alpha: 1,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        shape: i % 4 === 0 ? 'spark' : 'rect',
      });
    }

    let rafId = 0;
    const startTime = performance.now();
    const maxDuration = 4200;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.vy += 0.22; // gentle gravity
        p.vx *= 0.988; // subtle air drag
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;

        if (elapsed > 2200) {
          p.alpha = Math.max(0, p.alpha - 0.022);
        }

        if (p.alpha <= 0.01 || p.y > height + 40) {
          continue;
        }
        aliveCount++;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;

        if (p.shape === 'spark') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.height / 2, p.size, p.height);
        }
        ctx.restore();
      }

      if (aliveCount > 0 && elapsed < maxDuration) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [active]);

  if (!active) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
