import type { MiniGameType } from './registry.ts';
import { escapeHtml } from '../ui/html.ts';

export interface HudMetric {
  label: string;
  value: string | number;
  accent?: 'cyan' | 'gold' | 'green' | 'purple';
  dataAttr?: string;
}

/** Custom SVG + layered CSS artwork for each mini-game (no generic emoji). */
export function renderGameArtwork(gameType: MiniGameType, variant: 'hero' | 'card' = 'card'): string {
  const cls = `arcade-art arcade-art-${gameType} arcade-art-${variant}`;
  if (gameType === 'puzzle') {
    return `<div class="${cls}" aria-hidden="true">
      <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="pz-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#071e2b"/>
            <stop offset="100%" stop-color="#0b2f35"/>
          </linearGradient>
          <linearGradient id="pz-trace" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#22d3ee"/>
            <stop offset="100%" stop-color="#34d399"/>
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill="url(#pz-bg)"/>
        <g stroke="url(#pz-trace)" stroke-width="2" fill="none" opacity="0.45">
          <path d="M0 32 H65 L85 52 H155"/>
          <path d="M0 118 H50 L75 94 H130"/>
          <path d="M185 52 H245 L268 28 H320"/>
          <path d="M190 98 H255 L280 124 H320"/>
          <circle cx="85" cy="52" r="3.5" fill="#22d3ee"/>
          <circle cx="75" cy="94" r="3.5" fill="#34d399"/>
          <circle cx="245" cy="52" r="3.5" fill="#22d3ee"/>
          <circle cx="255" cy="98" r="3.5" fill="#34d399"/>
        </g>
        <g transform="translate(116,28)">
          <rect x="0" y="0" width="88" height="94" rx="14" fill="#0d2534" stroke="#38bdf8" stroke-width="2"/>
          <rect x="12" y="12" width="28" height="28" rx="6" fill="#174e5e" stroke="#22d3ee" stroke-width="1.5"/>
          <rect x="48" y="12" width="28" height="28" rx="6" fill="#134e4a" stroke="#34d399" stroke-width="1.5"/>
          <rect x="12" y="48" width="28" height="28" rx="6" fill="#312e81" stroke="#a855f7" stroke-width="1.5"/>
          <rect x="48" y="48" width="28" height="28" rx="6" fill="#164e63" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="26" y="30" text-anchor="middle" fill="#a5f3fc" font-size="9" font-weight="800" font-family="system-ui">CPU</text>
          <text x="62" y="30" text-anchor="middle" fill="#a7f3d0" font-size="9" font-weight="800" font-family="system-ui">RAM</text>
          <text x="26" y="66" text-anchor="middle" fill="#e9d5ff" font-size="9" font-weight="800" font-family="system-ui">GPU</text>
          <text x="62" y="66" text-anchor="middle" fill="#bae6fd" font-size="9" font-weight="800" font-family="system-ui">SSD</text>
        </g>
      </svg>
    </div>`;
  }
  if (gameType === 'snake_escape') {
    return `<div class="${cls}" aria-hidden="true">
      <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sn-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#061d1b"/>
            <stop offset="100%" stop-color="#0d2e29"/>
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill="url(#sn-bg)"/>
        <g stroke="#2dd4bf" stroke-opacity="0.16" stroke-width="1">
          <path d="M40 0 V150 M80 0 V150 M120 0 V150 M160 0 V150 M200 0 V150 M240 0 V150 M280 0 V150"/>
          <path d="M0 30 H320 M0 60 H320 M0 90 H320 M0 120 H320"/>
        </g>
        <rect x="274" y="48" width="32" height="24" rx="6" fill="#10b981" fill-opacity="0.25" stroke="#34d399" stroke-width="2"/>
        <path d="M284 60 H298 M293 55 L299 60 L293 65" stroke="#a7f3d0" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M52 105 H140 V60 H232" stroke="#10b981" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M52 105 H140 V60 H232" stroke="#6ee7b7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.55"/>
        <circle cx="234" cy="60" r="8" fill="#34d399"/>
        <circle cx="237" cy="57" r="2" fill="#052e16"/>
        <path d="M84 36 H178 V116" stroke="#2dd4bf" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <circle cx="178" cy="116" r="7" fill="#5eead4"/>
      </svg>
    </div>`;
  }
  if (gameType === 'city_rush') {
    return `<div class="${cls}" aria-hidden="true">
      <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="cr-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0a1633"/>
            <stop offset="100%" stop-color="#172554"/>
          </linearGradient>
          <linearGradient id="cr-road" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1e293b"/>
            <stop offset="100%" stop-color="#090d16"/>
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill="url(#cr-sky)"/>
        <g fill="#1e3a8a" opacity="0.7">
          <rect x="14" y="28" width="34" height="58" rx="3"/>
          <rect x="54" y="14" width="28" height="72" rx="3"/>
          <rect x="236" y="18" width="32" height="68" rx="3"/>
          <rect x="274" y="34" width="34" height="52" rx="3"/>
        </g>
        <polygon points="122,76 198,76 286,150 34,150" fill="url(#cr-road)" stroke="#3b82f6" stroke-width="1.5"/>
        <line x1="147" y1="76" x2="112" y2="150" stroke="#60a5fa" stroke-width="2" stroke-dasharray="8 8" opacity="0.7"/>
        <line x1="173" y1="76" x2="208" y2="150" stroke="#60a5fa" stroke-width="2" stroke-dasharray="8 8" opacity="0.7"/>
        <circle cx="118" cy="116" r="7" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>
        <circle cx="128" cy="100" r="5.5" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>
        <rect x="184" y="106" width="28" height="14" rx="4" fill="#f97316" stroke="#fed7aa" stroke-width="1.5"/>
        <circle cx="160" cy="104" r="9" fill="#38bdf8"/>
        <path d="M160 113 L150 132 M160 113 L172 128 M160 116 L146 120 M160 116 L174 114" stroke="#e0f2fe" stroke-width="3.5" stroke-linecap="round"/>
      </svg>
    </div>`;
  }
  return `<div class="${cls}" aria-hidden="true">
    <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="ck-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2a120a"/>
          <stop offset="100%" stop-color="#3b1610"/>
        </linearGradient>
      </defs>
      <rect width="320" height="150" fill="url(#ck-bg)"/>
      <rect x="0" y="104" width="320" height="46" fill="#451a12" stroke="#f97316" stroke-opacity="0.4"/>
      <rect x="28" y="20" width="54" height="32" rx="6" fill="#7c2d12" stroke="#fb923c" stroke-width="1.5"/>
      <rect x="92" y="20" width="54" height="32" rx="6" fill="#7c2d12" stroke="#f87171" stroke-width="1.5"/>
      <g transform="translate(130,52)">
        <path d="M8 26 C8 10, 62 10, 62 26 Z" fill="#f59e0b"/>
        <rect x="6" y="28" width="58" height="7" rx="3" fill="#22c55e"/>
        <rect x="6" y="36" width="58" height="9" rx="4" fill="#ef4444"/>
        <rect x="8" y="46" width="54" height="5" rx="2" fill="#facc15"/>
        <path d="M8 52 H62 V59 C62 63, 8 63, 8 59 Z" fill="#d97706"/>
      </g>
      <circle cx="248" cy="76" r="24" fill="#7f1d1d" stroke="#fb923c" stroke-width="2"/>
      <circle cx="248" cy="76" r="14" fill="#fca5a5" opacity="0.35"/>
    </svg>
  </div>`;
}

