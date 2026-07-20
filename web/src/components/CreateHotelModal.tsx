import { useState } from 'react';
import { Modal } from './Modal';
import { Row, Toggle } from './ui';
import { FiMapPin } from 'react-icons/fi';
import { useLocales } from '../providers/LocaleProvider';

interface Props {
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    blip?: { sprite: number; color: number; scale: number } | null;
  }) => Promise<void>;
}

export function CreateHotelModal({ onClose, onCreate }: Props) {
  const { ui } = useLocales();
  const [name, setName] = useState('');
  const [withBlip, setWithBlip] = useState(true);
  const [sprite, setSprite] = useState(475);
  const [color, setColor] = useState(13);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    await onCreate({
      name: name.trim(),
      blip: withBlip ? { sprite, color, scale: 0.9 } : null,
    });
  };

  return (
    <Modal
      title={ui.mgmt_create_hotel}
      subtitle={ui.create_hotel_sub}
      onClose={onClose}
    >
      <div className="rounded-nex bg-nex-card border border-nex-border-light p-3.5 mb-5 flex items-start gap-2.5">
        <FiMapPin className="w-4 h-4 text-white mt-0.5 flex-shrink-0" />
        <p className="text-[13px] text-nex-subtle leading-relaxed">
          {ui.create_hotel_info}
        </p>
      </div>

      <div className="rounded-nex border border-nex-border-light bg-nex-card mb-5">
        <div className="divide-y divide-nex-border">
          <Row label={ui.lbl_hotel_name}>
            <input
              autoFocus value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder={ui.ph_hotel_name}
              className="nex-input w-[240px]"
            />
          </Row>
          <Row label={ui.create_hotel_blip}>
            <Toggle value={withBlip} onChange={setWithBlip} />
          </Row>
          {withBlip && (
            <>
              <Row label={ui.lbl_sprite}>
                <input type="number" value={sprite} onChange={(e) => setSprite(+e.target.value)} className="nex-input w-[120px] text-center tabular-nums" />
              </Row>
              <Row label={ui.lbl_color}>
                <input type="number" value={color} onChange={(e) => setColor(+e.target.value)} className="nex-input w-[120px] text-center tabular-nums" />
              </Row>
            </>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2 -mx-5 -mb-5 px-5 py-3.5 border-t border-nex-border bg-nex-bg">
        <button className="nex-btn" onClick={onClose}>{ui.btn_cancel}</button>
        <button className="nex-btn-primary" disabled={!name.trim() || busy} onClick={submit}>
          {ui.mgmt_create_hotel}
        </button>
      </div>
    </Modal>
  );
}
