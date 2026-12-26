import { type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';

import type { InviteInfo } from '../../shared/types';
import { request, useAction, useLoad, useTitle } from '../api';
import { Field } from '../components/Fields';
import { derivePasswordKey } from '../password';
import { useSession } from '../session';

const MINIMUM_PASSWORD = 10;

interface AccountFormProps {
	children: ReactNode;
	onSubmit: (form: FormData) => Promise<unknown>;
	submitLabel: string;
}

function AccountForm({ children, onSubmit, submitLabel }: AccountFormProps) {
	const { error, isBusy, run } = useAction();
	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		run(() => onSubmit(form));
	};
	return (
		<form onSubmit={handleSubmit}>
			{children}
			{error && <p role='alert'>{error}</p>}
			<button className='button' disabled={isBusy} type='submit'>
				{isBusy ? 'One moment...' : submitLabel}
			</button>
		</form>
	);
}

function NewPasswordField({ label }: { label: string }) {
	return (
		<Field
			autoComplete='new-password'
			hint={`At least ${MINIMUM_PASSWORD} characters.`}
			label={label}
			minLength={MINIMUM_PASSWORD}
			name='password'
			required
			type='password'
		/>
	);
}

function DisplayNameField({ defaultValue }: { defaultValue?: string }) {
	return (
		<Field
			defaultValue={defaultValue}
			hint='The title of your list, such as "Sam" or "Bourbon Sam". You can change it anytime.'
			label='Display name'
			maxLength={40}
			name='shelfTitle'
			required
		/>
	);
}

// Tells password managers which account a new password belongs to.
function AccountHint({ username }: { username: string }) {
	return (
		<input
			aria-hidden
			autoComplete='username'
			className='visually-hidden'
			name='username'
			readOnly
			tabIndex={-1}
			type='text'
			value={username}
		/>
	);
}

function NewAccountFields() {
	return (
		<>
			<fieldset className='account-part'>
				<legend>What friends see</legend>
				<DisplayNameField />
			</fieldset>
			<fieldset className='account-part'>
				<legend>How you sign in</legend>
				<Field
					autoCapitalize='none'
					autoComplete='username'
					hint="You type this to sign in. It is also in your list's web address, and you cannot change it later. Use 3 to 24 letters, numbers, dashes, or underscores."
					label='Login username'
					maxLength={24}
					minLength={3}
					name='username'
					pattern='[A-Za-z0-9_\-]+'
					required
				/>
				<NewPasswordField label='Login password' />
			</fieldset>
		</>
	);
}

async function newAccount(form: FormData) {
	const username = String(form.get('username')).trim();
	return {
		displayName: form.get('shelfTitle'),
		passwordKey: await derivePasswordKey(username, String(form.get('password'))),
		username
	};
}

function useEnter(destination = '/') {
	const { refresh } = useSession();
	const navigate = useNavigate();
	return async () => {
		await refresh();
		navigate(destination, { replace: true });
	};
}

export function SignInPage() {
	useTitle('Sign in');
	const { needsSetup, user } = useSession();
	const destination: string = useLocation().state?.from ?? '/';
	const enter = useEnter(destination);
	if (needsSetup) return <Navigate replace to='/setup' />;
	if (user) return <Navigate replace to={destination} />;
	const signIn = async (form: FormData) => {
		const username = String(form.get('username')).trim();
		const passwordKey = await derivePasswordKey(username, String(form.get('password')));
		await request('POST', '/session', { passwordKey, username });
		await enter();
	};
	return (
		<main className='narrow'>
			<h1>Sign in</h1>
			{destination.startsWith('/list/') && <p>Full lists are for members. Sign in to see this one.</p>}
			{destination.startsWith('/bottle/') && <p>Bottle pages are for members. Sign in to see this one.</p>}
			<AccountForm onSubmit={signIn} submitLabel='Sign in'>
				<Field autoCapitalize='none' autoComplete='username' label='Login username' name='username' required />
				<Field autoComplete='current-password' label='Password' name='password' required type='password' />
			</AccountForm>
			<p className='hint'>Accounts are by invite. If you forgot your password, ask an admin for a reset link.</p>
		</main>
	);
}

