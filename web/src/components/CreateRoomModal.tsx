import { useMemo, useState } from 'react';
import type { Hotel } from '../types';
import { Modal } from './Modal';
import { Row } from './ui';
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
      <div className="rounded-nexdev bg-nexdev-card border border-nexdev-border-light p-3.5 mb-5 flex items-start gap-2.5">
        <FiMapPin className="w-4 h-4 text-white mt-0.5 flex-shrink-0" />
        <p className="text-[13px] text-nexdev-subtle leading-relaxed">
          {ui.create_room_info}
        </p>
      </div>

      <div className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card mb-5">
        <div className="divide-y divide-nexdev-border">
          <Row label={ui.lbl_label}>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className="nexdev-input w-[240px]" />
          </Row>
          <Row label={ui.lbl_floor_num}>
            <input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} className="nexdev-input w-[120px] text-center tabular-nums" />
          </Row>
          <Row label={ui.lbl_room_num}>
            <input type="number" value={room} onChange={(e) => setRoom(+e.target.value)} className="nexdev-input w-[120px] text-center tabular-nums" />
          </Row>
          <Row label={ui.lbl_price}>
            <input type="number" value={price} onChange={(e) => setPrice(+e.target.value)} className="nexdev-input w-[120px] text-center tabular-nums" />
          </Row>
        </div>
      </div>

      <div className="flex justify-end gap-2 -mx-5 -mb-5 px-5 py-3.5 border-t border-nexdev-border bg-nexdev-bg">
        <button className="nexdev-btn" onClick={onClose}>{ui.btn_cancel}</button>
        <button className="nexdev-btn-primary" disabled={!label.trim() || busy} onClick={submit}>
          {ui.btn_add_room}
        </button>
      </div>
    </Modal>
  );
}
