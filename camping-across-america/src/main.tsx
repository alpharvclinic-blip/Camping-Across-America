import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';
import App from './App';

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');

createRoot(container).render(<App />);
