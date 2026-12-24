import React, { useContext, useState } from 'react';
import { Modal } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSettings } from '../hooks/useGlobalSettings';
import { DarkMode } from '../hooks/useThemeStyles';
import { useItemDetail, type ItemDetailModalProps } from '../hooks/useItemDetail';
import { CATEGORIES } from '../constants/categories';
import type { PostItem } from '../types';
import {
  calculateDistance,
  formatRelativeTime,
  formatRemainingCountdown,
  openNavigation,
} from '../utils/helpers';
import { listingExpiryMs } from '../utils/listingExpiry';
import { isMobileBrowser, listingShareData } from '../utils/listingShare';
import { publicListingLocation } from '../utils/publicListingLocation';
import { ListingShareDialog } from './ListingShareDialog';
import { WebLeafletMap } from './WebLeafletMap';
import { BookingPanel } from './BookingPanel';
import { AvailabilityBadge } from './AvailabilityBadge';
import { OfferGallery } from './OfferGallery';
import './offerCard.css';

const noOtherListings: PostItem[] = [];
type Mode = 'normal' | 'map' | 'photos' | 'share';

export function ItemDetailModal(props: ItemDetailModalProps) {
  const { item, visible } = props;
  if (!item || !visible) return null;
  return <OfferCard key={item.id} {...props} item={item} />;
}