export function SetupPage() {
	useTitle('Set up');
	const { needsSetup } = useSession();
	const enter = useEnter();
	if (!needsSetup) return <Navigate replace to='/' />;
	const setUp = async (form: FormData) => {
		await request('POST', '/setup', { ...(await newAccount(form)), setupCode: form.get('setupCode') });
		await enter();
	};
	return (
		<main className='narrow'>
			<h1>Open the rickhouse</h1>
			<p>Create the first account. It can invite everyone else.</p>
			<AccountForm onSubmit={setUp} submitLabel='Create admin account'>
				<Field
					hint='The SETUP_CODE secret you set on Cloudflare.'
					label='Setup code'
					name='setupCode'
					required
				/>
				<NewAccountFields />
			</AccountForm>
		</main>
	);
}

export function JoinPage() {
	const { token = '' } = useParams();
	const enter = useEnter();
	const path = `/invites/${encodeURIComponent(token)}`;
	const { data: invite, error } = useLoad<InviteInfo>(path);
	const isReset = invite?.kind === 'reset';
	useTitle(isReset ? 'Reset password' : 'Join');
	if (!invite)
		return <main className='narrow'>{error ? <p role='alert'>{error}</p> : <p>Checking your link...</p>}</main>;
	const join = async (form: FormData) => {
		const body = invite.username
			? { passwordKey: await derivePasswordKey(invite.username, String(form.get('password'))) }
			: await newAccount(form);
		await request('POST', path, body);
		await enter();
	};
	return (
		<main className='narrow'>
			<h1>{isReset ? 'Choose a new password' : 'Claim your shelf'}</h1>
			<p>
				{isReset
					? `This is for ${invite.displayName}, who signs in as ${invite.username}.`
					: 'Set up your account, then start ranking your favorites.'}
			</p>
			<AccountForm onSubmit={join} submitLabel={isReset ? 'Save password' : 'Create my account'}>
				{invite.username ? (
					<>
						<AccountHint username={invite.username} />
						<NewPasswordField label='New password' />
					</>
				) : (
					<NewAccountFields />
				)}
			</AccountForm>
		</main>
	);
}

export function SettingsPage() {
	useTitle('Account');
	const { refresh, user } = useSession();
	const navigate = useNavigate();
	if (!user) return null;
	const showOwnList = async () => {
		await refresh();
		navigate(`/list/${user.username}`);
	};
	const saveName = async (form: FormData) => {
		await request('PATCH', '/account', { displayName: form.get('shelfTitle') });
		await showOwnList();
	};
	const savePassword = async (form: FormData) => {
		const [currentPasswordKey, newPasswordKey] = await Promise.all([
			derivePasswordKey(user.username, String(form.get('currentPassword'))),
			derivePasswordKey(user.username, String(form.get('password')))
		]);
		await request('PUT', '/account/password', { currentPasswordKey, newPasswordKey });
		await showOwnList();
	};
	return (
		<main className='narrow'>
			<h1>Account</h1>
			<h2>What friends see</h2>
			<AccountForm onSubmit={saveName} submitLabel='Save display name'>
				<DisplayNameField defaultValue={user.displayName} />
			</AccountForm>
			<h2>How you sign in</h2>
			<p>
				Your login username is <strong>{user.username}</strong>. Changing your password signs you out on your
				other devices.
			</p>
			<AccountForm onSubmit={savePassword} submitLabel='Change password'>
				<AccountHint username={user.username} />
				<Field
					autoComplete='current-password'
					label='Current password'
					name='currentPassword'
					required
					type='password'
				/>
				<NewPasswordField label='New password' />
			</AccountForm>
		</main>
	);
}
