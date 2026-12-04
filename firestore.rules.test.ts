import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

describe('Kestrel Firestore Security Rules (Dirty Dozen Verification)', () => {
  it('enforces rules_version 2 and default-deny catch-all', () => {
    assert.match(rulesSource, /rules_version\s*=\s*'2'/);
    assert.match(rulesSource, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
  });

  it('requires verified email and blocks spoofed admin email', () => {
    assert.match(rulesSource, /function\s+isVerifiedUser\(\)\s*\{\s*return\s+isSignedIn\(\)\s*&&\s*request\.auth\.token\.email_verified\s*==\s*true;\s*\}/);
    assert.match(rulesSource, /function\s+isBootstrappedAdmin\(\)\s*\{\s*return\s+isVerifiedUser\(\)\s*&&\s*request\.auth\.token\.email\s*==\s*'anshumansribeast@gmail\.com';\s*\}/);
  });

  it('protects users collection from blanket reads and shadow fields', () => {
    assert.doesNotMatch(rulesSource, /allow\s+read:\s*if\s+isSignedIn\(\)/);
    assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(\['uid',\s*'name',\s*'email',\s*'createdAt',\s*'updatedAt'\]\)/);
    assert.match(rulesSource, /allow\s+list:\s*if\s+isAdmin\(\)\s*&&\s*existing\(\)\.uid\s+is\s+string/);
  });

  it('enforces Master Gate and ownerId isolation on conversations & messages', () => {
    assert.match(rulesSource, /allow\s+list:\s*if\s+isVerifiedUser\(\)\s*&&\s*existing\(\)\.ownerId\s*==\s*request\.auth\.uid/);
    assert.match(rulesSource, /get\(\/databases\/\$\(database\)\/documents\/conversations\/\$\(conversationId\)\)\.data\.ownerId\s*==\s*request\.auth\.uid/);
  });

  it('restricts training_docs strictly to admins', () => {
    const match = rulesSource.match(/match\s+\/training_docs\/\{docId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(match, 'training_docs block must exist');
    const block = match[0];
    assert.match(block, /allow\s+get:\s*if\s+isValidId\(docId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+list:\s*if\s+isAdmin\(\)/);
    assert.match(block, /allow\s+create:\s*if\s+isValidId\(docId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+update:\s*if\s+isValidId\(docId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+delete:\s*if\s+isValidId\(docId\)\s*&&\s*isAdmin\(\)/);
  });

  it('requires verified sources and public_verified visibility on ai_verified_facts', () => {
    assert.match(rulesSource, /data\.visibility\s*==\s*'public_verified'/);
    assert.match(rulesSource, /data\.sourceUrls\s+is\s+list\s*&&\s*data\.sourceUrls\.size\(\)\s*>=\s*1\s*&&\s*data\.sourceUrls\.size\(\)\s*<=\s*8/);
  });

  it('enforces server timestamps (request.time) and ID regex hardening', () => {
    assert.match(rulesSource, /function\s+isValidId\(id\)\s*\{[\s\S]*id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    assert.match(rulesSource, /incoming\(\)\.createdAt\s*==\s*request\.time/);
    assert.match(rulesSource, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  });

  it('enforces owner isolation and enum/size constraints on memory_notes', () => {
    const match = rulesSource.match(/match\s+\/memory_notes\/\{noteId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(match, 'memory_notes block must exist');
    const block = match[0];
    assert.match(block, /allow\s+list:\s*if\s+isVerifiedUser\(\)\s*&&\s*existing\(\)\.ownerId\s*==\s*request\.auth\.uid/);
    assert.match(block, /incoming\(\)\.ownerId\s*==\s*request\.auth\.uid/);
    assert.match(block, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['content',\s*'category',\s*'updatedAt'\]\)/);
    assert.match(rulesSource, /data\.category\s+in\s+\['identity',\s*'preference',\s*'project',\s*'goal',\s*'note'\]/);
  });

  it('requires public_greeting visibility and admin writes on greeting_quotes', () => {
    const match = rulesSource.match(/match\s+\/greeting_quotes\/\{greetingId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(match, 'greeting_quotes block must exist');
    const block = match[0];
    assert.match(block, /allow\s+list:\s*if\s+isVerifiedUser\(\)\s*&&\s*existing\(\)\.visibility\s*==\s*'public_greeting'/);
    assert.match(block, /allow\s+create:\s*if\s+isValidId\(greetingId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+delete:\s*if\s+isValidId\(greetingId\)\s*&&\s*isAdmin\(\)/);
    assert.match(rulesSource, /data\.visibility\s*==\s*'public_greeting'/);
  });

  it('restricts project_profiles strictly to verified admins and validates recommendation choices', () => {
    const match = rulesSource.match(/match\s+\/project_profiles\/\{projectId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(match, 'project_profiles block must exist');
    const block = match[0];
    assert.match(block, /allow\s+get:\s*if\s+isValidId\(projectId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+list:\s*if\s+isAdmin\(\)\s*&&\s*existing\(\)\.ownerId\s+is\s+string/);
    assert.match(block, /allow\s+create:\s*if\s+isValidId\(projectId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+update:\s*if\s+isValidId\(projectId\)\s*&&\s*isAdmin\(\)/);
    assert.match(block, /allow\s+delete:\s*if\s+isValidId\(projectId\)\s*&&\s*isAdmin\(\)/);
    assert.match(rulesSource, /function\s+isValidProjectProfile\(data,\s*projectId\)/);
    assert.match(rulesSource, /data\.recommendationChoices\.hasOnly\(\[\s*'seo',\s*'security',\s*'performance',\s*'accessibility',\s*'design_ux',\s*'content'\s*\]\)/);
  });

  it('restricts admin marker mutations to Head Admin and validates admin_access_requests', () => {
    const adminsMatch = rulesSource.match(/match\s+\/admins\/\{adminId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(adminsMatch, 'admins block must exist');
    assert.match(adminsMatch[0], /allow\s+create:\s*if\s+isValidId\(adminId\)\s*&&\s*isBootstrappedAdmin\(\)/);
    assert.match(adminsMatch[0], /allow\s+delete:\s*if\s+isValidId\(adminId\)\s*&&\s*isBootstrappedAdmin\(\)/);

    const reqMatch = rulesSource.match(/match\s+\/admin_access_requests\/\{requestId\}\s*\{[\s\S]*?\n\s{4}\}/);
    assert.ok(reqMatch, 'admin_access_requests block must exist');
    const reqBlock = reqMatch[0];
    assert.match(reqBlock, /allow\s+create:\s*if\s+isValidId\(requestId\)\s*&&\s*isVerifiedUser\(\)/);
    assert.match(reqBlock, /incoming\(\)\.requesterUid\s*==\s*request\.auth\.uid/);
    assert.match(reqBlock, /incoming\(\)\.status\s*==\s*'pending'/);
    assert.match(reqBlock, /allow\s+update:\s*if\s+isValidId\(requestId\)\s*&&\s*isBootstrappedAdmin\(\)/);
    assert.match(reqBlock, /affectedKeys\(\)\.hasOnly\(\[\s*'status',\s*'reviewedByEmail',\s*'updatedAt'\s*\]\)/);
  });
});
