import { useMemo, useState } from 'react';
import type { Hotel } from '../types';
import { Modal } from './Modal';
import { FiMapPin } from 'react-icons/fi';
import { useLocales, fmt } from '../providers/LocaleProvider';

interface Props {
  hotel: Hotel;
  onClose: () => void;
  onCreate: (payload: {
    label: string;
    price: number;
    floor_number: number;
    room_number: number;
  }) => Promise<void>;
}

export function CreateRoomModal({ hotel, onClose, onCreate }: Props) {
  const { ui } = useLocales();
  const nextRoomNumber = useMemo(() => {
    const f1 = hotel.rooms.filter((r) => r.floor_number === 1);
    return (f1[f1.length - 1]?.room_number ?? 0) + 1;
  }, [hotel]);

  const [label, setLabel] = useState(fmt(ui.room_default_label, { floor: 1, room: nextRoomNumber }));
  const [price, setPrice] = useState(250);
  const [floor, setFloor] = useState(1);
  const [room, setRoom] = useState(nextRoomNumber);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!label.trim() || busy) return;
    setBusy(true);
    await onCreate({
      label: label.trim(),
      price,
      floor_number: floor,
      room_number: room,
    });
  };

  return (
    <Modal
      title={ui.btn_add_room}
      subtitle={fmt(ui.create_room_sub, { hotel: hotel.name })}
      onClose={onClose}
    >
      <div className="rounded-nex bg-nex-accent-dim border border-nex-accent/25 p-3 mb-5 flex items-start gap-2.5">
        <FiMapPin className="w-3.5 h-3.5 text-nex-accent-soft mt-0.5 flex-shrink-0" />
        <p className="text-[11px] text-nex-subtle leading-relaxed">
          {ui.create_room_info}
        </p>
      </div>

      <label className="nex-label">{ui.lbl_label}</label>
      <input
        value={label} onChange={(e) => setLabel(e.target.value)} className="nex-input mb-4"
      />

      <div className="grid grid-cols-3 gap-3 mb-5">
        <div>
          <label className="nex-label">{ui.lbl_floor_num}</label>
          <input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} className="nex-input tabular-nums" />
        </div>
        <div>
          <label className="nex-label">{ui.lbl_room_num}</label>
          <input type="number" value={room} onChange={(e) => setRoom(+e.target.value)} className="nex-input tabular-nums" />
        </div>
        <div>
          <label className="nex-label">{ui.lbl_price}</label>
          <input type="number" value={price} onChange={(e) => setPrice(+e.target.value)} className="nex-input tabular-nums" />
        </div>
      </div>

      <div className="flex justify-end gap-2 -mx-5 px-5 pt-4 border-t border-nex-border">
        <button className="nex-btn" onClick={onClose}>{ui.btn_cancel}</button>
        <button className="nex-btn-primary" disabled={!label.trim() || busy} onClick={submit}>
          {ui.btn_add_room}
        </button>
      </div>
    </Modal>
  );
}
