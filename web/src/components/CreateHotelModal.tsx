import { useState } from 'react';
import { Modal } from './Modal';
import { FiMapPin } from 'react-icons/fi';

interface Props {
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    blip?: { sprite: number; color: number; scale: number } | null;
  }) => Promise<void>;
}

export function CreateHotelModal({ onClose, onCreate }: Props) {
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
      title="Create Hotel"
      subtitle="Your current player position will be used as the entrance"
      onClose={onClose}
    >
      <div className="rounded-nex bg-nex-accent-dim border border-nex-accent/25 p-3 mb-5 flex items-start gap-2.5">
        <FiMapPin className="w-3.5 h-3.5 text-nex-accent-soft mt-0.5 flex-shrink-0" />
        <p className="text-[11px] text-nex-subtle leading-relaxed">
          Current position becomes the front-desk entrance and the post-checkout exit.
          Both can be re-set later from the Details tab.
        </p>
      </div>

      <label className="nex-label">Hotel Name</label>
      <input
        autoFocus value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="Pink Cage Motel"
        className="nex-input mb-5"
      />

      <label className="flex items-center gap-2.5 mb-3 cursor-pointer">
        <input type="checkbox" checked={withBlip} onChange={(e) => setWithBlip(e.target.checked)} />
        <span className="text-[12px] text-nex-text">Add a map blip</span>
      </label>

      {withBlip && (
        <div className="grid grid-cols-2 gap-3 mb-5 pl-6 animate-fade-in">
          <div>
            <label className="nex-label">Sprite</label>
            <input type="number" value={sprite} onChange={(e) => setSprite(+e.target.value)} className="nex-input" />
          </div>
          <div>
            <label className="nex-label">Color</label>
            <input type="number" value={color} onChange={(e) => setColor(+e.target.value)} className="nex-input" />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1 border-t border-nex-border -mx-5 px-5 pt-4 mt-1">
        <button className="nex-btn" onClick={onClose}>Cancel</button>
        <button className="nex-btn-primary" disabled={!name.trim() || busy} onClick={submit}>
          Create Hotel
        </button>
      </div>
    </Modal>
  );
}
