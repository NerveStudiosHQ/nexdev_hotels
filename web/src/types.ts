export interface Vec3 { x: number; y: number; z: number }
export interface Coords extends Vec3 { heading?: number }

export interface Blip {
  sprite: number;
  color: number;
  scale: number;
  label: string;
}

export interface Ped {
  hash: number | string;
  x: number; y: number; z: number;
  heading: number;
}

export interface Room {
  id: number;
  label: string;
  price: number;
  unlock_price: number;
  floor_number: number;
  room_number: number;
  range: number;
  door_object?: string | string[] | null;
  entry: Coords;
  interior?: Coords | null;
  storage?: Vec3 | null;
  clothing?: Vec3 | null;
  safe?: Vec3 | null;
  minibar?: Vec3 | null;
}

export interface ElevatorStop {
  id: number;
  label: string;
  sort_order: number;
  coords: Coords;
}

export interface Elevator {
  id: number;
  name: string;
  stops: ElevatorStop[];
}

export interface Hotel {
  id: number;
  name: string;
  description?: string | null;
  image?: string | null;
  room_description?: string | null;
  room_image?: string | null;
  blip?: Blip | null;
  ped?: Ped | null;
  retail_price: number;
  interior_type?: 'ipl' | 'mlo' | null;
  interior_loading?: any;
  owner_identifier?: string | null;
  owner_name?: string | null;
  job_name?: string | null;
  purchased_at?: string | null;
  entrance: Coords;
  exit: Coords;
  rooms: Room[];
  elevators: Elevator[];
}

/** Which panel mode the NUI is currently in. */
export type PanelMode = 'admin' | 'owner';

/** One room a player currently rents (used by the rent screen). */
export interface RentalEntry {
  hotelId: number;
  roomId: number;
  expiresAt?: number | null;
}
