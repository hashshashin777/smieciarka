import type { GlobalSettings } from './globalSettings';
export function listingProblem(
  type: string,
  title: string,
  description: string,
  sizes: number[],
  cfg: GlobalSettings,
) {
  if (title.trim().length > cfg.titleLimit || description.trim().length > cfg.descriptionLimit)
    return 'Skróć tytuł lub opis zgodnie z bieżącym limitem.';
  if ((type === 'oddam' ? cfg.giveawayPhoto : cfg.streetPhoto) && !sizes.length)
    return 'Dodaj co najmniej jedno zdjęcie.';
  if (sizes.length > cfg.photoCount) return 'Możesz dodać do ' + cfg.photoCount + ' zdjęć.';
  if (sizes.some((n) => !Number.isFinite(n) || n <= 0 || n > cfg.photoMB * 1048576))
    return 'Każde zdjęcie może mieć do ' + cfg.photoMB + ' MB.';
  return '';
}
export function renewalProblem(
  action: 'extend' | 'restore',
  count: number,
  end: number,
  now: number,
  cfg: { maxExtensions?: number; restoreDays?: number },
) {
  if (action === 'extend' && count >= (cfg.maxExtensions ?? 3))
    return 'Wykorzystano limit przedłużeń tego ogłoszenia.';
  if (action === 'restore' && now - end > (cfg.restoreDays ?? 7) * 86400000)
    return 'Minął czas na przywrócenie. Dodaj nowe ogłoszenie.';
  return '';
}
