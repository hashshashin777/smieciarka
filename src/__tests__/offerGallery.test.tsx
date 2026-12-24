import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { OfferGallery } from '../components/OfferGallery';
import type { PostItem } from '../types';

jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));

function preview(photos: string[], onEnlarge = jest.fn(), enlarged = false) {
  return (
    <OfferGallery
      item={{ title: 'Fotel', type: 'oddam', photos } as PostItem}
      location="Przybliżony obszar odbioru"
      saved={false}
      onShare={jest.fn()}
      onClose={jest.fn()}
      onEnlarge={onEnlarge}
      enlarged={enlarged}
    />
  );
}

test('no empty gallery navigation with zero or one photo', async () => {
  const root = createRoot();
  try {
    await act(async () => root.render(preview([])));
    expect(root.container.queryAll(n => n.props.className === 'image')[0].props.disabled).toBe(true);
    expect(root.container.queryAll(n => n.props.className === 'thumb')).toHaveLength(0);
    const open = jest.fn();
    await act(async () => root.render(preview(['chair.jpg'], open)));
    expect(root.container.queryAll(n => n.props.className === 'thumb')).toHaveLength(0);
    await act(async () => root.container.queryAll(n => n.props.className === 'image')[0].props.onClick());
    expect(open).toHaveBeenCalledWith(true);
  } finally {
    await act(async () => root.unmount());
  }
});

test('the overlay follows the current photo, arrows wrap and unavailable shots can be skipped', async () => {
  const root = createRoot();
  const shots = ['first.jpg', 'second.jpg', 'third.jpg'];
  const control = (label: string) => root.container.queryAll(n => n.props['aria-label'] === label).at(-1)!;
  const click = async (label: string) => act(async () => { control(label).props.onClick(); });
  const selected = () => root.container.queryAll(n => n.type === 'img' && n.props.alt === 'Fotel');
  try {
    await act(async () => root.render(preview(shots)));
    await click('Zdjęcie 3');
    expect(selected()[0].props.src).toBe(shots[2]);
    await act(async () => root.render(preview(shots, jest.fn(), true)));
    expect(selected().map(n => n.props.src)).toEqual([shots[2], shots[2]]);
    await click('Następne zdjęcie');
    expect(selected().map(n => n.props.src)).toEqual([shots[0], shots[0]]);
    await act(async () => { selected()[0].props.onError(); });
    expect(selected()).toHaveLength(0);
    await click('Poprzednie zdjęcie');
    expect(selected()[0].props.src).toBe(shots[2]);
  } finally {
    await act(async () => root.unmount());
  }
});
