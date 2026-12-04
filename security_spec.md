# Kestrel Firestore Security Specification

## Core Data Invariants
1. **Strict Ownership Isolation**: A user profile (`/users/{userId}`) and conversation (`/conversations/{conversationId}`) belong exclusively to `ownerId == request.auth.uid`. Regular users can never read, list, update, or delete another user's profile or conversations.
2. **Master Gate on Messages**: `/conversations/{conversationId}/messages/{messageId}` validates parent ownership via `get(/databases/$(database)/documents/conversations/$(conversationId)).data.ownerId == request.auth.uid`, and enforces `incoming().ownerId == request.auth.uid` and `incoming().conversationId == conversationId`.
3. **Admin-Only Private Corpus**: `/training_docs/{docId}` is readable, listable, and writable strictly by verified admins (`isAdmin()`). Standard users receive `PERMISSION_DENIED` on all operations.
4. **Verified Facts Integrity**: `/ai_verified_facts/{factId}` requires `visibility == 'public_verified'`, `sourceUrls.size() >= 1 && sourceUrls.size() <= 8`, and `createdByUid == request.auth.uid` on create. Unverified entries without citations are rejected.
5. **Per-User Memory Notes Isolation**: `/memory_notes/{noteId}` belongs strictly to `ownerId == request.auth.uid`, validates `category` against `['identity', 'preference', 'project', 'goal', 'note']`, caps `content` at 300 chars, and keeps `ownerId` and `createdAt` immutable.
6. **Greeting Quotes Integrity**: `/greeting_quotes/{greetingId}` is readable/listable by verified users when `visibility == 'public_greeting'`, and creatable/updatable/deletable strictly by verified admins (`isAdmin()`), validating `category`, bounded `triggers` (1–16), `quoteText` (<= 400 chars), and `replyTemplate` (<= 600 chars).
7. **Project Website Profiles Isolation**: `/project_profiles/{projectId}` (holding `cosmso.punah.pro`, `semicolon.punah.pro`, fed owner project data, and recommendation choices) is strictly readable, listable, creatable, updatable, and deletable by verified admins (`isAdmin()`). Validates bounded `fedData` (<= 12,000 chars), bounded `recommendationChoices` (1–6 items), and immutable `ownerId` / `createdAt`.
8. **Verified Email & Server Timestamps**: Standard writes require `request.auth.token.email_verified == true` and enforce `request.time` for `createdAt`, `updatedAt`, and `verifiedAt`.
9. **Privilege Escalation Prevention**: Regular users and non-Head admins cannot write, update, or delete `/admins/{adminId}` or inject extra/shadow fields (`role`, `isAdmin`, etc.) into any collection. Only `isBootstrappedAdmin()` (`anshumansribeast@gmail.com` verified) can grant or revoke `/admins/{adminId}` markers.
10. **Admin Access Requests Governance**: Verified users can create `/admin_access_requests/{requestId}` only for `requesterUid == request.auth.uid` with initial `status == 'pending'`. Only `isBootstrappedAdmin()` (Head Admin) can approve or revoke request status (`status`, `reviewedByEmail`, `updatedAt`).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/conversations/conv-1`, `/memory_notes/mem-1`, `/greeting_quotes/greet-1`, `/project_profiles/proj-cosmso-punah-pro`, or `/admin_access_requests/req-1`.
2. **Unverified email write**: `request.auth.token.email_verified == false` creating a conversation, memory note, verified fact, or admin access request.
3. **Spoofed admin email**: `request.auth.token.email == 'anshumansribeast@gmail.com'` with `email_verified: false` reading `/training_docs/doc-1`, writing `/admins/usr-2`, or approving `/admin_access_requests/req-1`.
4. **PII blanket / cross-user read**: User B (`uid: user-b`) calling `get` or `list` on `/users/user-a`, `/conversations/conv-owned-by-a`, `/memory_notes/mem-owned-by-a`, or `/admin_access_requests/req-by-a`.
5. **Shadow field on user profile**: Creating `/users/user-a` with `{ uid: 'user-a', name: 'A', email: 'a@example.com', role: 'admin', createdAt: REQUEST_TIME, updatedAt: REQUEST_TIME }`.
6. **Identity spoofing on conversation, memory note, or access request**: User B creating `/conversations/conv-spoof`, `/memory_notes/mem-spoof`, or `/admin_access_requests/req-spoof` with `requesterUid: 'user-a'` or self-setting `status: 'approved'`.
7. **Orphaned / cross-owner message**: User B creating `/conversations/conv-owned-by-a/messages/msg-1` with `ownerId: 'user-b'`.
8. **Regular user or non-Head admin escalating privileges**: Verified user (`user-b`) or granted admin creating/deleting `/admins/user-b`, approving `/admin_access_requests/req-1`, or creating/deleting `/greeting_quotes/greet-hijack`.
9. **Client timestamp forgery**: Creating a conversation, memory note, project profile, greeting quote, or access request with a backdated `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
10. **ID poisoning**: Creating a document with an invalid 200-char or special-char ID (`../../etc/passwd`).
11. **Unverified news fact / invalid greeting quote**: Creating `/ai_verified_facts/fact-fake` with `sourceUrls: []` or `/greeting_quotes/g-bad` with empty `triggers` or missing `visibility: 'public_greeting'`.
12. **Value poisoning / oversized payload**: Updating a conversation title with >120 chars, a memory note with >300 chars or unknown category, a project profile with >12,000 chars or empty `recommendationChoices`, or mutating immutable `ownerId` / `requesterUid` / `createdAt`.

