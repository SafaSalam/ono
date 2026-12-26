import type { ClientMessage, ServerMessage, View } from '../shared/protocol.ts';

interface Session {
  code: string;
  name: string;
  token: string;
}

export interface State {
  status: 'idle' | 'entering' | 'open' | 'lost';
  view: View | null;
  /** The last problem to show, cleared by the next move. */
  problem: string | null;
}

// Kept per tab, so two tabs can be two players while a refresh keeps your seat.
const SESSION = 'ono.session';
const NAME = 'ono.name';

function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION) ?? 'null');
  } catch {
    return null;
  }
}

export const savedName = (): string => localStorage.getItem(NAME) ?? '';
export const codeInAddress = (): string => new URLSearchParams(location.search).get('table') ?? '';
export const inviteLink = (code: string): string => `${location.origin}/?table=${code}`;

/** Keeps this page connected to its table, and comes back by itself after a dropout. */
export class Connection {
  private state: State = { status: 'idle', view: null, problem: null };
  private readonly listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private name = '';
  private retry: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;

  constructor() {
    const session = readSession();
    const wanted = codeInAddress().toUpperCase();
    if (session && (!wanted || wanted === session.code)) this.resume(session, 'entering');
    const wake = () => {
      const last = readSession();
      if (this.state.status === 'lost' && last && document.visibilityState === 'visible') this.resume(last, 'lost');
    };
    addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = (): State => this.state;

  create(name: string): void {
    this.enter(name, { t: 'create', name });
  }

  join(name: string, code: string): void {
    this.enter(name, { t: 'join', name, code });
  }

  send(message: ClientMessage): void {
    if (this.state.problem) this.set({ problem: null });
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  complain(problem: string | null): void {
    this.set({ problem });
  }

  leave(): void {
    this.send({ t: 'leave' });
    this.reset(null);
  }

  private set(change: Partial<State>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private enter(name: string, message: ClientMessage): void {
    this.name = name;
    localStorage.setItem(NAME, name);
    sessionStorage.removeItem(SESSION);
    this.set({ status: 'entering', problem: null });
    this.connect(message);
  }

  private resume(session: Session, status: State['status']): void {
    this.name = session.name;
    this.set({ status });
    this.connect({ t: 'join', ...session });
  }

  private connect(first: ClientMessage): void {
    clearTimeout(this.retry);
    const old = this.ws;
    this.ws = null;
    old?.close();
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify(first));
    ws.onmessage = (event) => {
      if (ws === this.ws) this.receive(JSON.parse(event.data) as ServerMessage);
    };
    ws.onclose = () => {
      if (ws === this.ws) this.dropped();
    };
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case 'joined': {
        const { code, token } = message;
        this.attempts = 0;
        sessionStorage.setItem(SESSION, JSON.stringify({ code, token, name: this.name }));
        history.replaceState(null, '', `/?table=${code}`);
        return;
      }
      case 'state':
        return this.set({ status: 'open', view: message.view });
      case 'error':
        if (this.state.status === 'open') return this.set({ problem: message.message });
        return this.reset(message.message);
      case 'closed':
        return this.reset(message.message);
    }
  }

  private dropped(): void {
    const session = readSession();
    if (!session) return this.reset('Could not reach the server. Check your connection and try again.');
    this.set({ status: this.state.view ? 'lost' : 'entering' });
    const wait = Math.min(5000, 500 * 2 ** this.attempts++);
    this.retry = setTimeout(() => this.resume(session, this.state.status), wait);
  }

  private reset(problem: string | null): void {
    clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    sessionStorage.removeItem(SESSION);
    if (!problem) history.replaceState(null, '', '/');
    this.set({ status: 'idle', view: null, problem });
  }
}
