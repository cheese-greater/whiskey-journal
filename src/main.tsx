import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';

import { App } from './App';

import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/400-italic.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/big-shoulders-stencil/700.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		{/* Transitions would let the address lag behind typing, and the list search box reads from the address. */}
		<BrowserRouter useTransitions={false}>
			<App />
		</BrowserRouter>
	</StrictMode>
);
