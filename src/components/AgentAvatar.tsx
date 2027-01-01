import React, { useEffect, useState } from 'react';
import { AGENTS } from '../data/agents';
import { AgentId } from '../types';

interface AgentAvatarProps {
  agentId: AgentId;
  customUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  speaking?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AgentAvatarProps['size']>, string> = {
  sm: 'w-12 h-12',
  md: 'w-16 h-16',
  lg: 'w-28 h-28',
  xl: 'w-40 h-40',
};

const DEFAULT_AVATAR_URLS: Record<AgentId, string> = {
  volt: '/avatars/volt.jpg',
  sammy: '/avatars/sammy.jpg',
  lucy: '/avatars/lucy.jpg',
  max: '/avatars/max.jpg',
};

/**
 * Renders the parent-uploaded photo if provided, otherwise the built-in official
 * M-03G squad portrait (/avatars/*.jpg), falling back cleanly to a mecha SVG if offline/missing.
 */
export const AgentAvatar: React.FC<AgentAvatarProps> = ({
  agentId,
  customUrl,
  size = 'md',
  speaking = false,
  className = '',
}) => {
  const agent = AGENTS[agentId];
  const [imgFailed, setImgFailed] = useState(false);
  const src = customUrl || DEFAULT_AVATAR_URLS[agentId];

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 select-none bg-white ${SIZE_CLASSES[size]} ${className}`}
      style={{
        boxShadow: speaking
          ? `0 0 28px ${agent.colorHex}, 0 0 0 3px ${agent.colorHex}`
          : `0 0 18px ${agent.glowRgba}, 0 0 0 2px ${agent.colorHex}aa`,
        transition: 'box-shadow 0.25s ease, transform 0.25s ease',
      }}
    >
      {!imgFailed && src ? (
        <img
          src={src}
          alt={agent.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
          draggable={false}
        />
      ) : (
        <MechaHeroSvg agentId={agentId} />
      )}
      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            'linear-gradient(150deg, rgba(255,255,255,0.16) 0%, transparent 45%, rgba(0,0,0,0.12) 100%)',
        }}
      />
    </div>
  );
};

const MechaHeroSvg: React.FC<{ agentId: AgentId }> = ({ agentId }) => {
  if (agentId === 'volt') {
    // Blue squirrel speed ranger helmet + golden lightning crest
    return (
      <svg viewBox="0 0 160 160" className="w-full h-full">
        <defs>
          <radialGradient id="v-bg" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="65%" stopColor="#1d4ed8" />
            <stop offset="100%" stopColor="#0f172a" />
          </radialGradient>
        </defs>
        <rect width="160" height="160" fill="url(#v-bg)" />
        {/* Mecha Squirrel Ears */}
        <path d="M36 66 L26 24 L62 46 Z" fill="#0284c7" stroke="#bae6fd" strokeWidth="3" strokeLinejoin="round" />
        <path d="M124 66 L134 24 L98 46 Z" fill="#0284c7" stroke="#bae6fd" strokeWidth="3" strokeLinejoin="round" />
        <path d="M39 56 L34 34 L54 47 Z" fill="#fde047" />
        <path d="M121 56 L126 34 L106 47 Z" fill="#fde047" />
        {/* Helmet Dome */}
        <ellipse cx="80" cy="86" rx="48" ry="44" fill="#2563eb" stroke="#e0f2fe" strokeWidth="3" />
        {/* Visor */}
        <path
          d="M40 78 Q80 62 120 78 L113 102 Q80 112 47 102 Z"
          fill="#0f172a"
          stroke="#38bdf8"
          strokeWidth="3"
        />
        {/* Glowing Eyes */}
        <ellipse cx="63" cy="88" rx="9" ry="7" fill="#38bdf8" />
        <ellipse cx="97" cy="88" rx="9" ry="7" fill="#38bdf8" />
        <circle cx="65" cy="86" r="3" fill="#ffffff" />
        <circle cx="99" cy="86" r="3" fill="#ffffff" />
        {/* Mouthplate & Smile */}
        <path d="M62 114 Q80 124 98 114" fill="none" stroke="#e0f2fe" strokeWidth="3.5" strokeLinecap="round" />
        {/* Lightning Crest */}
        <path d="M84 36 L68 58 H80 L75 72 L94 52 H82 Z" fill="#fde047" stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }

  if (agentId === 'sammy') {
    // Red owl tactical ranger helmet + sharp V-visor
    return (
      <svg viewBox="0 0 160 160" className="w-full h-full">
        <defs>
          <radialGradient id="s-bg" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="65%" stopColor="#b91c1c" />
            <stop offset="100%" stopColor="#180a0d" />
          </radialGradient>
        </defs>
        <rect width="160" height="160" fill="url(#s-bg)" />
        {/* Owl Crest Wings */}
        <path d="M40 58 L20 26 L68 48 Z" fill="#dc2626" stroke="#fecdd3" strokeWidth="3" strokeLinejoin="round" />
        <path d="M120 58 L140 26 L92 48 Z" fill="#dc2626" stroke="#fecdd3" strokeWidth="3" strokeLinejoin="round" />
        <path d="M42 52 L32 36 L58 48 Z" fill="#fef08a" />
        <path d="M118 52 L128 36 L102 48 Z" fill="#fef08a" />
        {/* Helmet */}
        <ellipse cx="80" cy="88" rx="47" ry="43" fill="#dc2626" stroke="#fee2e2" strokeWidth="3" />
        {/* Sharp V Visor */}
        <path
          d="M38 74 L80 86 L122 74 L115 101 L80 109 L45 101 Z"
          fill="#111827"
          stroke="#fca5a5"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Cool Tactical Eyes */}
        <path d="M51 86 L72 91 L55 96 Z" fill="#fde047" />
        <path d="M109 86 L88 91 L105 96 Z" fill="#fde047" />
        {/* Forehead Gem */}
        <polygon points="80,46 90,62 80,74 70,62" fill="#fde047" stroke="#ffffff" strokeWidth="2" />
        {/* Confident Smirk */}
        <path d="M67 116 Q82 121 96 113" fill="none" stroke="#fee2e2" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (agentId === 'lucy') {
    // Pink fennec fox ranger helmet + luminous shield star
    return (
      <svg viewBox="0 0 160 160" className="w-full h-full">
        <defs>
          <radialGradient id="l-bg" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#f9a8d4" />
            <stop offset="65%" stopColor="#be185d" />
            <stop offset="100%" stopColor="#1f0a17" />
          </radialGradient>
        </defs>
        <rect width="160" height="160" fill="url(#l-bg)" />
        {/* Large Cute Fennec Ears */}
        <path d="M40 72 L16 26 L68 50 Z" fill="#ec4899" stroke="#fce7f3" strokeWidth="3" strokeLinejoin="round" />
        <path d="M120 72 L144 26 L92 50 Z" fill="#ec4899" stroke="#fce7f3" strokeWidth="3" strokeLinejoin="round" />
        <path d="M43 62 L28 36 L60 51 Z" fill="#fbcfe8" />
        <path d="M117 62 L132 36 L100 51 Z" fill="#fbcfe8" />
        {/* Helmet */}
        <ellipse cx="80" cy="88" rx="46" ry="42" fill="#ec4899" stroke="#fdf2f8" strokeWidth="3" />
        {/* Rounded Visor */}
        <rect x="42" y="70" width="76" height="34" rx="17" fill="#1e1b2e" stroke="#f9a8d4" strokeWidth="3" />
        {/* Sparkling Warm Eyes */}
        <circle cx="62" cy="87" r="9" fill="#f472b6" />
        <circle cx="98" cy="87" r="9" fill="#f472b6" />
        <circle cx="65" cy="84" r="3.5" fill="#ffffff" />
        <circle cx="101" cy="84" r="3.5" fill="#ffffff" />
        {/* Forehead Heart/Diamond Shield */}
        <path
          d="M80 62 C72 54 67 48 72 44 C76 41 80 46 80 46 C80 46 84 41 88 44 C93 48 88 54 80 62 Z"
          fill="#fef08a"
          stroke="#ffffff"
          strokeWidth="2"
        />
        {/* Sweet Smile */}
        <path d="M66 113 Q80 124 94 113" fill="none" stroke="#fdf2f8" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }

  // Max: Yellow beaver power ranger helmet + star crest
  return (
    <svg viewBox="0 0 160 160" className="w-full h-full">
      <defs>
        <radialGradient id="m-bg" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="65%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#1c1104" />
        </radialGradient>
      </defs>
      <rect width="160" height="160" fill="url(#m-bg)" />
      {/* Sturdy Rounded Power Ears */}
      <circle cx="38" cy="52" r="18" fill="#f59e0b" stroke="#fef3c7" strokeWidth="3" />
      <circle cx="122" cy="52" r="18" fill="#f59e0b" stroke="#fef3c7" strokeWidth="3" />
      <circle cx="38" cy="52" r="9" fill="#fef08a" />
      <circle cx="122" cy="52" r="9" fill="#fef08a" />
      {/* Wide Power Helmet */}
      <rect x="30" y="44" width="100" height="86" rx="42" fill="#f59e0b" stroke="#fef9c3" strokeWidth="3" />
      {/* Wide Heavy Visor */}
      <rect x="38" y="70" width="84" height="32" rx="14" fill="#1c1917" stroke="#fde047" strokeWidth="3" />
      {/* Cheerful Eyes */}
      <path d="M52 89 Q62 78 72 89" fill="none" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
      <path d="M88 89 Q98 78 108 89" fill="none" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
      {/* Power Star */}
      <polygon
        points="80,46 84,55 94,55 86,61 89,70 80,64 71,70 74,61 66,55 76,55"
        fill="#ffffff"
        stroke="#fef08a"
        strokeWidth="1.5"
      />
      {/* Big Happy Grin */}
      <path d="M60 110 Q80 126 100 110 Z" fill="#fef9c3" />
    </svg>
  );
};
