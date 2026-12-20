import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { DarkMode } from '../hooks/useThemeStyles';

const views = [
  { tab: 'all', label: 'Ogłoszenia', icon: 'format-list-bulleted' },
  { tab: 'map', label: 'Widok mapy', icon: 'map-outline' },
  { tab: 'board', label: 'Tablica sąsiedzka', icon: 'bulletin-board' },
] as const;

type Props = {
  activeTab: string;
  onSelect: (tab: (typeof views)[number]['tab']) => void;
};

export function ListingsMenu({ activeTab, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const dark = useContext(DarkMode);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = views.find(view => view.tab === activeTab);
  const other: Record<string, string> = { wystawka: 'Wystawki uliczne', oddam: 'Do oddania', saved: 'Zapisane', chat: 'Czat' };
  const selected = open || !!current || activeTab === 'oddam' || activeTab === 'wystawka';

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  return (
    <div
      className="listings-nav"
      data-dark={dark}
      ref={root}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <style>{`
        .listings-nav { position:relative; --paper:#fff; --ink:#143b31; --hover:#ecf8f2; }
        .listings-nav[data-dark=true] { --paper:#19362f; --ink:#f0fdf4; --hover:#285345; }
        .listings-nav button { display:flex; align-items:center; gap:7px; cursor:pointer;
          font:600 14px Montserrat,sans-serif; white-space:nowrap; border:0;
          min-height:44px; padding:0 12px; border-radius:9px; background:transparent; color:inherit; }
        .listings-nav button:focus-visible { outline:3px solid #65bfa1; outline-offset:1px; }
        .listings-nav .listings-trigger { color:white; }
        .listings-nav .listings-trigger:hover { background:#ffffff20; }
        .listings-nav .listings-trigger[data-active=true] { background:#f2fce0; color:#102b25; }
        .listings-trigger > .listings-arrow { display:flex; transition:transform 160ms ease; }
        .listings-trigger[aria-expanded=true] > .listings-arrow { transform:rotate(180deg); }
        .listings-options { position:absolute; right:0; top:calc(100% + 9px); width:240px;
          padding:6px; border-radius:14px; background:var(--paper); color:var(--ink);
          border:1px solid #86a79c55; box-shadow:0 12px 30px #062d2533;
          transform-origin:top; animation:listings-open 170ms ease-out; }
        .listings-options button { width:100%; gap:10px; min-height:48px; }
        .listings-options button:hover { background:var(--hover); }
        .listings-options button[aria-current=true] { background:#e4f7ca; color:#143b31; }
        @keyframes listings-open { from { opacity:0; transform:translateY(-5px) scaleY(.82); } }
        @media (prefers-reduced-motion:reduce) {
          .listings-options { animation:none; }
          .listings-trigger > .listings-arrow { transition:none; }
        }
      `}</style>
      <button
        type="button"
        ref={trigger}
        className="listings-trigger"
        data-active={selected}
        aria-expanded={open}
        aria-controls={open ? 'listings-views' : undefined}
        onClick={() => setOpen(value => !value)}
      >
        <MaterialCommunityIcons name={current?.icon ?? 'menu'} size={24} color={selected ? '#102B25' : '#FFFFFF'} aria-hidden />
        {current?.label ?? other[activeTab] ?? 'Ogłoszenia'}
        <span className="listings-arrow" aria-hidden><MaterialCommunityIcons name="chevron-down" size={18} color={selected ? '#102B25' : '#FFFFFF'} /></span>
      </button>
      {open && (
        <div className="listings-options" id="listings-views">
          {views.map(({ tab, label, icon }) => (
            <button
              type="button"
              key={tab}
              aria-current={activeTab === tab}
              onClick={() => {
                setOpen(false);
                onSelect(tab);
              }}
            >
              <MaterialCommunityIcons name={icon} size={21} color={dark && activeTab !== tab ? '#A7F3D0' : '#066047'} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}