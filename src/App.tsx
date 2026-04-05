import { useEffect, useRef, useState, useCallback } from 'react';
import './App.css';

// --- Real astronomical data (from NASA / JPL) ---
const REAL_DATA = {
  sunMass: 1.989e30, // kg
  earthMass: 5.972e24, // kg
  moonMass: 7.348e22, // kg
  sunRadius: 696340, // km
  earthRadius: 6371, // km
  moonRadius: 1737.5, // km
  earthSunDistance: 149598262, // km (1 AU)
  earthMoonDistance: 384400, // km
  earthOrbitalPeriod: 365.25, // days
  moonOrbitalPeriod: 27.322, // days (sidereal)
  earthOrbitalSpeed: 107218, // km/h
  moonOrbitalSpeed: 3680.5, // km/h
  sunOrbitalSpeed: 0.036, // km/h (Sun's wobble around Sun-Earth barycenter)
  earthOrbitEccentricity: 0.0167,
  moonOrbitEccentricity: 0.0549,
  moonOrbitInclination: 5.145, // degrees to ecliptic
};

// Sun-Earth barycenter ratio: Sun wobbles slightly opposite to Earth
// Barycenter offset = earthMass / (sunMass + earthMass) * distance ≈ 449 km from Sun center
// Real barycenter ratio (for reference): ~3e-6
const _BARYCENTER_RATIO = REAL_DATA.earthMass / (REAL_DATA.sunMass + REAL_DATA.earthMass);
void _BARYCENTER_RATIO;
// Exaggerated for visibility (real ratio is ~3e-6, we use ~0.03 so the wobble is visible)
const SUN_WOBBLE_FACTOR = 0.03;

