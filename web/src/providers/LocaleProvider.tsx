import { createContext, Fragment, useContext, useState, type ReactNode } from 'react';
import { useNuiEvent } from '../utils/useNuiEvent';

// Every string the NUI renders on its own — rent screen AND management panel.
// Keys map 1:1 to the "ui" block in locales/<code>.json. Tokens in {braces}
// are replaced at render time.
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
  // ── Management panel (admin /hoteladmin + owner /myhotel) ──
  mgmt_title: string;
  mgmt_subtitle_owner: string;
  mgmt_subtitle_admin: string;
  mgmt_close_title: string;
  mgmt_properties: string;
  mgmt_no_properties: string;
  mgmt_no_properties_sub: string;
  mgmt_rooms_count: string;
  mgmt_create_hotel: string;
  mgmt_select_hotel: string;
  mgmt_select_hotel_owner: string;
  mgmt_select_hotel_admin: string;
  picker_hud: string;
  picker_click: string;
  tab_details: string;
  tab_rooms: string;
  tab_elevators: string;
  btn_delete: string;
  btn_save: string;
  btn_save_changes: string;
  btn_no_changes: string;
  btn_create: string;
  btn_add: string;
  btn_confirm: string;
  btn_ok: string;
  btn_rename_title: string;
  btn_teleport_title: string;
  lbl_name: string;
  lbl_label: string;
  lbl_price: string;
  lbl_floor_num: string;
  lbl_room_num: string;
  confirm_delete_hotel_title: string;
  confirm_delete_hotel_msg: string;
  confirm_delete_room_title: string;
  confirm_delete_room_msg: string;
  confirm_delete_elev_title: string;
  confirm_delete_elev_msg: string;
  confirm_delete_stop_title: string;
  confirm_delete_stop_msg: string;
  sec_coordinates: string;
  sec_coordinates_sub: string;
  coord_entrance: string;
  coord_exit: string;
  btn_set_position: string;
  sec_description: string;
  sec_description_sub: string;
  lbl_hotel_desc: string;
  ph_hotel_desc: string;
  lbl_hotel_image: string;
  lbl_room_desc: string;
  ph_room_desc: string;
  lbl_room_image: string;
  sec_blip: string;
  sec_blip_sub: string;
  blip_show: string;
  lbl_sprite: string;
  lbl_color: string;
  lbl_scale: string;
  ph_blip_label: string;
  sec_ped: string;
  sec_ped_sub: string;
  ped_spawn: string;
  lbl_ped_model: string;
  ph_ped_model: string;
  ped_position: string;
  btn_set_ped_position: string;
  sec_pricing_interior: string;
  sec_interior: string;
  lbl_retail_price: string;
  lbl_interior_type: string;
  opt_none: string;
  opt_mlo: string;
  opt_ipl: string;
  sec_ownership: string;
  sec_ownership_sub: string;
  own_owned_by: string;
  own_unknown: string;
  own_clear: string;
  own_none: string;
  own_job_label: string;
  own_job_ph: string;
  own_job_help: string;
  own_assign_label: string;
  own_assign_ph: string;
  own_assign_btn: string;
  own_assign_need_job: string;
  own_assign_help: string;
  btn_add_room: string;
  rooms_total_across: string;
  rooms_empty_title: string;
  rooms_empty_sub: string;
  floor_title: string;
  rooms_count_badge: string;
  pip_storage: string;
  pip_clothing: string;
  pip_safe: string;
  pip_minibar: string;
  btn_add_elevator: string;
  elev_count: string;
  elev_empty_title: string;
  elev_empty_sub: string;
  elev_new_title: string;
  elev_default_name: string;
  elev_stops_count: string;
  elev_rename_title: string;
  elev_delete_title: string;
  stops_empty: string;
  btn_add_stop_full: string;
  stop_add_title: string;
  stop_add_label: string;
  stop_default_name: string;
  stop_rename_title: string;
  stop_move_title: string;
  create_hotel_sub: string;
  create_hotel_info: string;
  lbl_hotel_name: string;
  ph_hotel_name: string;
  create_hotel_blip: string;
  create_room_sub: string;
  create_room_info: string;
  room_default_label: string;
  edit_room_title: string;
  edit_room_sub: string;
  coord_not_set: string;
  coordf_storage_desc: string;
  coordf_clothing_desc: string;
  coordf_safe_desc: string;
  coordf_minibar_desc: string;
  sec_world_coords: string;
  coords_set_count: string;
  coords_pending: string;
  coords_help: string;
  sec_doors: string;
  doors_configured: string;
  doors_help: string;
  doors_none: string;
  door_model: string;
  door_hash: string;
  door_hash_at: string;
  door_kind_model: string;
  door_kind_hash: string;
  door_kind_captured: string;
  door_title_coords: string;
  door_title_prox: string;
  ph_door_model: string;
  btn_pick_ingame: string;
  btn_aiming: string;
  btn_pick: string;
  btn_picking: string;
  btn_pick_title: string;
  coord_pending_badge: string;
  coord_discard: string;
  coord_discard_title: string;
  coord_tp_pending: string;
  coord_tp_saved: string;
  key_e: string;
  key_backspace: string;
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
  mgmt_title: 'Hotel Management',
  mgmt_subtitle_owner: 'Owner Panel',
  mgmt_subtitle_admin: 'Admin Control',
  mgmt_close_title: 'Close (Esc)',
  mgmt_properties: 'Properties',
  mgmt_no_properties: 'No properties yet.',
  mgmt_no_properties_sub: 'Create one to get started.',
  mgmt_rooms_count: '{count} room(s)',
  mgmt_create_hotel: 'Create Hotel',
  mgmt_select_hotel: 'Select a hotel',
  mgmt_select_hotel_owner: 'Pick one of your hotels from the sidebar to manage its rooms.',
  mgmt_select_hotel_admin: 'Pick one from the sidebar to manage its rooms, or create a new hotel from scratch.',
  picker_hud: 'Aim at the prop and {click} to capture, {cancel} to cancel.',
  picker_click: 'Left Click',
  tab_details: 'Details',
  tab_rooms: 'Rooms',
  tab_elevators: 'Elevators',
  btn_delete: 'Delete',
  btn_save: 'Save',
  btn_save_changes: 'Save Changes',
  btn_no_changes: 'No changes',
  btn_create: 'Create',
  btn_add: 'Add',
  btn_confirm: 'Confirm',
  btn_ok: 'OK',
  btn_rename_title: 'Rename',
  btn_teleport_title: 'Teleport here',
  lbl_name: 'Name',
  lbl_label: 'Label',
  lbl_price: 'Price ($)',
  lbl_floor_num: 'Floor #',
  lbl_room_num: 'Room #',
  confirm_delete_hotel_title: 'Delete Hotel',
  confirm_delete_hotel_msg: 'Permanently delete "{hotel}" and all {count} room(s)? This cannot be undone.',
  confirm_delete_room_title: 'Delete Room',
  confirm_delete_room_msg: 'Permanently delete "{room}"? This cannot be undone.',
  confirm_delete_elev_title: 'Delete Elevator',
  confirm_delete_elev_msg: 'Delete "{name}" and all {count} stop(s)?',
  confirm_delete_stop_title: 'Delete Stop',
  confirm_delete_stop_msg: 'Remove "{stop}" from {elevator}?',
  sec_coordinates: 'Coordinates',
  sec_coordinates_sub: 'Where players enter the front desk and where they exit after checkout.',
  coord_entrance: 'Front Desk Entrance',
  coord_exit: 'Hotel Exit',
  btn_set_position: 'Set to my position',
  sec_description: 'Description',
  sec_description_sub: 'Player-facing copy for the lobby & rooms.',
  lbl_hotel_desc: 'Hotel description',
  ph_hotel_desc: 'Shown in the lobby UI',
  lbl_hotel_image: 'Hotel image URL',
  lbl_room_desc: 'Default room description',
  ph_room_desc: 'Shown in the room rental UI',
  lbl_room_image: 'Default room image URL',
  sec_blip: 'Map Blip',
  sec_blip_sub: 'Toggle, sprite, color, scale.',
  blip_show: 'Show map blip for this hotel',
  lbl_sprite: 'Sprite',
  lbl_color: 'Color',
  lbl_scale: 'Scale',
  ph_blip_label: 'Blip name on minimap',
  sec_ped: 'Front-Desk Ped',
  sec_ped_sub: 'The clerk standing at the front desk.',
  ped_spawn: 'Spawn a ped at the front desk',
  lbl_ped_model: 'Model name or hash',
  ph_ped_model: 'a_m_y_business_03 or 852849614',
  ped_position: 'Position: {coords} · heading {heading}',
  btn_set_ped_position: 'Set position to mine',
  sec_pricing_interior: 'Pricing & Interior',
  sec_interior: 'Interior',
  lbl_retail_price: 'Retail price (purchase cost for hotel ownership)',
  lbl_interior_type: 'Interior type',
  opt_none: '— None —',
  opt_mlo: 'MLO (always loaded)',
  opt_ipl: 'IPL (loaded per-room)',
  sec_ownership: 'Ownership',
  sec_ownership_sub: 'Lock the hotel to a job code, then assign or clear an owner.',
  own_owned_by: 'Owned by {name}',
  own_unknown: 'Unknown',
  own_clear: 'Clear ownership',
  own_none: 'No owner assigned. Set the job lock first, then assign or let a player buy it from the front desk.',
  own_job_label: 'Job lock (must exist in your framework)',
  own_job_ph: 'e.g. hotel_opium',
  own_job_help: "Anyone with this job at the boss grade (qb/qbox: {qb}, esx: {esx}) can manage rooms and elevators here. Rent income is paid into the job's society account.",
  own_assign_label: 'Assign owner directly (server ID)',
  own_assign_ph: 'e.g. 12',
  own_assign_btn: 'Assign',
  own_assign_need_job: 'Set a job lock first',
  own_assign_help: 'Skips the retail-price charge. Player must be online.',
  btn_add_room: 'Add Room',
  rooms_total_across: '{count} total across {floors} floor(s)',
  rooms_empty_title: 'No rooms yet.',
  rooms_empty_sub: "Stand at a room's outside door, then click Add Room.",
  floor_title: 'Floor {floor}',
  rooms_count_badge: '{count} rooms',
  pip_storage: 'Storage',
  pip_clothing: 'Clothing',
  pip_safe: 'Safe',
  pip_minibar: 'Minibar',
  btn_add_elevator: 'Add Elevator',
  elev_count: '{count} elevator(s)',
  elev_empty_title: 'No elevators yet.',
  elev_empty_sub: 'Click Add Elevator, then add stops at each floor while standing on them.',
  elev_new_title: 'New Elevator',
  elev_default_name: 'Elevator {n}',
  elev_stops_count: '{count} stops',
  elev_rename_title: 'Rename Elevator',
  elev_delete_title: 'Delete elevator',
  stops_empty: 'No stops yet — click "Add Stop" while standing on the floor.',
  btn_add_stop_full: 'Add Stop (uses your current position)',
  stop_add_title: 'Add Stop',
  stop_add_label: 'Stop label (uses your current position)',
  stop_default_name: 'Floor {n}',
  stop_rename_title: 'Rename Stop',
  stop_move_title: 'Move stop to my position',
  create_hotel_sub: 'Your current player position will be used as the entrance',
  create_hotel_info: 'Current position becomes the front-desk entrance and the post-checkout exit. Both can be re-set later from the Details tab.',
  lbl_hotel_name: 'Hotel Name',
  ph_hotel_name: 'Pink Cage Motel',
  create_hotel_blip: 'Add a map blip',
  create_room_sub: 'To "{hotel}" — current position is the entry door',
  create_room_info: "Stand outside the room's door before clicking Add Room — your current position becomes the entry coords. The interior spawn and other points can be set after.",
  room_default_label: 'Floor {floor} / Room {room}',
  edit_room_title: 'Edit "{room}"',
  edit_room_sub: 'Hotel {hotel}  ·  Room ID #{id}',
  coord_not_set: '— not set —',
  coordf_storage_desc: 'ox_inventory stash zone',
  coordf_clothing_desc: 'Wardrobe (illenium-appearance)',
  coordf_safe_desc: 'Separate stash zone',
  coordf_minibar_desc: 'Minibar interaction point',
  sec_world_coords: 'World Coordinates',
  coords_set_count: '{set} / {total} set',
  coords_pending: '· {count} pending',
  coords_help: 'Click {pick} to release the cursor and walk to the spot in-game, then press {key_e} to capture or {key_back} to cancel. Use {tp} to teleport to an existing coord for visual checks.',
  sec_doors: 'Doors',
  doors_configured: '{count} configured',
  doors_help: 'Door props that auto-lock when this room is rented. Add multiple for double-doors. Use the picker to capture by aiming at a door in-game.',
  doors_none: 'No doors configured.',
  door_model: 'Model: {value}',
  door_hash: 'Hash: {value}',
  door_hash_at: 'Hash: {hash}  @  {coords}',
  door_kind_model: 'Model name (proximity-located)',
  door_kind_hash: 'Hash (proximity-located)',
  door_kind_captured: 'Captured prop — exact coords',
  door_title_coords: 'Coords-based — handles double-doors reliably',
  door_title_prox: 'Proximity-located — picks closest match',
  ph_door_model: 'Door model name (e.g. v_ilev_hd_door)',
  btn_pick_ingame: 'Pick in-game',
  btn_aiming: 'Aiming…',
  btn_pick: 'Pick',
  btn_picking: 'Walk + press E…',
  btn_pick_title: 'Walk to position in-game, press E to capture',
  coord_pending_badge: 'Pending save',
  coord_discard: 'discard',
  coord_discard_title: 'Discard this pending pick',
  coord_tp_pending: 'Teleport to pending coord',
  coord_tp_saved: 'Teleport to saved coord',
  key_e: 'E',
  key_backspace: 'BACKSPACE',
};

/** Fill {token} placeholders: t(ui.confirm_for_amount, { label, total }). */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Like fmt(), but the replacements may be React nodes (styled spans, keycaps,
 *  icons). Splits the template on {token} markers and splices the nodes in,
 *  so translated sentences keep their inline highlights in any word order. */
export function fmtJsx(template: string, vars: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/g).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    if (!m) return part;
    return m[1] in vars ? <Fragment key={i}>{vars[m[1]]}</Fragment> : part;
  });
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
