import assert from 'node:assert/strict';
import { UniqueEntityID } from '../src/core/entities/unique-entity-id';
import { Invite } from '../src/domain/identity/enterprise/entities/invite';
import { Organization } from '../src/domain/identity/enterprise/entities/organization';
import { ResendEmailSender } from '../src/infra/email/resend/resend-email-sender';

const calls: { text: string; html: string; to: string }[] = [];
const sender = new ResendEmailSender();
// Capture the adapter output in memory: no messages or network requests are sent.
(
	sender as unknown as {
		resend: { emails: { send: (payload: (typeof calls)[number]) => Promise<{ error: null }> } };
	}
).resend.emails.send = async (payload) => {
	calls.push(payload);
	return { error: null };
};
const organization = Organization.create({ name: 'MVP Test', ownerId: new UniqueEntityID() });
const invite = Invite.create({
	authorId: organization.ownerId,
	organizationId: organization.id,
	email: 'synthetic@mvp.test',
	role: 'MEMBER',
});
await sender.sendInvite('synthetic@mvp.test', invite, organization);
await sender.sendRecoveryCode('synthetic@mvp.test', 'test+code&value=1');
assert.equal(calls.length, 2);
const inviteUrl = new URL(/href="([^"]+)"/.exec(calls[0].html)?.[1] ?? '');
assert.equal(inviteUrl.pathname, '/settings');
assert.equal(inviteUrl.search, '');
assert.ok(calls[0].text.includes(inviteUrl.href));
assert.ok(calls[0].text.includes('envelope button'));
assert.ok(calls[0].html.includes('View Invitations'));
assert.ok(!calls[0].html.includes('/invite?id='));
const recoveryUrl = new URL(/href="([^"]+)"/.exec(calls[1].html)?.[1] ?? '');
assert.equal(recoveryUrl.pathname, '/auth/reset-password');
assert.equal(recoveryUrl.searchParams.get('code'), 'test+code&value=1');
assert.ok(calls[1].text.includes(recoveryUrl.href));
console.log('10 email link/template checks passed without external delivery.');
