import { useState } from 'react';

interface IceCubeCreditProps {
  onChime: () => void;
}

export function IceCubeCredit({ onChime }: IceCubeCreditProps) {
  const [shimmer, setShimmer] = useState(false);

  const handleClick = () => {
    onChime();
    setShimmer(true);
    window.setTimeout(() => setShimmer(false), 380);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Built by Pradeep — tap for an icy chime"
      className="group pointer-events-auto relative flex items-center gap-2.5 rounded-xl border border-cyan-100/30 bg-gradient-to-br from-cyan-100/20 via-sky-200/10 to-slate-900/35 px-3 py-2 text-left shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),inset_0_-2px_6px_rgba(56,189,248,0.18),0_8px_24px_rgba(6,12,28,0.55)] backdrop-blur-md transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-cyan-100/50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80"
    >
      {/* Faceted miniature 3D ice cube icon */}
      <span
        aria-hidden="true"
        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/45 bg-gradient-to-br from-white/35 via-cyan-200/20 to-sky-400/25 shadow-[inset_1px_1px_2px_rgba(255,255,255,0.7),inset_-1px_-1px_3px_rgba(34,211,238,0.35)] transition-transform duration-200 ${
          shimmer ? 'scale-110 rotate-6' : 'group-hover:rotate-3'
        }`}
      >
        <svg
          viewBox="0 0 28 28"
          className="h-5 w-5 text-cyan-50/90"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Top ice facet */}
          <path
            d="M14 3.5L23.5 8.5L14 13.5L4.5 8.5L14 3.5Z"
            fill="rgba(224, 247, 250, 0.42)"
            stroke="rgba(255, 255, 255, 0.78)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Left ice facet */}
          <path
            d="M4.5 8.5L14 13.5V24L4.5 18.8V8.5Z"
            fill="rgba(165, 243, 252, 0.2)"
            stroke="rgba(224, 247, 250, 0.62)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Right ice facet */}
          <path
            d="M23.5 8.5L14 13.5V24L23.5 18.8V8.5Z"
            fill="rgba(56, 189, 248, 0.16)"
            stroke="rgba(186, 230, 253, 0.55)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Specular frost glint */}
          <path
            d="M9.2 7.8L13.8 5.4"
            stroke="rgba(255, 255, 255, 0.9)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>

        {/* Frost pulse sheen */}
        <span
          className={`pointer-events-none absolute inset-0 rounded-lg bg-white/40 transition-opacity duration-300 ${
            shimmer ? 'opacity-70' : 'opacity-0'
          }`}
        />
      </span>

      {/* Crisp legible credit inside the frosted ice block */}
      <span className="whitespace-nowrap text-xs font-medium tracking-wide text-cyan-50/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
        Built by Pradeep
      </span>
    </button>
  );
}