export function renderGameHUD(metrics: HudMetric[]): string {
  return `<div class="arcade-hud">${metrics.map((m) =>
    `<div class="arcade-hud-pill hud-${m.accent ?? 'cyan'}"><span>${escapeHtml(m.label)}</span><strong${m.dataAttr ? ` ${m.dataAttr}` : ''}>${escapeHtml(String(m.value))}</strong></div>`
  ).join('')}</div>`;
}

export function renderGameProgressIndicator(current: number, max: number, label?: string): string {
  const safeMax = Math.max(1, max);
  const pct = Math.min(100, Math.max(0, Math.round((current / safeMax) * 100)));
  return `<div class="arcade-progress-wrap">
    ${label ? `<div class="arcade-progress-meta"><span>${escapeHtml(label)}</span><b>${pct}%</b></div>` : ''}
    <div class="arcade-progress-track"><span style="width:${pct}%"></span></div>
  </div>`;
}

export function renderRewardReveal(title: string, subtitle: string, badge: string, image?: string): string {
  return `<div class="arcade-reward-reveal">
    ${image ? `<img class="workshop-part-art" src="${escapeHtml(image)}" alt="" width="96" height="96">` : ''}
    <span class="arcade-reward-badge">${escapeHtml(badge)}</span>
    <div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></div>
  </div>`;
}