function OfferCard(props: ItemDetailModalProps & { item: PostItem }) {
  const {
    item,
    onClose,
    onDismissListing = onClose,
    userCoords,
    currentUser,
    accountsEnabled = true,
    isSaved = false,
    onToggleSave,
    onProfile,
    onOpenChat,
    onReportItem,
    onBlockAuthor,
    onVoteStillThere,
    onVoteTaken,
    onArchiveItem,
    onDeleteItem,
    onExtendOddam,
    extensionHours,
  } = props;
  const dark = useContext(DarkMode);
  const settings = useSettings();
  const { isOwner, nowMs } = useItemDetail(props);
  const [mode, setMode] = useState<Mode>('normal');
  const [tab, setTab] = useState<'description' | 'pickup'>('description');
  const [voting, setVoting] = useState(false);
  const street = item.type === 'wystawka';
  const location = publicListingLocation(item.type, item.location);
  const { latitude, longitude, isExact, address } = location;
  const validPoint =
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180;
  const distance =
    settings.showDistance && userCoords && validPoint
      ? calculateDistance(userCoords.latitude, userCoords.longitude, latitude, longitude).formatted
      : '';
  const position = isExact ? (street ? 'Miejsce wystawki' : 'Miejsce odbioru') : 'Przybliżony obszar odbioru';
  const summary = [address || (validPoint ? position : 'Lokalizacja niedostępna'), distance]
    .filter(Boolean)
    .join(' · ');
  const expiry = listingExpiryMs(item);
  const deadline = Number.isFinite(expiry) ? new Date(expiry) : null;
  const countdown = formatRemainingCountdown(deadline?.toISOString(), undefined, undefined, nowMs);
  const expired = countdown.isExpired || item.status === 'expired';
  const category = CATEGORIES.find((c) => c.id === item.category)?.label;
  const author = item.authorName?.trim() || 'Sąsiad';
  const initials = author
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toLocaleUpperCase('pl');
  const ownChat = item.userId && item.userId === currentUser?.id;
  const hasChat = !!(accountsEnabled && item.userId && onOpenChat);
  const pickup = item.pickupDetails;
  const mapOpen = mode === 'map';
  const photosOpen = mode === 'photos';

  function dismiss() {
    if (mode === 'normal') onDismissListing();
    else setMode('normal');
  }
  async function share() {
    if (isMobileBrowser(navigator) && navigator.share) {
      try {
        await navigator.share(listingShareData(item));
        return;
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') return;
      }
    }
    setMode('share');
  }
  async function vote(taken: boolean) {
    if (voting || (taken && !window.confirm('Czy przedmiot został już zabrany?'))) return;
    setVoting(true);
    try {
      if (taken) {
        await onVoteTaken(item.id);
        onClose();
      } else await onVoteStillThere(item.id);
    } finally {
      setVoting(false);
    }
  }
  const title = expired
    ? 'Ogłoszenie wygasło'
    : item.status === 'taken'
      ? 'Przedmiot oddany'
      : item.status === 'archived'
        ? 'Ogłoszenie archiwalne'
        : null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <div
        className={'wf-backdrop' + (dark ? ' dark' : '')}
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <article className={'wf-item' + (mapOpen ? ' map-open' : '')} aria-labelledby="wf-listing-title">
          <div className="map" role="group" aria-label="Lokalizacja przedmiotu" inert={photosOpen}>
            {validPoint ? (
              <>
                <WebLeafletMap
                  items={noOtherListings}
                  centerLat={latitude}
                  centerLng={longitude}
                  zoom={isExact ? 16 : 13}
                  pickup={{
                    approximate: !isExact,
                    onEscape: dismiss,
                    onSelect: () => {
                      setTab('pickup');
                      setMode('normal');
                    },
                  }}
                />
                <button
                  type="button"
                  className="map-button"
                  aria-label={mapOpen ? 'Zwiń mapę' : 'Powiększ mapę'}
                  aria-expanded={mapOpen}
                  onClick={() => setMode(mapOpen ? 'normal' : 'map')}
                >
                  <Feather color="currentColor" name={mapOpen ? 'minimize-2' : 'maximize-2'} size={18} />
                </button>
                <span className="map-label">
                  <Feather color="currentColor" name="crosshair" size={16} />
                  {position}
                </span>
              </>
            ) : (
              <span className="map-label">Lokalizacja niedostępna</span>
            )}
          </div>
          <div className="info" inert={mapOpen}>
            <OfferGallery
              item={item}
              location={summary}
              saved={isSaved}
              onSave={onToggleSave}
              onShare={share}
              onClose={onDismissListing}
              onMap={validPoint ? () => setMode('map') : undefined}
              enlarged={photosOpen}
              onEnlarge={(open) => setMode(open ? 'photos' : 'normal')}
            />
            <div className="body" inert={photosOpen}>
              <div className="tabs" role="group" aria-label="Szczegóły ogłoszenia">
                <button
                  type="button"
                  aria-pressed={tab === 'description'}
                  onClick={() => setTab('description')}
                >
                  <Feather color="currentColor" name="align-left" size={16} />
                  Opis i stan
                </button>
                <button type="button" aria-pressed={tab === 'pickup'} onClick={() => setTab('pickup')}>
                  <Feather color="currentColor" name="package" size={16} />
                  Odbiór
                </button>
                <AvailabilityBadge item={item} />
              </div>
              <div className="content" aria-live="polite">
                {title && <strong className="inactive">{title}</strong>}
                {tab === 'description' ? (
                  <p>{item.description?.trim() || 'Brak opisu.'}</p>
                ) : (
                  <>
                    <div className="pickup">
                      {pickup?.preferredHours && (
                        <span>
                          <Feather color="currentColor" name="clock" size={16} />
                          {pickup.preferredHours}
                        </span>
                      )}
                      {pickup?.floor !== undefined && (
                        <span>
                          <Feather color="currentColor" name="home" size={16} />
                          {pickup.floor === 0 ? 'Parter' : pickup.floor + '. piętro'}
                          {pickup.hasElevator !== undefined &&
                            (pickup.hasElevator ? ' z windą' : ' bez windy')}
                        </span>
                      )}
                      {pickup?.requiresTransport && (
                        <span>
                          <Feather color="currentColor" name="truck" size={16} />
                          Wymaga większego auta lub pomocy drugiej osoby
                        </span>
                      )}
                      {street && item.spottedAt && <span>Zauważono {item.spottedAt}</span>}
                    </div>
                    <p>
                      {address ||
                        (street ? position : 'Dokładne miejsce odbioru ustalisz w prywatnej rozmowie.')}
                    </p>
                    {deadline && (
                      <p>
                        Ważność do{' '}
                        {deadline.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                    )}
                    {validPoint && (
                      <button
                        className="route"
                        type="button"
                        onClick={() => void openNavigation(latitude, longitude, item.title)}
                      >
                        <Feather color="currentColor" name="navigation" size={15} />
                        {isExact ? 'Nawiguj do celu' : 'Nawiguj w okolice odbioru'}
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="contact">
                <button
                  type="button"
                  className="person"
                  disabled={!item.userId || !onProfile}
                  onClick={onProfile}
                >
                  <span className="avatar">{initials}</span>
                  <span>
                    <strong>{author}</strong>
                    <small>{formatRelativeTime(item.createdAt)}</small>
                  </span>
                </button>
                {hasChat ? (
                  <button
                    className="write"
                    type="button"
                    onClick={onOpenChat}
                    aria-label="Otwórz prywatne rozmowy o ogłoszeniu"
                  >
                    <Feather color="currentColor" name="message-circle" size={18} />
                    {ownChat ? (
                      'Rozmowy'
                    ) : (
                      <span>
                        Napisz<span className="named"> wiadomość</span>
                      </span>
                    )}
                  </button>
                ) : (
                  <small>Czat niedostępny</small>
                )}
              </div>
              <div className="extras">
                {street && (
                  <div className="votes">
                    <small>
                      Potwierdź dostępność w promieniu {settings.confirmMeters} m. Wyślemy tylko odległość.
                    </small>
                    <div className="row">
                      <button type="button" disabled={voting} onClick={() => void vote(false)}>
                        Jeszcze stoi ({item.stillThereVotes})
                      </button>
                      <button type="button" disabled={voting} onClick={() => void vote(true)}>
                        Zabrane ({item.takenVotes}/{settings.voteThreshold})
                      </button>
                    </div>
                  </div>
                )}
                {!street &&
                  accountsEnabled &&
                  item.userId &&
                  item.status === 'active' &&
                  !expired &&
                  (currentUser ? (
                    <BookingPanel key={item.id + currentUser.id} id={item.id} onDone={onClose} />
                  ) : (
                    settings.bookingOn === 1 && <small>Zaloguj się, aby zarezerwować ten przedmiot.</small>
                  ))}
                {isOwner && (
                  <div className="owner">
                    <strong>Twoje ogłoszenie</strong>
                    <div className="row">
                      {!street && item.status !== 'taken' && item.status !== 'archived' && onExtendOddam && (
                        <button type="button" onClick={() => void onExtendOddam(item.id)}>
                          {expired ? 'Przywróć ogłoszenie' : 'Przedłuż o ' + extensionHours + ' godz.'}
                        </button>
                      )}
                      {item.status === 'active' && onArchiveItem && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Oznaczyć przedmiot jako oddany?'))
                              void onArchiveItem(item.id);
                          }}
                        >
                          Oznacz jako oddany
                        </button>
                      )}
                      {onDeleteItem && (
                        <button
                          type="button"
                          className="danger"
                          onClick={async () => {
                            if (!window.confirm('Czy chcesz bezpowrotnie usunąć to ogłoszenie?')) return;
                            await onDeleteItem(item.id);
                            onClose();
                          }}
                        >
                          Usuń ogłoszenie
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="meta">
                  <small>
                    {category}
                    {!title && deadline && ' · Pozostało ' + countdown.formatted}
                  </small>
                  {!isOwner && (onReportItem || (item.userId && onBlockAuthor)) && (
                    <details>
                      <summary aria-label="Zgłoś to ogłoszenie lub zablokuj autora">
                        <Feather color="currentColor" name="flag" size={13} /> Zgłoś
                      </summary>
                      <div className="row">
                        {onReportItem && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Zgłosić niestosowną treść lub spam?'))
                                onReportItem(item, 'Niestosowna treść lub spam');
                            }}
                          >
                            Zgłoś naruszenie
                          </button>
                        )}
                        {item.userId && onBlockAuthor && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Zablokować użytkownika ' + author + '?'))
                                onBlockAuthor(author);
                            }}
                          >
                            Zablokuj autora
                          </button>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
      {mode === 'share' && <ListingShareDialog item={item} onClose={dismiss} />}
    </Modal>
  );
}
