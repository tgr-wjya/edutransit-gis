import {
  AlertTriangle,
  BarChart3,
  Compass,
  Layers,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { ResolvedTheme } from '../hooks/useColorScheme';
import type { WorkspaceMode } from '../types/geo';

interface TopBarProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: WorkspaceMode; label: string; shortLabel: string; icon: typeof Compass }[] =
  [
    { id: 'transit', label: 'Transit Access', shortLabel: 'Transit', icon: Compass },
    { id: 'suitability', label: 'ML Suitability', shortLabel: 'Suitability', icon: Layers },
    { id: 'simulator', label: 'What-If Simulator', shortLabel: 'Simulator', icon: SlidersHorizontal },
    { id: 'transit-gap', label: 'Transit Gap', shortLabel: 'Gap', icon: AlertTriangle },
    { id: 'evaluation', label: 'Model Evaluation', shortLabel: 'Evaluation', icon: BarChart3 },
  ];

export function TopBar({ mode, onModeChange, resolvedTheme, onToggleTheme }: TopBarProps) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 py-3 sm:px-4">
      <div className="hud-panel pointer-events-auto flex items-center gap-2.5 rounded-xl px-3.5 py-2">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-cobalt-solid)] text-xs font-bold text-white"
          aria-hidden="true"
        >
          ET
        </span>
        <div className="leading-tight">
          <h1 className="m-0 text-sm font-bold tracking-tight text-[var(--text-primary)]">
            EduTransit GIS
          </h1>
          <p className="m-0 hidden text-[11px] text-[var(--text-secondary)] md:block">
            Jabodetabek Higher-Ed Transit & Suitability
          </p>
        </div>
      </div>

      <nav
        aria-label="Workspace modes"
        className="hud-panel pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl p-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                active
                  ? 'bg-[var(--brand-cobalt-solid)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{item.label}</span>
              <span className="lg:hidden">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <div className="hud-panel pointer-events-auto flex items-center rounded-xl p-1">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          {resolvedTheme === 'dark' ? (
            <>
              <Sun className="h-4 w-4" aria-hidden="true" />
              <span className="visually-hidden">Switch to light theme</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" aria-hidden="true" />
              <span className="visually-hidden">Switch to dark theme</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
