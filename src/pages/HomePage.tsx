import { Link } from 'react-router';

import type { MemberShelf } from '../../shared/types';
import { useLoad, useTitle } from '../api';
import { BarrelHead, Bottle, WhiskeyName } from '../components/Bottle';
import { useSession } from '../session';

export function HomePage() {
	useTitle("Everyone's shelves");
	const { user } = useSession();
	const { data: members, error } = useLoad<MemberShelf[]>('/members');
	return (
		<main>
			<h1>What everyone is pouring</h1>
			{!user && (
				<p className='home-note'>
					These are everyone's top picks. <Link to='/sign-in'>Sign in</Link> to see full lists.
				</p>
			)}
			{error && <p role='alert'>{error}</p>}
			{!members && !error && <p>Loading shelves...</p>}
			{members?.map((member) => {
				const listPath = `/list/${member.username}`;
				const isOwn = member.username === user?.username;
				return (
					<section aria-label={member.displayName} className='rick' key={member.username}>
						<div className='rick-label'>
							<h2>
								<Link to={listPath}>{member.displayName}</Link>
							</h2>
							<p>
								{member.entryCount} {member.entryCount === 1 ? 'bottle' : 'bottles'}
							</p>
						</div>
						{member.entries.length ? (
							<ol className='shelf'>
								{member.entries.map((entry, index) => (
									<li key={entry.id}>
										<Link to={listPath}>
											<Bottle whiskey={entry.whiskey} />
											<BarrelHead rank={index + 1} />
											<span className='shelf-name'>
												<WhiskeyName whiskey={entry.whiskey} />
											</span>
										</Link>
									</li>
								))}
							</ol>
						) : (
							<p className='empty-shelf'>
								{isOwn ? <Link to='/add'>Add your first bottle</Link> : 'No bottles on this shelf yet.'}
							</p>
						)}
					</section>
				);
			})}
		</main>
	);
}
