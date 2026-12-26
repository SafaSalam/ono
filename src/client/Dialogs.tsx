import { type ReactNode, useEffect, useRef } from 'react';
import type { Color } from '../shared/cards.ts';
import { Card, CardBack } from './Card.tsx';

function Dialog({ title, className, onClose, children }: {
  title: string; className?: string; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={className} aria-labelledby="dialog-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

const PICKS: [Color, string][] = [['R', 'Red'], ['Y', 'Yellow'], ['G', 'Green'], ['B', 'Blue']];

export function PickColor({ onPick, onClose }: { onPick: (color: Color) => void; onClose: () => void }) {
  return (
    <Dialog title="Pick the new colour" className="pick" onClose={onClose}>
      <div className="swatches">
        {PICKS.map(([color, name]) => (
          <button key={color} type="button" className={`face-${color}`} onClick={() => onPick(color)}>{name}</button>
        ))}
      </div>
      <button type="button" className="button line" onClick={onClose}>Keep the card</button>
    </Dialog>
  );
}

export function ConfirmLeave({ onLeave, onClose }: { onLeave: () => void; onClose: () => void }) {
  return (
    <Dialog title="Leave this game?" className="pick" onClose={onClose}>
      <p>Your cards go back in the pile and you can't rejoin until the next game.</p>
      <div className="buttons">
        <button type="button" className="button ink" onClick={onClose}>Keep playing</button>
        <button type="button" className="button line" onClick={onLeave}>Leave</button>
      </div>
    </Dialog>
  );
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" className="rules" onClose={onClose}>
      <p>Everyone starts with 7 cards. Take turns around the table. Play a card that matches the top card by colour, number or symbol. First to run out of cards wins.</p>
      <ul>
        <li><Card c="R" v="skip" /><span><strong>Skip</strong>The next player misses a turn.</span></li>
        <li><Card c="B" v="rev" /><span><strong>Reverse</strong>Play goes the other way round. With two players, you go again.</span></li>
        <li><Card c="G" v="draw2" /><span><strong>Draw two</strong>The next player picks up 2 cards.</span></li>
        <li><Card c="W" v="wild" /><span><strong>Wild</strong>Play it any time and pick the new colour.</span></li>
        <li><Card c="W" v="wildD4" /><span><strong>Wild draw four</strong>Pick the colour. The next player picks up 4 cards.</span></li>
        <li><CardBack /><span><strong>No match?</strong>Draw one card. Still stuck? Pass your turn.</span></li>
      </ul>
      <p><strong>Say ONO before you play your second-last card.</strong> Forget, and you pick up 2 cards.</p>
      <p className="timing"><strong>You have 30 seconds a turn.</strong> Run out, and you draw a card and pass.</p>
      <button type="button" className="button ink" onClick={onClose}>Got it</button>
    </Dialog>
  );
}
