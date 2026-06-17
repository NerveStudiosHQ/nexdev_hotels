import { createContext, useContext, useState, type ReactNode } from 'react';
import { useNuiEvent } from '../utils/useNuiEvent';

// Every string the rent screen renders on its own. Keys map 1:1 to the "ui"
// block in locales/<code>.json. Tokens in {braces} are replaced at render time.
export interface LocaleUi {
  rent_subtitle: string;
  stat_available: string;
  stat_occupied: string;
  price_from: string;
  price_label: string;
  btn_recovery: string;
  btn_recovery_title: string;
  btn_buy: string;
  buy_for_sale_title: string;
  confirm_buy_title: string;
  confirm_buy_msg: string;
  confirm_buy_label: string;
  banner_renting: string;
  banner_expires_in: string;
  btn_extend: string;
  btn_keys: string;
  btn_checkout: string;
  confirm_checkout_title: string;
  confirm_checkout_msg: string;
  floor_label: string;
  hide_occupied: string;
  footer_floor: string;
  footer_close: string;
  footer_click_rent: string;
  footer_limit_reached_one: string;
  footer_limit_reached: string;
  footer_rent_upto: string;
  empty_no_rooms_title: string;
  empty_no_rooms_sub: string;
  empty_no_match_title: string;
  empty_no_match_sub: string;
  tile_occupied: string;
  tile_yours: string;
  tile_basic: string;
  per_night: string;
  days_rent_title: string;
  days_extend_title: string;
  days_per_night_sub: string;
  days_extend_sub: string;
  days_question: string;
  days_per_night_row: string;
  days_count_row: string;
  days_new_expiry: string;
  days_expires: string;
  btn_cancel: string;
  btn_rent: string;
  confirm_for_amount: string;
  expiry_never: string;
  expiry_expired: string;
  keys_title: string;
  keys_player_id: string;
  keys_player_id_ph: string;
  keys_give: string;
  keys_active: string;
  keys_refresh: string;
  keys_loading: string;
  keys_none: string;
  keys_unknown_player: string;
  keys_online: string;
  keys_offline: string;
  keys_remove: string;
  keys_enter_valid_id: string;
  keys_give_failed: string;
  keys_given: string;
  keys_removed: string;
  keys_remove_failed: string;
  keys_load_failed: string;
}

// English baseline — shown until the Lua side pushes the configured locale, and
// the dev-browser default. The Lua loader already fills missing keys from English
// before sending, and we merge over this baseline again for belt-and-suspenders.
export const English: LocaleUi = {
  rent_subtitle: 'Front Desk · pick a room to rent',
  stat_available: 'Available',
  stat_occupied: 'Occupied',
  price_from: 'From',
  price_label: 'Price',
  btn_recovery: 'Recovery',
  btn_recovery_title: 'Recover items from past rentals',
  btn_buy: 'Buy ${price}',
  buy_for_sale_title: 'This hotel is for sale — locked to job "{job}"',
  confirm_buy_title: 'Purchase Hotel',
  confirm_buy_msg: "Buy {hotel} for ${price}? You'll be the owner and any boss-grade {job} employee will help manage rooms.",
  confirm_buy_label: 'Pay ${price}',
  banner_renting: "You're renting {room}.",
  banner_expires_in: 'Expires in',
  btn_extend: 'Extend',
  btn_keys: 'Keys',
  btn_checkout: 'Check Out',
  confirm_checkout_title: 'Check Out',
  confirm_checkout_msg: "Check out of {room}? You'll lose access to this room and the remaining time.",
  floor_label: 'Floor',
  hide_occupied: 'Hide occupied',
  footer_floor: 'floor',
  footer_close: 'close',
  footer_click_rent: 'Click any room to rent',
  footer_limit_reached_one: 'You already have a room here',
  footer_limit_reached: 'Room limit reached ({count}/{max})',
  footer_rent_upto: 'Click a room to rent · up to {max} here ({count}/{max})',
  empty_no_rooms_title: 'No rooms available',
  empty_no_rooms_sub: "This hotel hasn't been set up yet.",
  empty_no_match_title: 'No matches',
  empty_no_match_sub: "Try unchecking 'Hide occupied' or pick another floor.",
  tile_occupied: 'Occupied',
  tile_yours: 'Yours',
  tile_basic: 'basic',
  per_night: '/night',
  days_rent_title: 'Rent {room}',
  days_extend_title: 'Extend {room}',
  days_per_night_sub: '${price} per night',
  days_extend_sub: '${price} per night · current expiry {expiry}',
  days_question: 'How many days?',
  days_per_night_row: 'Per night',
  days_count_row: '× {days} day(s)',
  days_new_expiry: 'New expiry',
  days_expires: 'Expires',
  btn_cancel: 'Cancel',
  btn_rent: 'Rent',
  confirm_for_amount: '{label} for ${total}',
  expiry_never: 'never',
  expiry_expired: 'expired',
  keys_title: 'Room Keys',
  keys_player_id: 'Player ID',
  keys_player_id_ph: 'Server ID',
  keys_give: 'Give',
  keys_active: 'Active Keys',
  keys_refresh: 'Refresh',
  keys_loading: 'Loading keys...',
  keys_none: 'No one else has a key to this room.',
  keys_unknown_player: 'Unknown Player',
  keys_online: 'Online',
  keys_offline: 'Offline',
  keys_remove: 'Remove',
  keys_enter_valid_id: 'Enter a valid player ID.',
  keys_give_failed: 'Could not give that key.',
  keys_given: 'Room key given.',
  keys_removed: 'Room key removed.',
  keys_remove_failed: 'Could not remove that key.',
  keys_load_failed: 'Could not load room keys.',
};

/** Fill {token} placeholders: t(ui.confirm_for_amount, { label, total }). */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

interface LocaleValue {
  ui: LocaleUi;
  language: string;
}

const LocaleCtx = createContext<LocaleValue>({ ui: English, language: 'English' });

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LocaleValue>({ ui: English, language: 'English' });

  useNuiEvent<{ language?: string; ui?: Partial<LocaleUi> }>('setLocale', (data) => {
    setState({
      language: data?.language ?? 'English',
      ui: { ...English, ...(data?.ui ?? {}) },
    });
  });

  return <LocaleCtx.Provider value={state}>{children}</LocaleCtx.Provider>;
}

export const useLocales = () => useContext(LocaleCtx);
