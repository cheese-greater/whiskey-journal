import { type FormEvent, useRef, useState } from 'react';

import type { AdminOverview } from '../../shared/types';
import { request, useAction, useLoad, useTitle } from '../api';
import { BottleReviews } from '../components/BottleReviews';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditReviews } from '../components/EditReviews';
import { Field } from '../components/Fields';
import { PhotoReviews } from '../components/PhotoReviews';
import { useSession } from '../session';

export function AdminPage() {
	useTitle('Admin');
	const { user } = useSession();
	const { data: overview, error: loadError, reload } = useLoad<AdminOverview>('/admin');
	const { error, isBusy, run } = useAction();
	const [link, setLink] = useState<{ label: string; url: string } | null>(null);
	const [status, setStatus] = useState('');
	const removeDialog = useRef<HTMLDialogElement>(null);
	const [memberToRemove, setMemberToRemove] = useState<AdminOverview['members'][number] | null>(null);

	const act = (action: () => Promise<string | void>) =>
		run(async () => {
			setStatus('');
			setStatus((await action()) ?? '');
			reload();
		});
	const createLink = (label: string, path: string, body?: unknown) =>
		act(async () => {
			const created = await request<{ path: string }>('POST', path, body);
			setLink({ label, url: location.origin + created.path });
		});
	const invite = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const label = String(new FormData(event.currentTarget).get('label')).trim();
		event.currentTarget.reset();
		createLink(`Invite for ${label}`, '/admin/invites', { label });
	};
	const removeMember = () => act(async () => void (await request('DELETE', `/admin/members/${memberToRemove!.id}`)));
	const copyLink = () =>
		act(async () => {
			await navigator.clipboard.writeText(link?.url ?? '').catch(() => {
				throw new Error('Copying is blocked in this browser. Select the link and copy it.');
			});
			return 'Link copied.';
		});

	return (
		<main className='narrow'>
			<h1>Admin</h1>
			<BottleReviews />
			<EditReviews />
			<PhotoReviews />
			<h2>Invite a friend</h2>
			<form autoComplete='off' data-form-type='other' onSubmit={invite}>
				<Field
					hint='Only admins see this. They choose their own display name and login.'
					label="Friend's name"
					maxLength={40}
					name='label'
					required
				/>
				<button className='button' disabled={isBusy} type='submit'>
					Create invite link
				</button>
			</form>
			{link && (
				<div className='link-box'>
					<Field
						hint='Send this privately. It works once, expires in 7 days, and will not be shown again.'
						label={link.label}
						onFocus={(event) => event.target.select()}
						readOnly
						value={link.url}
					/>
					<button className='quiet' onClick={copyLink} type='button'>
						Copy link
					</button>
				</div>
			)}
			<p role='status'>{status}</p>
			{(error || loadError) && <p role='alert'>{error || loadError}</p>}
			{overview && (
				<>
					{overview.invites.length > 0 && (
						<>
							<h2>Unused links</h2>
							<ul className='rows'>
								{overview.invites.map((pending) => (
									<li key={pending.id}>
										<span>
											{pending.label}
											<span className='facts'>
												{pending.kind === 'reset' ? 'Password reset' : 'Invite'}, expires{' '}
												{new Date(pending.expiresAt).toLocaleDateString()}
											</span>
										</span>
										<button
											className='quiet danger'
											disabled={isBusy}
											onClick={() =>
												act(
													async () =>
														void (await request('DELETE', `/admin/invites/${pending.id}`))
												)
											}
											type='button'
										>
											Cancel link
										</button>
									</li>
								))}
							</ul>
						</>
					)}
					<h2>Accounts</h2>
					<ul className='rows'>
						{overview.members.map((member) => (
							<li key={member.id}>
								<span>
									{member.displayName}
									<span className='facts'>
										Signs in as {member.username}, {member.entryCount}{' '}
										{member.entryCount === 1 ? 'bottle' : 'bottles'}
										{member.isAdmin && ', admin'}
									</span>
								</span>
								{member.id !== user?.id && (
									<span className='actions'>
										<button
											className='quiet'
											disabled={isBusy}
											onClick={() =>
												createLink(
													`Password reset for ${member.displayName}`,
													`/admin/members/${member.id}/reset`
												)
											}
											type='button'
										>
											Reset password
										</button>
										<button
											className='quiet danger'
											disabled={isBusy}
											onClick={() => {
												setMemberToRemove(member);
												removeDialog.current?.showModal();
											}}
											type='button'
										>
											Remove
										</button>
									</span>
								)}
							</li>
						))}
					</ul>
					<ConfirmDialog
						action='Remove'
						dialog={removeDialog}
						onConfirm={removeMember}
						title={`Remove ${memberToRemove?.displayName}?`}
					>
						Their list and any photos waiting for review will be deleted.
					</ConfirmDialog>
					{overview.catalogCount === 0 && (
						<>
							<h2>Catalog</h2>
							<p>Start with the bottles from DramLog. You can only do this once.</p>
							<button
								className='quiet'
								disabled={isBusy}
								onClick={() =>
									act(async () => {
										const { synced } = await request<{ synced: number }>('POST', '/admin/catalog');
										return `Catalog loaded: ${synced} bottles.`;
									})
								}
								type='button'
							>
								Load catalog
							</button>
						</>
					)}
				</>
			)}
		</main>
	);
}
