// Runs before first paint so the page never flashes the wrong theme.
(() => {
	let savedTheme = null;
	try {
		savedTheme = localStorage.getItem('theme');
	} catch {
		// Storage can be blocked; the system preference still applies.
	}
	const systemTheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	document.documentElement.dataset.theme = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : systemTheme;
})();
