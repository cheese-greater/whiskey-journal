import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';

import type { SessionInfo, Theme } from '../shared/types';
import { errorMessage, request, useTitle } from './api';
import { BUILD, COMMIT_ADDRESS } from './build';
import { Icon, type IconName } from './components/Icon';
import { SeasonMark } from './components/SeasonMark';
import { JoinPage, SettingsPage, SetupPage, SignInPage } from './pages/AccountPages';
import { AddPage } from './pages/AddPage';
import { AdminPage } from './pages/AdminPage';
import { BottlePage } from './pages/BottlePage';
import { HomePage } from './pages/HomePage';
import { ListPage } from './pages/ListPage';
import { currentSeason, GREETINGS } from './seasons';
import { SessionContext, useSession } from './session';

function applyTheme(theme: Theme) {
	document.documentElement.dataset.theme = theme;
	try {
		// The device keeps a copy so public/theme.js can use it before the account loads.
		localStorage.setItem('theme', theme);
	} catch {
		// Storage can be blocked; the choice then lasts until the page closes.
	}
}

function ThemeToggle() {
	const { user } = useSession();
	const savedTheme = user?.theme;
	const [theme, setTheme] = useState(document.documentElement.dataset.theme);
	useEffect(() => {
		if (!savedTheme) return;
		applyTheme(savedTheme);
		setTheme(savedTheme);
	}, [savedTheme]);
	const toggle = () => {
		const nextTheme = theme === 'dark' ? 'light' : 'dark';
		applyTheme(nextTheme);
		setTheme(nextTheme);
		// The switch has already worked on this device, so a failed save is not worth interrupting anyone for.
		if (user) request('PUT', '/account/theme', { theme: nextTheme }).catch(() => undefined);
	};
	return (
		<button
			aria-checked={theme === 'dark'}
			aria-label='Dark mode'
			className='theme-switch'
			onClick={toggle}
			role='switch'
			type='button'
		>
			<svg aria-hidden='true' className='sun' viewBox='0 0 24 24'>
				<circle cx='12' cy='12' r='4.5' />
				<path d='M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1' />
			</svg>
			<svg aria-hidden='true' className='moon' viewBox='0 0 24 24'>
				<path d='M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11z' />
			</svg>
		</button>
	);
}

interface NavIconProps {
	count?: number;
	icon: IconName;
	label: string;
	to: string;
}

function NavIcon({ count = 0, icon, label, to }: NavIconProps) {
	return (
		<NavLink aria-label={count ? `${label}, ${count} waiting for review` : label} end title={label} to={to}>
			<Icon name={icon} />
			{count > 0 && <span className='count-badge'>{count}</span>}
		</NavLink>
	);
}

function Header() {
	const { reviewCount, refresh, user } = useSession();
	const navigate = useNavigate();
	const season = currentSeason();
	const signOut = async () => {
		await request('DELETE', '/session').catch(() => undefined);
		await refresh();
		navigate('/');
	};
	return (
		<header className='site-header' data-season={season}>
			<div className='site-header-inner'>
				<div className='wordmark'>
					<Link to='/'>Whiskey Journal</Link>
					{season && <SeasonMark season={season} />}
				</div>
				<nav aria-label='Main'>
					<NavIcon icon='home' label='Home' to='/' />
					{user && (
						<>
							<NavIcon icon='list' label='My list' to={`/list/${user.username}`} />
							<NavIcon icon='add' label='Add a bottle' to='/add' />
						</>
					)}
					{user?.isAdmin && <NavIcon count={reviewCount} icon='admin' label='Admin' to='/admin' />}
					{user && <NavIcon icon='account' label='Account' to='/settings' />}
					{user ? (
						<button aria-label='Sign out' onClick={signOut} title='Sign out' type='button'>
							<Icon name='signOut' />
						</button>
					) : (
						<NavIcon icon='signIn' label='Sign in' to='/sign-in' />
					)}
				</nav>
				<ThemeToggle />
			</div>
		</header>
	);
}

function Guard({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
	const { user } = useSession();
	const { pathname, search } = useLocation();
	// The sign-in page sends people back to where they were headed.
	if (!user) return <Navigate replace state={{ from: pathname + search }} to='/sign-in' />;
	if (adminOnly && !user.isAdmin) return <Navigate replace to='/' />;
	return children;
}

function ReaderGuard({ children }: { children: ReactNode }) {
	const { needsSetup, publicViewing, user } = useSession();
	if (needsSetup) return <Navigate replace to='/setup' />;
	return publicViewing || user ? children : <Navigate replace to='/sign-in' />;
}

function NotFoundPage() {
	useTitle('Not found');
	return (
		<main className='narrow'>
			<h1>Nothing in this spot</h1>
			<p>
				That page does not exist. <Link to='/'>See everyone's shelves</Link>
			</p>
		</main>
	);
}

export function App() {
	const [session, setSession] = useState<SessionInfo | null>(null);
	const [error, setError] = useState('');
	const refresh = useCallback(async () => {
		try {
			setSession(await request<SessionInfo>('GET', '/session'));
			setError('');
		} catch (caught) {
			setError(errorMessage(caught));
		}
	}, []);
	useEffect(() => {
		refresh();
	}, [refresh]);
	const season = currentSeason();
	const value = useMemo(() => session && { ...session, refresh }, [session, refresh]);
	if (!value) {
		return (
			<main className='narrow'>
				{error ? (
					<>
						<p role='alert'>{error}</p>
						<button className='button' onClick={refresh} type='button'>
							Try again
						</button>
					</>
				) : (
					<p>Loading...</p>
				)}
			</main>
		);
	}
	return (
		<SessionContext value={value}>
			<Header />
			<Routes>
				<Route element={<ReaderGuard children={<HomePage />} />} path='/' />
				<Route element={<Guard children={<ListPage />} />} path='/list/:username' />
				<Route element={<Guard children={<BottlePage />} />} path='/bottle/:id' />
				<Route element={<Guard children={<AddPage />} />} path='/add' />
				<Route element={<Guard children={<SettingsPage />} />} path='/settings' />
				<Route element={<Guard adminOnly children={<AdminPage />} />} path='/admin' />
				<Route element={<SignInPage />} path='/sign-in' />
				<Route element={<JoinPage />} path='/join/:token' />
				<Route element={<SetupPage />} path='/setup' />
				<Route element={<NotFoundPage />} path='*' />
			</Routes>
			<footer className='site-footer'>
				{season && <p className='greeting'>{GREETINGS[season]}</p>}
				<div className='footer-line'>
					<p>
						Catalog data from <a href='https://thedramlog.com/developers'>DramLog</a>, used under{' '}
						<a href='https://creativecommons.org/licenses/by/4.0/'>CC BY 4.0</a>.
					</p>
					<p className='build'>
						Updated {BUILD.date} · <a href={COMMIT_ADDRESS}>{BUILD.commit}</a>
						{BUILD.hasUncommittedChanges && '+'}
					</p>
				</div>
			</footer>
		</SessionContext>
	);
}
