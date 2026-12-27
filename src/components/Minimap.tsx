/**
 * Ant Colony - StarCraft II Arcade Sim
 * Tactical Real-Time Minimap Component
 * Displays entire colony layout, Queen positions, active buildings,
 * and enemy threats in real-time with interactive click & drag navigation.
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Crown,
  Swords,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Radar,
  Crosshair,
  Shield,
} from 'lucide-react';
import { AntColonyEngine, TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT } from '../game/engine';
import { GameMode } from '../game/types';

interface MinimapProps {
  engine: AntColonyEngine | null;
  queenHp: number;
  maxQueenHp: number;
  gameMode?: GameMode;
  playerTeam?: 'red' | 'blue' | 'green' | 'purple';
  pvpQueens?: Array<{ id?: string; team: string; name: string; hp: number; maxHp: number; isAlive: boolean; isPlayer: boolean }>;
  className?: string;
  isFloatingMobile?: boolean;
}

export const Minimap: React.FC<MinimapProps> = ({
  engine,
  queenHp,
  maxQueenHp,
  gameMode = 'waves',
  playerTeam = 'red',
  pvpQueens = [],
  className = '',
  isFloatingMobile = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const miniFogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [enemyThreatCount, setEnemyThreatCount] = useState<number>(0);
  const [buildingsUnderAttackCount, setBuildingsUnderAttackCount] = useState<number>(0);
  const lastThreatCountRef = useRef<number>(0);
  const lastAttackedCountRef = useRef<number>(0);
  const orderPingRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const [isShortViewport, setIsShortViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerHeight <= 540
  );

  useEffect(() => {
    const onResize = () => setIsShortViewport(window.innerHeight <= 540);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Minimap pixel dimensions (strictly 1:1 square to match the square map layout)
  const mapSize = isExpanded
    ? isFloatingMobile
      ? isShortViewport
        ? 172
        : 216
      : 232
    : isFloatingMobile
      ? isShortViewport
        ? 124
        : 156
      : 158;
  const isCompactFloating = isFloatingMobile && !isExpanded;

  const clientToWorldPos = useCallback(
    (clientX: number, clientY: number) => {
      if (!engine || !canvasRef.current) return null;
      const rect = canvasRef.current.getBoundingClientRect();
      const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const clickY = Math.max(0, Math.min(rect.height, clientY - rect.top));

      const worldW = engine.worldWidth || WORLD_WIDTH;
      const worldH = engine.worldHeight || WORLD_HEIGHT;

      return {
        x: (clickX / rect.width) * worldW,
        y: (clickY / rect.height) * worldH,
      };
    },
    [engine]
  );

  // Jump or pan camera based on pointer position on canvas
  const panToScreenPos = useCallback(
    (clientX: number, clientY: number) => {
      if (!engine) return;
      const pos = clientToWorldPos(clientX, clientY);
      if (pos) {
        engine.centerOn(pos.x, pos.y);
      }
    },
    [engine, clientToWorldPos]
  );

  // Mouse handlers: Left-click pan/drag, Right-click tactical move/attack order!
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (e.button === 2) {
      const pos = clientToWorldPos(e.clientX, e.clientY);
      if (pos && engine) {
        engine.issueOrderAtWorld(pos.x, pos.y, e.shiftKey);
        orderPingRef.current = { x: pos.x, y: pos.y, time: Date.now() };
      }
      return;
    }
    if (e.button === 0) {
      setIsDragging(true);
      panToScreenPos(e.clientX, e.clientY);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      e.preventDefault();
      panToScreenPos(e.clientX, e.clientY);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch handlers for mobile click & drag (stop propagation so game canvas never receives stray taps)
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (e.touches.length > 0) {
      setIsDragging(true);
      panToScreenPos(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (isDragging && e.touches.length > 0) {
      panToScreenPos(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    setIsDragging(false);
  };

  // Global mouse up safety listener when dragging outside canvas
  useEffect(() => {
    const handleGlobalUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleGlobalUp);
    window.addEventListener('touchend', handleGlobalUp);
    return () => {
      window.removeEventListener('mouseup', handleGlobalUp);
      window.removeEventListener('touchend', handleGlobalUp);
    };
  }, []);

  // Real-time animation loop for tactical rendering (throttled to ~15 FPS for zero main-thread stutter)
  useEffect(() => {
    if (!engine) return;
    let animId: number;
    let lastDrawTime = 0;

    const render = () => {
      const now = Date.now();
      if (now - lastDrawTime < 66) {
        animId = requestAnimationFrame(render);
        return;
      }
      lastDrawTime = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        animId = requestAnimationFrame(render);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animId = requestAnimationFrame(render);
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      const worldW = engine.worldWidth || WORLD_WIDTH;
      const worldH = engine.worldHeight || WORLD_HEIGHT;
      const scaleX = width / worldW;
      const scaleY = height / worldH;
      const pulse = (Math.sin(now / 200) + 1) / 2; // 0..1 smooth wave
      const slowPulse = (Math.sin(now / 500) + 1) / 2;

      // Track active threat counters (only trigger React state when integer actually changes!)
      const revealedEnemies = engine.isFogOfWarEnabled
        ? engine.enemies.filter((e) => engine.isPositionRevealedToPlayer(e.x, e.y))
        : engine.enemies;
      if (revealedEnemies.length !== lastThreatCountRef.current) {
        lastThreatCountRef.current = revealedEnemies.length;
        setEnemyThreatCount(revealedEnemies.length);
      }
      const underAttack = engine.buildings.filter(
        (b) => b.hp < b.maxHp || engine.enemies.some((e) => e.targetBuildingId === b.id)
      ).length;
      if (underAttack !== lastAttackedCountRef.current) {
        lastAttackedCountRef.current = underAttack;
        setBuildingsUnderAttackCount(underAttack);
      }

      // 1. CLEAR & BEDROCK GROUND
      ctx.fillStyle = '#0f0a06';
      ctx.fillRect(0, 0, width, height);

      // 2. TERRAIN TILES
      for (let i = 0; i < engine.mapTiles.length; i++) {
        const tile = engine.mapTiles[i];
        const tx = tile.x * scaleX;
        const ty = tile.y * scaleY;
        const tw = TILE_SIZE * scaleX + 0.6;
        const th = TILE_SIZE * scaleY + 0.6;

        if (tile.blocked) {
          // Cavern rock wall
          ctx.fillStyle = tile.type === 'wall_rock' ? '#27201a' : '#221912';
          ctx.fillRect(tx, ty, tw, th);
        } else {
          // Walkable ground: Mucus vs Non-Mucus (Central clearing)
          if (tile.hasMucus) {
            ctx.fillStyle = '#4c1d95'; // Royal bio-mucus purple
          } else {
            ctx.fillStyle = '#1c1510'; // Non-mucus cavern floor
          }
          ctx.fillRect(tx, ty, tw, th);
        }
      }

      // 3. CENTRAL NON-MUCUS CLEARING HIGHLIGHT
      const centerMinCol = engine.centerMinCol ?? Math.floor(engine.mapCols / 2) - 4;
      const centerMaxCol = engine.centerMaxCol ?? Math.floor(engine.mapCols / 2) + 4;
      const centerMinRow = engine.centerMinRow ?? Math.floor(engine.mapRows / 2) - 4;
      const centerMaxRow = engine.centerMaxRow ?? Math.floor(engine.mapRows / 2) + 4;
      const cLeft = centerMinCol * TILE_SIZE * scaleX;
      const cTop = centerMinRow * TILE_SIZE * scaleY;
      const cW = (centerMaxCol - centerMinCol + 1) * TILE_SIZE * scaleX;
      const cH = (centerMaxRow - centerMinRow + 1) * TILE_SIZE * scaleY;

      // Soft ambient golden boundary for central arena
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.strokeRect(cLeft, cTop, cW, cH);
      ctx.setLineDash([]);

      // 4. FOOD / NECTAR RESOURCES (Glowing cyan gems)
      for (let i = 0; i < engine.resources.length; i++) {
        const res = engine.resources[i];
        if (res.amount > 0) {
          const rx = res.x * scaleX;
          const ry = res.y * scaleY;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(rx, ry, Math.min(3, Math.max(1.8, (res.amount / 100) * 2.5)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. CTF SACRED FLAG / RELIC (Golden star beacon)
      if (engine.ctfState && engine.ctfState.flagPos) {
        const fx = engine.ctfState.flagPos.x * scaleX;
        const fy = engine.ctfState.flagPos.y * scaleY;

        // Radiating pulse beacon
        ctx.strokeStyle = `rgba(234, 179, 8, ${0.4 + pulse * 0.5})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(fx, fy, 4 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(fx, fy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. ACTIVE BUILDINGS (Real-Time color-coded markers with under-attack warnings)
      for (let i = 0; i < engine.buildings.length; i++) {
        const b = engine.buildings[i];
        const bx = b.worldX * scaleX;
        const by = b.worldY * scaleY;
        const isAttacked = b.hp < b.maxHp || engine.enemies.some((e) => e.targetBuildingId === b.id);

        // Building color by type
        let bColor = '#f97316';
        let bSize = 6;
        if (b.type === 'harvester') {
          bColor = b.specialization === 'stealth_worker' ? '#06b6d4' : b.specialization === 'passive_siphon' ? '#a855f7' : '#10b981';
          bSize = 5;
        } else if (b.type === 'defense_nest') {
          bColor = '#c084fc';
          bSize = 5;
        } else if (b.type === 'soldier_chamber') {
          bColor = '#f43f5e';
          bSize = 6;
        } else if (b.type === 'spitter_den') {
          bColor = '#84cc16';
          bSize = 6;
        } else if (b.type === 'titan_chamber') {
          bColor = '#6366f1';
          bSize = 8;
        } else if (b.type === 'turret') {
          bColor = '#38bdf8';
          bSize = 5;
        } else if (b.type === 'mucus_spreader') {
          bColor = '#d946ef';
          bSize = 6;
        } else if (b.type === 'storage_depot') {
          bColor = '#f59e0b';
          bSize = 6;
        } else if (b.type === 'support_bastion') {
          bColor = '#22d3ee';
          bSize = 6;
        }

        // Under-attack flashing warning aura
        if (isAttacked) {
          ctx.strokeStyle = `rgba(239, 68, 68, ${0.7 + pulse * 0.3})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(bx, by, bSize + 3 + pulse * 3, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw Building Body
        ctx.fillStyle = bColor;
        ctx.fillRect(bx - bSize / 2, by - bSize / 2, bSize, bSize);

        // Building outline
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(bx - bSize / 2, by - bSize / 2, bSize, bSize);
      }

      // 7. FRIENDLY ANTS & TROOPS
      for (let i = 0; i < engine.ants.length; i++) {
        const ant = engine.ants[i];
        if (ant.caste === 'queen') continue; // Queen is rendered specially below

        const ax = ant.x * scaleX;
        const ay = ant.y * scaleY;

        let antColor = '#34d399'; // Worker default
        let antRadius = 1.5;
        if (ant.caste === 'soldier') {
          antColor = '#fb7185';
          antRadius = 2;
        } else if (ant.caste === 'spitter') {
          antColor = '#a3e635';
          antRadius = 2;
        } else if (ant.caste === 'titan') {
          antColor = '#818cf8';
          antRadius = 3.5;
        } else if (ant.caste === 'temp_guard') {
          antColor = '#c084fc';
          antRadius = 1.8;
        }

        ctx.fillStyle = antColor;
        ctx.beginPath();
        ctx.arc(ax, ay, antRadius, 0, Math.PI * 2);
        ctx.fill();

        // Selected ant golden glow
        if (ant.selected) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(ax, ay, antRadius + 1.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 8. ENEMY THREATS (Real-Time positions, bosses, vision/attack lines)
      for (let i = 0; i < engine.enemies.length; i++) {
        const enemy = engine.enemies[i];
        if (engine.isFogOfWarEnabled && !engine.isPositionRevealedToPlayer(enemy.x, enemy.y)) {
          continue; // Shrouded in Fog of War
        }
        const ex = enemy.x * scaleX;
        const ey = enemy.y * scaleY;
        const isBoss = enemy.type === 'mantis_boss' || enemy.type === 'beetle_boss';

        // Attack / Target line toward targeted building or ant
        if (enemy.targetBuildingId) {
          const targetB = engine.buildings.find((b) => b.id === enemy.targetBuildingId);
          if (targetB) {
            ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.4})`;
            ctx.lineWidth = 0.8;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.lineTo(targetB.worldX * scaleX, targetB.worldY * scaleY);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        if (isBoss) {
          // Boss: Crimson warning beacon with pulsating shockwave
          ctx.strokeStyle = `rgba(220, 38, 38, ${0.5 + pulse * 0.5})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(ex, ey, 5 + pulse * 5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(ex, ey, 4, 0, Math.PI * 2);
          ctx.fill();

          // Skull core indicator
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ex - 1, ey - 1, 2, 2);
        } else {
          // Standard enemy threat blip
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 9. THE POSITIONS OF THE QUEEN(S) IN REAL-TIME
      // Player Queen
      const playerQueen = engine.ants.find((a) => a.caste === 'queen' && a.team === playerTeam);
      if (playerQueen) {
        const qx = playerQueen.x * scaleX;
        const qy = playerQueen.y * scaleY;

        // Radiating golden beacon waves
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.5 + pulse * 0.5})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(qx, qy, 6 + pulse * 6, 0, Math.PI * 2);
        ctx.stroke();

        // Queen health halo
        const hpRatio = Math.max(0, Math.min(1, playerQueen.hp / playerQueen.maxHp));
        ctx.strokeStyle = hpRatio > 0.5 ? '#10b981' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(qx, qy, 5, 0, Math.PI * 2 * hpRatio);
        ctx.stroke();

        // Golden Queen Core
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(qx, qy, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Crown symbol atop Queen marker
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('👑', qx, qy - 4);
      }

      // Rival Queens (in PvP or CTF)
      if (gameMode === 'pvp' || gameMode === 'ctf') {
        const rivalQueens = engine.ants.filter((a) => a.caste === 'queen' && a.team !== playerTeam);
        for (const rq of rivalQueens) {
          if (engine.isFogOfWarEnabled && !engine.isPositionRevealedToPlayer(rq.x, rq.y)) {
            continue; // Hidden in Fog of War
          }
          const rqx = rq.x * scaleX;
          const rqy = rq.y * scaleY;
          const teamColor = rq.team === 'blue' ? '#38bdf8' : rq.team === 'green' ? '#34d399' : '#c084fc';

          ctx.fillStyle = teamColor;
          ctx.beginPath();
          ctx.arc(rqx, rqy, 3.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // 9.5 CLASSIC RTS 3-STATE FOG OF WAR ON MINIMAP (Terra Incognita + Shadow Veil + Active Vision)
      if (engine.isFogOfWarEnabled && engine.fogManager) {
        engine.fogManager.renderMinimapFog(
          ctx,
          width,
          height,
          scaleX,
          scaleY,
          (ox, oy, r, rays) => engine.getVisionPolygon(ox, oy, r, rays)
        );
      }

      // 10. CAMERA VIEWPORT FRUSTUM BOX (Gold rectangular frame)
      const camX = engine.cameraX * scaleX;
      const camY = engine.cameraY * scaleY;
      const camW = (engine.viewWidth / engine.cameraZoom) * scaleX;
      const camH = (engine.viewHeight / engine.cameraZoom) * scaleY;

      // Semi-transparent view fill
      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.fillRect(camX, camY, camW, camH);

      // Gold viewport frame
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(camX, camY, camW, camH);

      // 11. SUBTLE TACTICAL GRID OVERLAY (A-D, 1-4 quadrant lines)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      // Right-click order ping feedback ripple
      if (orderPingRef.current) {
        const elapsed = now - orderPingRef.current.time;
        if (elapsed < 650) {
          const t = elapsed / 650;
          const px = orderPingRef.current.x * scaleX;
          const py = orderPingRef.current.y * scaleY;
          ctx.strokeStyle = `rgba(52, 211, 153, ${1 - t})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, 3 + t * 14, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          orderPingRef.current = null;
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [engine, playerTeam, gameMode]);

  return (
    <div
      ref={containerRef}
      className={`pointer-events-auto df-hud-panel p-1.5 flex flex-col font-mono select-none transition-[width] duration-200 overflow-hidden ${className}`}
      style={{ width: mapSize + 14 }}
    >
      {/* Top Header: Tactical Title, Threat Status & Size Toggle */}
      <div className="df-hud-header -mx-1.5 -mt-1.5 px-2 py-1 mb-1.5 flex items-center justify-between gap-1 text-[10px]">
        <div className="flex items-center gap-1 min-w-0">
          <Radar className="w-3 h-3 text-amber-400 shrink-0" />
          <span
            className={`font-display font-bold text-amber-200 uppercase truncate ${
              isCompactFloating ? 'text-[9px] tracking-[0.1em]' : 'tracking-[0.16em]'
            }`}
          >
            Tactique
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {enemyThreatCount > 0 ? (
            <span
              className="text-[10px] font-bold text-rose-400 flex items-center gap-0.5 tabular-nums"
              title={`${enemyThreatCount} menace(s) détectée(s)`}
            >
              <AlertTriangle className="w-3 h-3 text-rose-500" />
              <span>{enemyThreatCount}</span>
            </span>
          ) : (
            !isCompactFloating && (
              <span className="text-[9px] text-emerald-400/90 font-semibold tracking-wider uppercase" title="Secteur dégagé">
                Calme
              </span>
            )
          )}

          <button
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setIsExpanded(!isExpanded);
            }}
            className="df-hud-btn p-1 text-amber-300/90 cursor-pointer shrink-0"
            title={isExpanded ? 'Réduire la minicarte' : 'Agrandir la minicarte'}
            aria-label="Agrandir ou réduire la minicarte"
          >
            {isExpanded ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
          </button>
        </div>
      </div>

      {/* Top Quick Action Navigation Bar (Reine & Armée above radar) */}
      <div className={`flex items-center mb-1.5 ${isCompactFloating ? 'gap-1 text-[9px]' : 'gap-1.5 text-[10px]'}`}>
        <button
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            engine?.selectQueen(true);
          }}
          className={`df-hud-btn df-hud-btn-gold flex-1 min-w-0 py-1 font-display font-bold uppercase flex items-center justify-center cursor-pointer ${
            isCompactFloating ? 'px-1 gap-0.5 tracking-normal' : 'px-1.5 gap-1 tracking-wider'
          }`}
          title="Sélectionner et centrer sur la Reine [Espace / ² / F1]"
        >
          <Crown className={`${isCompactFloating ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-amber-200 shrink-0`} />
          <span className="truncate">Reine</span>
        </button>

        <button
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            engine?.selectAllArmy(true);
          }}
          className={`df-hud-btn df-hud-btn-crimson flex-1 min-w-0 py-1 font-display font-bold uppercase flex items-center justify-center cursor-pointer ${
            isCompactFloating ? 'px-1 gap-0.5 tracking-normal' : 'px-1.5 gap-1 tracking-wider'
          }`}
          title="Sélectionner et centrer sur l’armée (Soldats, Cracheurs, Titans) [F]"
        >
          <Swords className={`${isCompactFloating ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-rose-200 shrink-0`} />
          <span className="truncate">Armée</span>
        </button>
      </div>

      {/* Interactive Minimap Canvas */}
      <div className="relative rounded overflow-hidden border border-amber-800/55 bg-[#090605] shadow-[inset_0_0_12px_rgba(0,0,0,0.85)]">
        <canvas
          ref={canvasRef}
          width={mapSize}
          height={mapSize}
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`block touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-crosshair'}`}
          title="Clic Gauche : caméra · Clic Droit : ordre tactique"
        />

        {buildingsUnderAttackCount > 0 && (
          <div className="absolute top-1 left-1 right-1 bg-rose-950/92 border border-rose-500/80 text-rose-200 text-[9px] px-1.5 py-0.5 rounded flex items-center gap-1 font-bold shadow">
            <Shield className="w-2.5 h-2.5 text-rose-400 shrink-0" />
            <span className="truncate">Bâtiment attaqué</span>
          </div>
        )}
      </div>
    </div>
  );
};