// Helper: compute positions at a given time
function computePositions(
  t: number,
  centerX: number,
  centerY: number,
  earthOrbitRadius: number,
  moonOrbitRadius: number,
) {
  const earthEcc = REAL_DATA.earthOrbitEccentricity;
  const moonEcc = REAL_DATA.moonOrbitEccentricity;
  const moonSpeedRatio = REAL_DATA.earthOrbitalPeriod / REAL_DATA.moonOrbitalPeriod;
  const moonInclination = (REAL_DATA.moonOrbitInclination * Math.PI) / 180;

  const earthAngle = t;
  const earthR = earthOrbitRadius * (1 - earthEcc * earthEcc) / (1 + earthEcc * Math.cos(earthAngle));

  // Sun wobbles opposite to Earth around barycenter
  const sunWobbleR = earthR * SUN_WOBBLE_FACTOR;
  const sunX = centerX - sunWobbleR * Math.cos(earthAngle);
  const sunY = centerY - sunWobbleR * Math.sin(earthAngle);

  // Earth orbits barycenter (center of screen)
  const earthX = centerX + earthR * Math.cos(earthAngle);
  const earthY = centerY + earthR * Math.sin(earthAngle);

  // Moon orbits Earth
  const moonAngle = t * moonSpeedRatio;
  const moonR = moonOrbitRadius * (1 - moonEcc * moonEcc) / (1 + moonEcc * Math.cos(moonAngle));
  const moonX = earthX + moonR * Math.cos(moonAngle);
  const moonY = earthY + moonR * Math.sin(moonAngle) * Math.cos(moonInclination);

  return { sunX, sunY, earthX, earthY, moonX, moonY, earthR, moonR, earthAngle, moonAngle };
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const timeRef = useRef<number>(0);
  const prevTimeRef = useRef<number>(0);
  const [speed, setSpeed] = useState<number>(1);
  const [showOrbits, setShowOrbits] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showDistances, setShowDistances] = useState<boolean>(true);
  const [showTrails, setShowTrails] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const speedRef = useRef(speed);
  const pausedRef = useRef(isPaused);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const W = canvas.width;
    const H = canvas.height;
    const centerX = W / 2;
    const centerY = H / 2;

    const earthOrbitRadius = Math.min(W, H) * 0.32;
    const moonOrbitRadius = earthOrbitRadius * 0.12;

    const sunSize = Math.min(W, H) * 0.05;
    const earthSize = Math.min(W, H) * 0.018;
    const moonSize = Math.min(W, H) * 0.009;

    // Time progression
    prevTimeRef.current = timeRef.current;
    if (!pausedRef.current) {
      timeRef.current += 0.005 * speedRef.current;
    }
    const t = timeRef.current;
    const tPrev = prevTimeRef.current;

    const earthEcc = REAL_DATA.earthOrbitEccentricity;
    const moonEcc = REAL_DATA.moonOrbitEccentricity;
    const moonSpeedRatio = REAL_DATA.earthOrbitalPeriod / REAL_DATA.moonOrbitalPeriod;
    const moonInclination = (REAL_DATA.moonOrbitInclination * Math.PI) / 180;

    // Current positions
    const pos = computePositions(t, centerX, centerY, earthOrbitRadius, moonOrbitRadius);
    const posPrev = computePositions(tPrev, centerX, centerY, earthOrbitRadius, moonOrbitRadius);

    // --- Compute dynamic real-world distances ---
    // Scale factor: pixels to km
    const scaleKmPerPx = REAL_DATA.earthSunDistance / earthOrbitRadius;

    const sunEarthDistPx = Math.sqrt((pos.sunX - pos.earthX) ** 2 + (pos.sunY - pos.earthY) ** 2);
    const earthMoonDistPx = Math.sqrt((pos.earthX - pos.moonX) ** 2 + (pos.earthY - pos.moonY) ** 2);
    const sunMoonDistPx = Math.sqrt((pos.sunX - pos.moonX) ** 2 + (pos.sunY - pos.moonY) ** 2);

    const sunEarthDistKm = sunEarthDistPx * scaleKmPerPx;
    const earthMoonDistKm = earthMoonDistPx * scaleKmPerPx;
    const sunMoonDistKm = sunMoonDistPx * scaleKmPerPx;

    // --- Compute dynamic velocities ---
    const dtSec = (t - tPrev); // simulation time delta
    // Real time per simulation radian: one full orbit (2*PI) = 365.25 days
    const realSecondsPerRadian = (REAL_DATA.earthOrbitalPeriod * 24 * 3600) / (2 * Math.PI);

    const earthVelPx = Math.sqrt((pos.earthX - posPrev.earthX) ** 2 + (pos.earthY - posPrev.earthY) ** 2);
    const moonVelPx = Math.sqrt((pos.moonX - posPrev.moonX) ** 2 + (pos.moonY - posPrev.moonY) ** 2);
    const sunVelPx = Math.sqrt((pos.sunX - posPrev.sunX) ** 2 + (pos.sunY - posPrev.sunY) ** 2);

    // Convert px/frame to km/h
    const velScale = dtSec > 0 ? (scaleKmPerPx / (dtSec * realSecondsPerRadian)) * 3600 : 0;
    const earthVelKmH = earthVelPx * velScale;
    const moonVelKmH = moonVelPx * velScale;
    const sunVelKmH = sunVelPx * velScale;

    // --- Draw background ---
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, W, H);

    // Draw stars
    const starSeed = 42;
    const pseudoRandom = (i: number) => {
      const x = Math.sin(i * 12.9898 + starSeed * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 300; i++) {
      const sx = pseudoRandom(i) * W;
      const sy = pseudoRandom(i + 1000) * H;
      const sr = pseudoRandom(i + 2000) * 1.5 + 0.3;
      const brightness = pseudoRandom(i + 3000) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(255, 255, 255, ${brightness})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- Draw barycenter marker ---
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '9px monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.textAlign = 'center';
    ctx.fillText('Barycenter', centerX, centerY + 14);

    // --- Draw orbit paths ---
    if (showOrbits) {
      // Sun wobble orbit (small circle around barycenter)
      ctx.strokeStyle = 'rgba(253, 184, 19, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.02) {
        const r = earthOrbitRadius * (1 - earthEcc * earthEcc) / (1 + earthEcc * Math.cos(a));
        const wobR = r * SUN_WOBBLE_FACTOR;
        const px = centerX - wobR * Math.cos(a);
        const py = centerY - wobR * Math.sin(a);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // Earth orbit
      ctx.strokeStyle = 'rgba(77, 166, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.01) {
        const r = earthOrbitRadius * (1 - earthEcc * earthEcc) / (1 + earthEcc * Math.cos(a));
        const px = centerX + r * Math.cos(a);
        const py = centerY + r * Math.sin(a);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // Moon orbit around Earth
      ctx.strokeStyle = 'rgba(200, 200, 200, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.01) {
        const r = moonOrbitRadius * (1 - moonEcc * moonEcc) / (1 + moonEcc * Math.cos(a));
        const px = pos.earthX + r * Math.cos(a);
        const py = pos.earthY + r * Math.sin(a) * Math.cos(moonInclination);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // --- Draw motion trails ---
    if (showTrails) {
      const trailLength = 250;
      const dt = 0.005 * speedRef.current;

      // Sun trail
      ctx.strokeStyle = 'rgba(253, 184, 19, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let i = trailLength; i >= 0; i--) {
        const tt = t - i * dt * 0.5;
        const p = computePositions(tt, centerX, centerY, earthOrbitRadius, moonOrbitRadius);
        if (!started) { ctx.moveTo(p.sunX, p.sunY); started = true; }
        else ctx.lineTo(p.sunX, p.sunY);
      }
      ctx.stroke();

      // Earth trail
      ctx.strokeStyle = 'rgba(77, 166, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      started = false;
      for (let i = trailLength; i >= 0; i--) {
        const tt = t - i * dt * 0.5;
        const p = computePositions(tt, centerX, centerY, earthOrbitRadius, moonOrbitRadius);
        if (!started) { ctx.moveTo(p.earthX, p.earthY); started = true; }
        else ctx.lineTo(p.earthX, p.earthY);
      }
      ctx.stroke();

      // Moon trail
      ctx.strokeStyle = 'rgba(200, 200, 200, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      started = false;
      for (let i = trailLength; i >= 0; i--) {
        const tt = t - i * dt * 0.5;
        const p = computePositions(tt, centerX, centerY, earthOrbitRadius, moonOrbitRadius);
        if (!started) { ctx.moveTo(p.moonX, p.moonY); started = true; }
        else ctx.lineTo(p.moonX, p.moonY);
      }
      ctx.stroke();
    }

    // --- Draw Sun ---
    // Sun glow
    const sunGlow = ctx.createRadialGradient(pos.sunX, pos.sunY, sunSize * 0.5, pos.sunX, pos.sunY, sunSize * 3);
    sunGlow.addColorStop(0, 'rgba(253, 184, 19, 0.4)');
    sunGlow.addColorStop(0.5, 'rgba(253, 140, 0, 0.15)');
    sunGlow.addColorStop(1, 'rgba(253, 100, 0, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(pos.sunX, pos.sunY, sunSize * 3, 0, Math.PI * 2);
    ctx.fill();

    // Sun corona rays
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      const rayAngle = (i / rayCount) * Math.PI * 2 + t * 0.1;
      const rayLen = sunSize * (1.8 + 0.3 * Math.sin(t * 2 + i));
      const grad = ctx.createLinearGradient(
        pos.sunX, pos.sunY,
        pos.sunX + Math.cos(rayAngle) * rayLen,
        pos.sunY + Math.sin(rayAngle) * rayLen
      );
      grad.addColorStop(0, 'rgba(253, 184, 19, 0.3)');
      grad.addColorStop(1, 'rgba(253, 184, 19, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pos.sunX + Math.cos(rayAngle) * sunSize, pos.sunY + Math.sin(rayAngle) * sunSize);
      ctx.lineTo(pos.sunX + Math.cos(rayAngle) * rayLen, pos.sunY + Math.sin(rayAngle) * rayLen);
      ctx.stroke();
    }

    // Sun body
    const sunBodyGrad = ctx.createRadialGradient(
      pos.sunX - sunSize * 0.3, pos.sunY - sunSize * 0.3, sunSize * 0.1,
      pos.sunX, pos.sunY, sunSize
    );
    sunBodyGrad.addColorStop(0, '#FFF5CC');
    sunBodyGrad.addColorStop(0.3, '#FDB813');
    sunBodyGrad.addColorStop(0.7, '#F5A623');
    sunBodyGrad.addColorStop(1, '#E8780A');
    ctx.fillStyle = sunBodyGrad;
    ctx.beginPath();
    ctx.arc(pos.sunX, pos.sunY, sunSize, 0, Math.PI * 2);
    ctx.fill();

    // --- Draw Earth ---
    const earthGlow = ctx.createRadialGradient(pos.earthX, pos.earthY, earthSize * 0.5, pos.earthX, pos.earthY, earthSize * 2.5);
    earthGlow.addColorStop(0, 'rgba(77, 166, 255, 0.3)');
    earthGlow.addColorStop(1, 'rgba(77, 166, 255, 0)');
    ctx.fillStyle = earthGlow;
    ctx.beginPath();
    ctx.arc(pos.earthX, pos.earthY, earthSize * 2.5, 0, Math.PI * 2);
    ctx.fill();

    const earthBodyGrad = ctx.createRadialGradient(
      pos.earthX - earthSize * 0.3, pos.earthY - earthSize * 0.3, earthSize * 0.1,
      pos.earthX, pos.earthY, earthSize
    );
    earthBodyGrad.addColorStop(0, '#7EC8E3');
    earthBodyGrad.addColorStop(0.4, '#4DA6FF');
    earthBodyGrad.addColorStop(0.7, '#2E7D32');
    earthBodyGrad.addColorStop(1, '#1565C0');
    ctx.fillStyle = earthBodyGrad;
    ctx.beginPath();
    ctx.arc(pos.earthX, pos.earthY, earthSize, 0, Math.PI * 2);
    ctx.fill();

    // --- Draw Moon ---
    const moonGlowGrad = ctx.createRadialGradient(pos.moonX, pos.moonY, moonSize * 0.5, pos.moonX, pos.moonY, moonSize * 2);
    moonGlowGrad.addColorStop(0, 'rgba(200, 200, 200, 0.2)');
    moonGlowGrad.addColorStop(1, 'rgba(200, 200, 200, 0)');
    ctx.fillStyle = moonGlowGrad;
    ctx.beginPath();
    ctx.arc(pos.moonX, pos.moonY, moonSize * 2, 0, Math.PI * 2);
    ctx.fill();

    const moonBodyGrad = ctx.createRadialGradient(
      pos.moonX - moonSize * 0.2, pos.moonY - moonSize * 0.2, moonSize * 0.1,
      pos.moonX, pos.moonY, moonSize
    );
    moonBodyGrad.addColorStop(0, '#E8E8E8');
    moonBodyGrad.addColorStop(0.5, '#C8C8C8');
    moonBodyGrad.addColorStop(1, '#999999');
    ctx.fillStyle = moonBodyGrad;
    ctx.beginPath();
    ctx.arc(pos.moonX, pos.moonY, moonSize, 0, Math.PI * 2);
    ctx.fill();

    // --- Draw distance lines with DYNAMIC values ---
    if (showDistances) {
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);

      // Sun-Earth
      ctx.strokeStyle = 'rgba(255, 200, 50, 0.3)';
      ctx.beginPath();
      ctx.moveTo(pos.sunX, pos.sunY);
      ctx.lineTo(pos.earthX, pos.earthY);
      ctx.stroke();

      // Earth-Moon
      ctx.strokeStyle = 'rgba(150, 200, 255, 0.4)';
      ctx.beginPath();
      ctx.moveTo(pos.earthX, pos.earthY);
      ctx.lineTo(pos.moonX, pos.moonY);
      ctx.stroke();

      // Sun-Moon
      ctx.strokeStyle = 'rgba(255, 180, 100, 0.2)';
      ctx.beginPath();
      ctx.moveTo(pos.sunX, pos.sunY);
      ctx.lineTo(pos.moonX, pos.moonY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '11px monospace';
      ctx.textAlign = 'left';

      // Sun-Earth dynamic distance
      const seMidX = (pos.sunX + pos.earthX) / 2;
      const seMidY = (pos.sunY + pos.earthY) / 2;
      ctx.fillStyle = 'rgba(255, 220, 100, 0.9)';
      ctx.fillText(`${Math.round(sunEarthDistKm).toLocaleString()} km`, seMidX + 5, seMidY - 5);

      // Earth-Moon dynamic distance
      const emMidX = (pos.earthX + pos.moonX) / 2;
      const emMidY = (pos.earthY + pos.moonY) / 2;
      ctx.fillStyle = 'rgba(180, 210, 255, 0.9)';
      ctx.fillText(`${Math.round(earthMoonDistKm).toLocaleString()} km`, emMidX + 5, emMidY - 5);
    }

    // --- Draw labels with dynamic velocity ---
    if (showLabels) {
      ctx.textAlign = 'center';

      // Sun label
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = '#FDB813';
      ctx.fillText('Sun', pos.sunX, pos.sunY + sunSize + 20);
      ctx.font = '10px monospace';
      ctx.fillStyle = 'rgba(253, 184, 19, 0.7)';
      ctx.fillText(`v: ${Math.round(sunVelKmH).toLocaleString()} km/h`, pos.sunX, pos.sunY + sunSize + 34);

      // Earth label
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#4DA6FF';
      ctx.fillText('Earth', pos.earthX, pos.earthY + earthSize + 18);
      ctx.font = '10px monospace';
      ctx.fillStyle = 'rgba(77, 166, 255, 0.7)';
      ctx.fillText(`v: ${Math.round(earthVelKmH).toLocaleString()} km/h`, pos.earthX, pos.earthY + earthSize + 30);

      // Moon label
      ctx.font = 'bold 12px sans-serif';
      ctx.fillStyle = '#C8C8C8';
      ctx.fillText('Moon', pos.moonX, pos.moonY + moonSize + 16);
      ctx.font = '10px monospace';
      ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
      ctx.fillText(`v: ${Math.round(moonVelKmH).toLocaleString()} km/h`, pos.moonX, pos.moonY + moonSize + 28);
    }

    // --- Draw info panel ---
    const panelX = 16;
    const panelY = 16;
    const panelW = 340;
    const panelH = 310;
    ctx.fillStyle = 'rgba(0, 0, 30, 0.85)';
    ctx.strokeStyle = 'rgba(100, 150, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Sun - Earth - Moon System', panelX + 12, panelY + 28);

    ctx.font = '12px monospace';
    const lineHeight = 18;
    let ly = panelY + 52;

    // Section: Live Data
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#66AAFF';
    ctx.fillText('LIVE TELEMETRY', panelX + 12, ly);
    ly += lineHeight + 2;

    const liveLines = [
      { label: 'Sun-Earth Dist:', value: `${Math.round(sunEarthDistKm).toLocaleString()} km`, color: '#FFD700' },
      { label: 'Earth-Moon Dist:', value: `${Math.round(earthMoonDistKm).toLocaleString()} km`, color: '#87CEEB' },
      { label: 'Sun-Moon Dist:', value: `${Math.round(sunMoonDistKm).toLocaleString()} km`, color: '#FFA07A' },
      { label: 'Sun Velocity:', value: `${Math.round(sunVelKmH).toLocaleString()} km/h`, color: '#FDB813' },
      { label: 'Earth Velocity:', value: `${Math.round(earthVelKmH).toLocaleString()} km/h`, color: '#4DA6FF' },
      { label: 'Moon Velocity:', value: `${Math.round(moonVelKmH).toLocaleString()} km/h`, color: '#C8C8C8' },
    ];

    ctx.font = '12px monospace';
    for (const line of liveLines) {
      ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
      ctx.fillText(line.label, panelX + 12, ly);
      ctx.fillStyle = line.color;
      ctx.fillText(line.value, panelX + 170, ly);
      ly += lineHeight;
    }

    ly += 4;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#888';
    ctx.fillText('ORBITAL PARAMETERS', panelX + 12, ly);
    ly += lineHeight + 2;

    const infoLines = [
      { label: 'Earth Orbital Period:', value: `${REAL_DATA.earthOrbitalPeriod} days`, color: '#4DA6FF' },
      { label: 'Moon Orbital Period:', value: `${REAL_DATA.moonOrbitalPeriod} days`, color: '#C8C8C8' },
      { label: 'Earth Orbit Ecc:', value: `${REAL_DATA.earthOrbitEccentricity}`, color: '#4DA6FF' },
      { label: 'Moon Orbit Ecc:', value: `${REAL_DATA.moonOrbitEccentricity}`, color: '#C8C8C8' },
      { label: 'Moon Inclination:', value: `${REAL_DATA.moonOrbitInclination}deg`, color: '#C8C8C8' },
    ];

    for (const line of infoLines) {
      ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
      ctx.fillText(line.label, panelX + 12, ly);
      ctx.fillStyle = line.color;
      ctx.fillText(line.value, panelX + 170, ly);
      ly += lineHeight;
    }

    // --- Draw elapsed time ---
    const earthYears = (t / (Math.PI * 2)).toFixed(2);
    const moonOrbits = ((t * moonSpeedRatio) / (Math.PI * 2)).toFixed(1);
    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(`Earth Years: ${earthYears}  |  Moon Orbits: ${moonOrbits}`, W - 16, H - 16);

    // Continue animation
    animationRef.current = requestAnimationFrame(draw);
  }, [showOrbits, showLabels, showDistances, showTrails]);

  useEffect(() => {
    animationRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animationRef.current);
  }, [draw]);

  // Resize handler
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
      />

      {/* Controls */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-2 z-10">
        <div className="bg-black/80 border border-blue-900/40 rounded-lg p-4 backdrop-blur-sm">
          <div className="text-white text-sm font-semibold mb-3">Controls</div>

          <div className="flex items-center gap-3 mb-3">
            <span className="text-gray-400 text-xs w-16">Speed:</span>
            <input
              type="range"
              min="0.1"
              max="10"
              step="0.1"
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              className="w-32 accent-blue-500"
            />
            <span className="text-blue-400 text-xs font-mono w-12">{speed.toFixed(1)}x</span>
          </div>

          <button
            onClick={() => setIsPaused(!isPaused)}
            className="w-full mb-2 px-3 py-1.5 rounded text-xs font-medium transition-colors bg-blue-900/50 hover:bg-blue-800/60 text-blue-300 border border-blue-800/40"
          >
            {isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>

          <div className="flex flex-col gap-1.5">
            {[
              { label: 'Orbit Paths', state: showOrbits, setter: setShowOrbits },
              { label: 'Labels', state: showLabels, setter: setShowLabels },
              { label: 'Distances', state: showDistances, setter: setShowDistances },
              { label: 'Trails', state: showTrails, setter: setShowTrails },
            ].map((ctrl) => (
              <label key={ctrl.label} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ctrl.state}
                  onChange={() => ctrl.setter(!ctrl.state)}
                  className="accent-blue-500 w-3.5 h-3.5"
                />
                <span className="text-gray-300 text-xs">{ctrl.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="bg-black/80 border border-blue-900/40 rounded-lg p-3 backdrop-blur-sm">
          <div className="text-white text-xs font-semibold mb-2">Legend</div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-400" />
              <span className="text-gray-300 text-xs">Sun (wobbles around barycenter)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-400" />
              <span className="text-gray-300 text-xs">Earth (orbits Sun)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-gray-400" />
              <span className="text-gray-300 text-xs">Moon (orbits Earth)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Title */}
      <div className="absolute top-4 right-4 z-10">
        <div className="bg-black/70 border border-blue-900/30 rounded-lg px-4 py-2 backdrop-blur-sm">
          <div className="text-blue-400 text-xs font-mono">Data Source: NASA / JPL</div>
          <div className="text-gray-500 text-xs mt-1">Sizes & distances not to scale</div>
        </div>
      </div>
    </div>
  );
}

export default App;
