import React, { useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import type { PostItem } from '../types';

interface GalleryProps {
  item: PostItem;
  location: string;
  saved: boolean;
  onSave?: () => void;
  onShare: () => void;
  onClose: () => void;
  onMap?: () => void;
  enlarged: boolean;
  onEnlarge: (open: boolean) => void;
}

export function OfferGallery({
  item,
  location,
  saved,
  onSave,
  onShare,
  onClose,
  onMap,
  enlarged,
  onEnlarge,
}: GalleryProps) {
  const [selected, setSelected] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const original = useRef<HTMLButtonElement>(null);
  const photos = item.photos.filter(Boolean);
  const index = Math.min(selected, Math.max(0, photos.length - 1));
  const image = photos[index];
  const canShow = image && !failed.has(image);
  const street = item.type === 'wystawka';
  const position = index + 1 + ' / ' + photos.length;

  function select(target: number) {
    if (photos.length < 2) return;
    const next = (target + photos.length) % photos.length;
    setSelected(next);
    setZoom(false);
    const rail = thumbs.current;
    const button = rail?.children[next] as HTMLButtonElement | undefined;
    if (rail && button) rail.scrollLeft = button.offsetLeft - (rail.clientWidth - button.offsetWidth) / 2;
  }
  function toggle(open: boolean) {
    setZoom(false);
    onEnlarge(open);
    if (!open) original.current?.focus({ preventScroll: true });
  }
  function failedPhoto(uri: string) {
    setFailed((prev) => new Set(prev).add(uri));
  }
  function photoKeys(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    select(index + (e.key === 'ArrowLeft' ? -1 : 1));
  }
  const swipe = {
    onTouchStart(e: React.TouchEvent) {
      const touch = e.touches[0];
      start.current = !zoom && e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd(e: React.TouchEvent) {
      const first = start.current;
      start.current = null;
      if (!first || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - first.x;
      const dy = e.changedTouches[0].clientY - first.y;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) select(index + (dx < 0 ? 1 : -1));
    },
  };
  const controls = (
    <div className="controls">
      <button
        type="button"
        className="step"
        aria-label="Poprzednie zdjęcie"
        onClick={() => select(index - 1)}
      >
        <Feather color="currentColor" name="chevron-left" size={18} />
      </button>
      <span className="number" aria-live="polite">
        {position}
      </span>
      <button type="button" className="step" aria-label="Następne zdjęcie" onClick={() => select(index + 1)}>
        <Feather color="currentColor" name="chevron-right" size={18} />
      </button>
    </div>
  );
  const fallback = (
    <span className="no-photo">
      <Feather color="currentColor" name="image" size={38} />
      {image ? 'Nie udało się wczytać zdjęcia' : 'Brak zdjęcia'}
    </span>
  );

  return (
    <div className="gallery" onKeyDown={photoKeys}>
      <div className={'hero' + (canShow ? '' : ' empty')} inert={enlarged}>
        <button
          ref={original}
          type="button"
          className="image"
          disabled={!canShow}
          onClick={() => toggle(true)}
          aria-label={canShow ? 'Powiększ zdjęcie' : 'Zdjęcie niedostępne'}
          {...swipe}
        >
          {canShow ? (
            <img key={image} alt={item.title} src={image} onError={() => failedPhoto(image)} />
          ) : (
            fallback
          )}
        </button>
        <div className="tools">
          <span className={street ? 'free street' : 'free'}>
            <Feather color="currentColor" name={street ? 'map-pin' : 'gift'} size={15} />
            {street ? 'Wystawka' : 'Oddam za darmo'}
          </span>
          <div className="actions">
            {onSave && (
              <button
                type="button"
                className="circle"
                aria-pressed={saved}
                aria-label={saved ? 'Usuń z zapisanych' : 'Zapisz'}
                onClick={onSave}
              >
                <Feather color="currentColor" name="heart" size={18} />
              </button>
            )}
            <button type="button" className="circle" aria-label="Udostępnij znalezisko" onClick={onShare}>
              <Feather color="currentColor" name="share-2" size={18} />
            </button>
            <button type="button" className="circle" aria-label="Zamknij" onClick={onClose}>
              <Feather color="currentColor" name="x" size={20} />
            </button>
          </div>
        </div>
        <div className="identity">
          <h2 id="wf-listing-title">{item.title}</h2>
          <button type="button" className="place" onClick={onMap} disabled={!onMap}>
            <Feather color="currentColor" name="map-pin" size={15} />
            <span>{location}</span>
          </button>
        </div>
        {canShow && (
          <button
            type="button"
            className="circle enlarge"
            aria-label="Pokaż pełne zdjęcie"
            onClick={() => toggle(true)}
          >
            <Feather color="currentColor" name="maximize" size={17} />
          </button>
        )}
      </div>
      {photos.length > 1 && (
        <div className="rail" inert={enlarged} role="group" aria-label="Galeria przedmiotu">
          <div ref={thumbs} className="thumbs">
            {photos.map((src, i) => (
              <button
                type="button"
                className="thumb"
                key={i}
                aria-label={'Zdjęcie ' + (i + 1)}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                {failed.has(src) ? (
                  <Feather color="currentColor" name="image" size={17} />
                ) : (
                  <img alt="" src={src} loading="lazy" onError={() => failedPhoto(src)} />
                )}
              </button>
            ))}
          </div>
          {controls}
        </div>
      )}
      {enlarged && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Powiększone zdjęcie">
          <button
            autoFocus
            type="button"
            className="circle exit"
            onClick={() => toggle(false)}
            aria-label="Wróć do ogłoszenia"
          >
            <Feather color="currentColor" name="x" size={21} />
          </button>
          <div className="full-stage" {...swipe}>
            {canShow ? (
              <button
                type="button"
                className={'full-image' + (zoom ? ' zoomed' : '')}
                onClick={() => setZoom(!zoom)}
                aria-label={zoom ? 'Pomniejsz' : 'Przybliż'}
              >
                <img src={image} alt={item.title} onError={() => failedPhoto(image)} />
              </button>
            ) : (
              fallback
            )}
          </div>
          {photos.length > 1 && controls}
        </div>
      )}
    </div>
  );
}
