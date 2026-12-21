import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox } from '@react-three/drei';
import type { DiceMode } from '../types';
import { DICE_MODES } from '../data/presets';

interface AmberDice3DOverlayProps {
  mode: DiceMode;
  value: number; // 1..6
  label: string;
  rollCount: number;
}

const TARGET_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],                   // +Y face up (1)
  2: [Math.PI / 2, 0, 0],         // -Z face up (2)
  3: [0, 0, Math.PI / 2],         // +X face up (3)
  4: [0, 0, -Math.PI / 2],        // -X face up (4)
  5: [-Math.PI / 2, 0, 0],        // +Z face up (5)
  6: [Math.PI, 0, 0],             // -Y face up (6)
};

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [
    [0.28, 0.25], [0.72, 0.25],
    [0.28, 0.5],  [0.72, 0.5],
    [0.28, 0.75], [0.72, 0.75],
  ],
};

function createAmberFaceTexture(
  mode: DiceMode,
  faceValue: number,
  anisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const modeDef = DICE_MODES.find((m) => m.id === mode) || DICE_MODES[0];
  const faceInfo = modeDef.faces.find((f) => f.value === faceValue) || modeDef.faces[0];

  // Translucent Honey-Amber Jewel Gradient
  const grad = ctx.createRadialGradient(
    size * 0.36,
    size * 0.3,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72
  );
  if (mode === 'numbers') {
    grad.addColorStop(0, '#FDBA38');
    grad.addColorStop(0.52, '#E07A0A');
    grad.addColorStop(1, '#9A3F06');
  } else {
    grad.addColorStop(0, '#FFE4A3');
    grad.addColorStop(0.35, faceInfo.color);
    grad.addColorStop(1, '#451A03');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle crystalline specular bevel edge
  ctx.strokeStyle = 'rgba(255, 245, 214, 0.6)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  const sparkle = ctx.createRadialGradient(size * 0.26, size * 0.24, 4, size * 0.26, size * 0.24, 62);
  sparkle.addColorStop(0, 'rgba(255, 251, 235, 0.44)');
  sparkle.addColorStop(1, 'rgba(255, 251, 235, 0)');
  ctx.fillStyle = sparkle;
  ctx.fillRect(0, 0, size, size);

  if (mode === 'numbers') {
    const pips = PIP_LAYOUTS[faceValue] || PIP_LAYOUTS[1];
    const r = faceValue === 1 ? 26 : 19;
    for (const [px, py] of pips) {
      const cx = px * size;
      const cy = py * size;

      ctx.beginPath();
      ctx.arc(cx, cy + 3, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(92, 34, 4, 0.48)';
      ctx.fill();

      const pipGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r);
      pipGrad.addColorStop(0, '#FFFDF7');
      pipGrad.addColorStop(0.7, '#FDE68A');
      pipGrad.addColorStop(1, '#F59E0B');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = pipGrad;
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '800 34px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = faceInfo.label.split(' ');
    if (words.length > 1) {
      ctx.fillText(words[0], size / 2, size / 2 - 20);
      ctx.fillText(words.slice(1).join(' '), size / 2, size / 2 + 22);
    } else {
      ctx.fillText(faceInfo.label, size / 2, size / 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

const CompactAmberDieScene: React.FC<{
  mode: DiceMode;
  value: number;
  rollCount: number;
  onFinished: () => void;
}> = ({ mode, value, rollCount, onFinished }) => {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const elapsedRef = useRef(0);
  const doneSentRef = useRef(false);

  const textures = useMemo(() => {
    const aniso = gl.capabilities.getMaxAnisotropy();
    return {
      1: createAmberFaceTexture(mode, 1, aniso),
      2: createAmberFaceTexture(mode, 2, aniso),
      3: createAmberFaceTexture(mode, 3, aniso),
      4: createAmberFaceTexture(mode, 4, aniso),
      5: createAmberFaceTexture(mode, 5, aniso),
      6: createAmberFaceTexture(mode, 6, aniso),
    };
  }, [mode, gl]);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [textures]);

  useEffect(() => {
    elapsedRef.current = 0;
    doneSentRef.current = false;
  }, [rollCount]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const g = groupRef.current;
    if (!g) return;

    const rollDuration = 0.85;
    const holdDuration = 1.08;
    const exitDuration = 0.25;
    const totalDuration = rollDuration + holdDuration + exitDuration;

    const safeVal = Math.max(1, Math.min(6, value));
    const [tx, ty, tz] = TARGET_ROTATIONS[safeVal] || [0, 0, 0];

    if (t < rollDuration) {
      const p = t / rollDuration;
      const easeOut = 1 - Math.pow(1 - p, 3);

      // Compact lively tabletop bounces inside the dock stage
      let bounceH = 0;
      if (p < 0.45) {
        const bp = p / 0.45;
        bounceH = Math.sin(bp * Math.PI) * 1.45 + (1 - bp) * 0.45;
      } else if (p < 0.78) {
        const bp = (p - 0.45) / 0.33;
        bounceH = Math.sin(bp * Math.PI) * 0.58;
      } else {
        const bp = (p - 0.78) / 0.22;
        bounceH = Math.sin(bp * Math.PI) * 0.2;
      }

      const startX = -1.25;
      const startZ = 0.85;
      g.position.set(
        THREE.MathUtils.lerp(startX, 0, easeOut),
        bounceH - 0.15,
        THREE.MathUtils.lerp(startZ, 0, easeOut)
      );

      const spinLeft = 1 - easeOut;
      g.rotation.set(
        tx + spinLeft * Math.PI * 5.2,
        ty + spinLeft * Math.PI * 4.2 + 0.38,
        tz + spinLeft * Math.PI * 3.4
      );

      const s = THREE.MathUtils.lerp(0.65, 1.0, Math.min(1, p * 2.4));
      g.scale.setScalar(s);

      if (shadowRef.current) {
        const sh = Math.max(0.5, 1.1 - bounceH * 0.28);
        shadowRef.current.position.set(g.position.x, -0.82, g.position.z);
        shadowRef.current.scale.set(sh, sh, 1);
      }
      if (glowRef.current) {
        glowRef.current.visible = false;
      }
    } else if (t < rollDuration + holdDuration) {
      const hp = (t - rollDuration) / holdDuration;
      const floatY = Math.sin(hp * Math.PI * 2) * 0.06 - 0.12;
      g.position.set(0, floatY, 0);
      g.rotation.set(tx + 0.26, ty + 0.38 + Math.sin(hp * Math.PI) * 0.14, tz - 0.08);
      const pop = 1.0 + Math.sin(Math.min(1, hp * 4) * Math.PI) * 0.12;
      g.scale.setScalar(pop);

      if (shadowRef.current) {
        shadowRef.current.position.set(0, -0.82, 0);
        shadowRef.current.scale.set(1.05, 1.05, 1);
      }
      if (glowRef.current) {
        glowRef.current.visible = true;
        const gs = 1.0 + Math.sin(hp * Math.PI * 3) * 0.12;
        glowRef.current.scale.set(gs, gs, 1);
      }
    } else if (t < totalDuration) {
      const ep = (t - rollDuration - holdDuration) / exitDuration;
      const s = Math.max(0.01, 1 - ep);
      g.position.set(0, -0.12 + ep * 0.35, 0);
      g.scale.setScalar(s);
      if (shadowRef.current) {
        shadowRef.current.scale.setScalar(Math.max(0.01, 1 - ep));
      }
      if (glowRef.current) {
        glowRef.current.visible = false;
      }
    } else if (!doneSentRef.current) {
      doneSentRef.current = true;
      onFinished();
    }
  });

  const faceOffset = 0.675;
  const faceSize = 1.12;

  return (
    <>
      <Environment resolution={128} frames={1} environmentIntensity={0.85}>
        <Lightformer form="ring" intensity={2.0} color="#FFF3D6" position={[4, 8, 5]} scale={8} target={[0, 0, 0]} />
        <Lightformer form="circle" intensity={1.4} color="#FDE68A" position={[-5, 4, 4]} scale={6} target={[0, 0, 0]} />
      </Environment>

      <ambientLight intensity={0.48} color="#FFF8EA" />
      <directionalLight position={[6, 10, 8]} intensity={1.7} color="#FFF0D4" />
      <pointLight position={[-3, 3, 4]} intensity={1.2} color="#FBBF24" />

      <mesh ref={shadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.82, 0]}>
        <circleGeometry args={[0.88, 24]} />
        <meshBasicMaterial color="#1E140B" transparent opacity={0.32} depthWrite={false} />
      </mesh>

      <mesh ref={glowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.79, 0]} visible={false}>
        <ringGeometry args={[0.88, 1.18, 32]} />
        <meshBasicMaterial color="#FDE68A" transparent opacity={0.78} depthWrite={false} />
      </mesh>

      <group ref={groupRef}>
        <RoundedBox args={[1.34, 1.34, 1.34]} radius={0.22} smoothness={5}>
          <meshPhysicalMaterial
            color="#E87D0D"
            emissive="#9A3412"
            emissiveIntensity={0.22}
            roughness={0.14}
            metalness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.08}
            transparent
            opacity={0.9}
          />
        </RoundedBox>

        <mesh position={[0, faceOffset, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[1]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
        <mesh position={[0, -faceOffset, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[6]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
        <mesh position={[faceOffset, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[3]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
        <mesh position={[-faceOffset, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[4]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
        <mesh position={[0, 0, faceOffset]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[5]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
        <mesh position={[0, 0, -faceOffset]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[faceSize, faceSize]} />
          <meshStandardMaterial map={textures[2]} roughness={0.22} transparent opacity={0.94} />
        </mesh>
      </group>
    </>
  );
};

/**
 * Compact 3D translucent Amber Jewel Die anchored right above the bottom-center
 * "Rolar Dado" dock so the storybook island and mascots stay 100% unobstructed.
 */
export const AmberDice3DOverlay: React.FC<AmberDice3DOverlayProps> = ({
  mode,
  value,
  label,
  rollCount,
}) => {
  const [visible, setVisible] = useState(false);
  const [showBadge, setShowBadge] = useState(false);
  const lastSeenRoll = useRef(rollCount);

  useEffect(() => {
    if (rollCount > 0 && rollCount !== lastSeenRoll.current) {
      lastSeenRoll.current = rollCount;
      setVisible(true);
      setShowBadge(false);
      const badgeTimer = window.setTimeout(() => setShowBadge(true), 830);
      const safetyTimer = window.setTimeout(() => setVisible(false), 2450);
      return () => {
        window.clearTimeout(badgeTimer);
        window.clearTimeout(safetyTimer);
      };
    }
    lastSeenRoll.current = rollCount;
  }, [rollCount]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed bottom-[76px] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
      {showBadge && (
        <div className="animate-dock-pop mb-[-6px] rounded-full bg-[#2B2118]/92 border border-[#F59E0B]/80 px-3 py-1 text-xs font-display font-bold text-[#FFF8EA] shadow-lg whitespace-nowrap">
          {mode === 'numbers' ? `Avance ${value} ${value === 1 ? 'casa' : 'casas'}` : label}
        </div>
      )}

      <div className="w-[156px] h-[134px] relative">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 4.3, 4.7], fov: 35 }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.06,
          }}
          style={{ background: 'transparent' }}
        >
          <CompactAmberDieScene
            mode={mode}
            value={value}
            rollCount={rollCount}
            onFinished={() => setVisible(false)}
          />
        </Canvas>
      </div>
    </div>
  );
};
