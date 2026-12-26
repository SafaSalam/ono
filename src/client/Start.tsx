import { type FormEvent, useState } from 'react';
import { cleanCode, MAX_NAME } from '../shared/protocol.ts';
import bowl from './assets/bowl.svg';
import mug from './assets/mug.svg';
import { Card } from './Card.tsx';
import { codeInAddress, type Connection, savedName } from './connection.ts';

export function Start({ connection, problem, busy }: { connection: Connection; problem: string | null; busy: boolean }) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(() => cleanCode(codeInAddress()));
  const invited = cleanCode(codeInAddress()).length === 4;

  const enter = (go: (name: string) => void) => {
    if (!name.trim()) return connection.complain('Enter your name first.');
    go(name.trim());
  };
  const join = (event: FormEvent) => {
    event.preventDefault();
    enter((who) => {
      if (code.length !== 4) return connection.complain('A table code has 4 letters. Check it and try again.');
      connection.join(who, code);
    });
  };

  return (
    <main className="screen tabletop">
      <img className="prop start-bowl" src={bowl} alt="" />
      <img className="prop start-mug" src={mug} alt="" />
      <h1 className="logo" aria-label="Ono">
        <Card c="R" v="O" /><Card c="Y" v="N" /><Card c="G" v="O" />
      </h1>
      <form className="pad start-form" onSubmit={join}>
        <label>Your name
          <input value={name} maxLength={MAX_NAME} autoComplete="nickname" autoFocus={!name}
            onChange={(e) => { setName(e.target.value); connection.complain(null); }} />
        </label>
        <div className="ways">
          <div className="join">
            <label>Table code
              <input value={code} placeholder="4 letters" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                onChange={(e) => { setCode(cleanCode(e.target.value)); connection.complain(null); }} />
            </label>
            <button className={`button ${invited ? 'ink' : 'line'}`} disabled={busy}>Join</button>
          </div>
          <button type="button" className={`button ${invited ? 'line' : 'ink'}`} disabled={busy}
            onClick={() => enter((who) => connection.create(who))}>Open a table</button>
        </div>
        {problem && <p role="alert">{problem}</p>}
      </form>
    </main>
  );
}
