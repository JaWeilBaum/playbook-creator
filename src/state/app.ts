import { Session } from './session';

/** The one session for this page. Tests build their own Session with fakes. */
export const session = new Session({ fetch: (...a) => fetch(...a), storage: localStorage });
session.restoreDraft();
