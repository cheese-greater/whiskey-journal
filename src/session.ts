import { createContext, useContext } from 'react';

import type { SessionInfo } from '../shared/types';

export interface SessionValue extends SessionInfo {
	refresh: () => Promise<void>;
}

export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
	const session = useContext(SessionContext);
	if (!session) throw new Error('useSession must be used inside SessionContext');
	return session;
}
