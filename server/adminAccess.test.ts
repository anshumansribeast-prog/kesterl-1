import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  buildRequestAccessMailto,
  buildSendCodeMailto,
  generateSpecialAccessCode,
  HEAD_ADMIN_EMAIL,
  hashSpecialCode,
  MAX_INVITE_FAILED_ATTEMPTS,
  verifySpecialCode,
} from './adminAccess.ts';
import { hashPassword } from './auth.ts';
import {
  createUserAccount,
  getAdminAccessOverview,
  getSnapshotForUser,
  grantAdminInvite,
  redeemAdminInvite,
  revokeAdminAccessOrInvite,
  submitAdminAccessRequest,
} from './store.ts';

const STORE_FILE = path.resolve(process.cwd(), 'data', 'kestrel-store.json');

describe('server/adminAccess & Head Admin grant workflow', () => {
  let originalStoreBytes: string | null = null;

  before(() => {
    originalStoreBytes = fs.existsSync(STORE_FILE)
      ? fs.readFileSync(STORE_FILE, 'utf8')
      : null;
  });

  after(() => {
    if (originalStoreBytes !== null) {
      fs.writeFileSync(STORE_FILE, originalStoreBytes, 'utf8');
    } else if (fs.existsSync(STORE_FILE)) {
      fs.unlinkSync(STORE_FILE);
    }
  });

  it('generates formatted Special Access Codes and verifies hashes regardless of dashes/case', () => {
    const code = generateSpecialAccessCode();
    assert.match(code, /^KST-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/);

    const hash = hashSpecialCode(code);
    assert.equal(verifySpecialCode(code, hash), true);
    assert.equal(verifySpecialCode(code.toLowerCase().replace(/-/g, ' '), hash), true);
    assert.equal(verifySpecialCode('KST-WRONG-CODE1', hash), false);
  });

  it('builds pre-filled mailto links for requesting access and emailing a Special Code', () => {
    const reqMail = buildRequestAccessMailto({
      requesterName: 'Priya',
      requesterEmail: 'priya@example.com',
      reason: 'Need access to manage Website Audits',
    });
    assert.ok(reqMail.startsWith(`mailto:${encodeURIComponent(HEAD_ADMIN_EMAIL)}?subject=`));
    assert.ok(reqMail.includes('priya%40example.com'));

    const codeMail = buildSendCodeMailto({
      targetEmail: 'priya@example.com',
      targetName: 'Priya',
      specialCode: 'KST-ABCDE-23456',
    });
    assert.ok(codeMail.startsWith('mailto:priya%40example.com?subject='));
    assert.ok(codeMail.includes('KST-ABCDE-23456'));
  });

  it('handles full request -> Head Admin grant -> Special Code redeem -> counted admin -> revoke flow', () => {
    const testEmail = `granted-${Date.now()}@example.com`;
    const baseUser = createUserAccount('Sam Patel', testEmail, hashPassword('SecretPass123!'));

    const accessReq = submitAdminAccessRequest({
      requesterUid: baseUser.id,
      requesterName: baseUser.name,
      requesterEmail: baseUser.email,
      reason: 'Helping manage Kestrel website audits',
    });
    assert.equal(accessReq.status, 'pending');

    const { invite, specialCode } = grantAdminInvite({
      targetEmail: testEmail,
      targetName: baseUser.name,
      requestId: accessReq.id,
      grantedByEmail: HEAD_ADMIN_EMAIL,
    });
    assert.equal(invite.status, 'pending');

    // Wrong password rejected even with right code
    const wrongPass = redeemAdminInvite({
      email: testEmail,
      specialCode,
      password: 'WrongPassword99',
      signedInUserId: baseUser.id,
    });
    assert.equal(wrongPass.ok, false);
    if (!wrongPass.ok) {
      assert.equal(wrongPass.status, 401);
    }

    // Wrong code fails and locks after MAX_INVITE_FAILED_ATTEMPTS
    for (let i = 0; i < MAX_INVITE_FAILED_ATTEMPTS; i++) {
      const attempt = redeemAdminInvite({
        email: testEmail,
        specialCode: 'KST-22222-33333',
        password: 'SecretPass123!',
        signedInUserId: baseUser.id,
      });
      assert.equal(attempt.ok, false);
    }
    const lockedAttempt = redeemAdminInvite({
      email: testEmail,
      specialCode,
      password: 'SecretPass123!',
      signedInUserId: baseUser.id,
    });
    assert.equal(lockedAttempt.ok, false);

    // Issue fresh code and redeem properly
    const fresh = grantAdminInvite({
      targetEmail: testEmail,
      targetName: baseUser.name,
      grantedByEmail: HEAD_ADMIN_EMAIL,
    });
    const redeemed = redeemAdminInvite({
      email: testEmail,
      specialCode: fresh.specialCode,
      password: 'SecretPass123!',
      signedInUserId: baseUser.id,
    });
    assert.equal(redeemed.ok, true);
    if (redeemed.ok) {
      assert.equal(redeemed.user.role, 'admin');
      assert.equal(redeemed.user.adminTier, 'granted');
      assert.equal(redeemed.user.isHeadAdmin, false);
    }

    const overviewAfterGrant = getAdminAccessOverview();
    assert.ok(overviewAfterGrant.totalAdminsCount >= 2);
    assert.ok(
      overviewAfterGrant.admins.some(
        (a) => a.email === testEmail && a.tier === 'granted',
      ),
    );
    const adminSnapshot = getSnapshotForUser(redeemed.ok ? redeemed.user : baseUser);
    assert.equal(adminSnapshot.adminCount, overviewAfterGrant.totalAdminsCount);

    // Revoke granted admin access
    const revoked = revokeAdminAccessOrInvite({ userId: baseUser.id });
    assert.equal(revoked, true);
    const overviewAfterRevoke = getAdminAccessOverview();
    assert.equal(
      overviewAfterRevoke.admins.some((a) => a.email === testEmail),
      false,
    );
  });
});
