import '@fontsource/bagel-fat-one/latin.css';
import '@fontsource/patrick-hand/latin.css';
import '@fontsource-variable/onest/index.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Connection } from './connection.ts';

createRoot(document.getElementById('root')!).render(<App connection={new Connection()} />);
