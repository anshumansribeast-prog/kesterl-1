import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AdminAccessRequest,
  AuditRecommendationFocus,
  ChatMessage,
  Conversation,
  GreetingCategory,
  GreetingQuote,
  MemoryCategory,
  MemoryNote,
  ProjectWebsiteProfile,
  VerifiedFact,
} from '../types/assistant';
import { DEFAULT_GREETING_QUOTES } from '../utils/greetingsCatalog';
import { auth, db } from './client';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeId(raw: string, prefix = 'id'): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return VALID_ID_REGEX.test(clean) ? clean : `${prefix}-${Date.now()}`;
}

export async function syncFirebaseUserProfile(
  uid: string,
  name: string,
  email: string,
): Promise<void> {
  if (!db || !auth?.currentUser) return;
  const safeUid = sanitizeId(uid, 'usr');
  const docPath = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        name: name.trim().slice(0, 80) || 'Kestrel User',
        email: email.trim().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          name: name.trim().slice(0, 80) || 'Kestrel User',
          email: email.trim().slice(0, 160),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchFirestoreFacts(): Promise<VerifiedFact[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const colPath = 'ai_verified_facts';
  try {
    const q = query(
      collection(db, colPath),
      where('visibility', '==', 'public_verified'),
      orderBy('verifiedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        topic: String(data.topic || ''),
        summary: String(data.summary || ''),
        category: String(data.category || 'Confirmed News'),
        sourceUrls: Array.isArray(data.sourceUrls) ? data.sourceUrls : [],
        sourceTitles: Array.isArray(data.sourceTitles) ? data.sourceTitles : [],
        embedding: Array.isArray(data.embedding) ? data.embedding : undefined,
        confidence: typeof data.confidence === 'number' ? data.confidence : 0.9,
        verifiedAt: data.verifiedAt?.toDate
          ? data.verifiedAt.toDate().toISOString()
          : new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function persistVerifiedFactToFirestore(
  uid: string,
  fact: VerifiedFact,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  if (!Array.isArray(fact.sourceUrls) || fact.sourceUrls.length === 0) return;

  const safeId = sanitizeId(fact.id, 'fact');
  const docPath = `ai_verified_facts/${safeId}`;
  try {
    await setDoc(doc(db, 'ai_verified_facts', safeId), {
      id: safeId,
      topic: fact.topic.trim().slice(0, 240) || 'Verified Update',
      summary: fact.summary.trim().slice(0, 8000),
      category: fact.category.trim().slice(0, 60) || 'Confirmed News',
      visibility: 'public_verified',
      sourceUrls: fact.sourceUrls.slice(0, 8),
      sourceTitles: fact.sourceTitles.slice(0, 8),
      ...(Array.isArray(fact.embedding) && fact.embedding.length > 0
        ? { embedding: fact.embedding.slice(0, 3072) }
        : {}),
      confidence: Math.max(0, Math.min(1, fact.confidence || 0.9)),
      createdByUid: sanitizeId(uid, 'usr'),
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteVerifiedFactFromFirestore(
  factId: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(factId, 'fact');
  const docPath = `ai_verified_facts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'ai_verified_facts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function loadConversationsFromFirestore(
  uid: string,
): Promise<Conversation[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const safeUid = sanitizeId(uid, 'usr');
  const colPath = 'conversations';
  try {
    const convQuery = query(
      collection(db, colPath),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const convSnap = await getDocs(convQuery);
    const conversations: Conversation[] = [];

    for (const convDoc of convSnap.docs) {
      const c = convDoc.data();
      const msgPath = `conversations/${convDoc.id}/messages`;
      const msgQuery = query(
        collection(db, msgPath),
        where('ownerId', '==', safeUid),
        orderBy('createdAt', 'asc'),
        limit(100),
      );
      const msgSnap = await getDocs(msgQuery);
      const messages: ChatMessage[] = msgSnap.docs.map((mDoc) => {
        const m = mDoc.data();
        return {
          id: String(m.id || mDoc.id),
          role: m.role === 'user' ? 'user' : 'assistant',
          content: String(m.content || ''),
          verificationStatus: m.verificationStatus || 'none',
          sources: Array.isArray(m.sources) ? m.sources : undefined,
          artifact: m.artifact || undefined,
          createdAt: m.createdAt?.toDate
            ? m.createdAt.toDate().toISOString()
            : new Date().toISOString(),
        };
      });

      conversations.push({
        id: String(c.id || convDoc.id),
        ownerId: String(c.ownerId || safeUid),
        title: String(c.title || 'New Chat'),
        updatedAt: c.updatedAt?.toDate
          ? c.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
        messages,
      });
    }
    return conversations;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function syncConversationMessageToFirestore(
  uid: string,
  convId: string,
  title: string,
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeUid = sanitizeId(uid, 'usr');
  const safeConvId = sanitizeId(convId, 'conv');
  const convRef = doc(db, 'conversations', safeConvId);
  const convPath = `conversations/${safeConvId}`;

  try {
    const existing = await getDoc(convRef);
    const safeTitle = title.trim().slice(0, 120) || 'New Chat';
    if (!existing.exists()) {
      await setDoc(convRef, {
        id: safeConvId,
        ownerId: safeUid,
        title: safeTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        convRef,
        {
          title: safeTitle,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    const batch = writeBatch(db);
    const safeUserMsgId = sanitizeId(userMsg.id, 'msg');
    const safeAssistantMsgId = sanitizeId(assistantMsg.id, 'msg');

    batch.set(doc(db, 'conversations', safeConvId, 'messages', safeUserMsgId), {
      id: safeUserMsgId,
      conversationId: safeConvId,
      ownerId: safeUid,
      role: 'user',
      content: userMsg.content.slice(0, 200000),
      createdAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'conversations', safeConvId, 'messages', safeAssistantMsgId),
      {
        id: safeAssistantMsgId,
        conversationId: safeConvId,
        ownerId: safeUid,
        role: 'assistant',
        content: assistantMsg.content.slice(0, 200000),
        verificationStatus: assistantMsg.verificationStatus || 'none',
        sources: (assistantMsg.sources || []).slice(0, 12),
        ...(assistantMsg.artifact
          ? {
              artifact: {
                id: assistantMsg.artifact.id,
                title: assistantMsg.artifact.title.slice(0, 120),
                html: assistantMsg.artifact.html.slice(0, 100000),
                createdAt: assistantMsg.artifact.createdAt,
              },
            }
          : {}),
        createdAt: serverTimestamp(),
      },
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function deleteConversationFromFirestore(
  convId: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeConvId = sanitizeId(convId, 'conv');
  const convPath = `conversations/${safeConvId}`;
  try {
    const msgSnap = await getDocs(
      query(
        collection(db, 'conversations', safeConvId, 'messages'),
        where('ownerId', '==', auth.currentUser.uid),
      ),
    );
    const batch = writeBatch(db);
    msgSnap.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, 'conversations', safeConvId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

const VALID_MEMORY_CATEGORIES = new Set<MemoryCategory>([
  'identity',
  'preference',
  'project',
  'goal',
  'note',
]);

export async function loadMemoryNotesFromFirestore(
  uid: string,
): Promise<MemoryNote[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const safeUid = sanitizeId(uid, 'usr');
  const colPath = 'memory_notes';
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawCat = String(data.category || 'note') as MemoryCategory;
      return {
        id: String(data.id || d.id),
        ownerId: String(data.ownerId || safeUid),
        content: String(data.content || ''),
        category: VALID_MEMORY_CATEGORIES.has(rawCat) ? rawCat : 'note',
        createdAt: data.createdAt?.toDate
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function syncMemoryNoteToFirestore(
  uid: string,
  note: MemoryNote,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(note.id, 'mem');
  const safeUid = sanitizeId(uid, 'usr');
  const docPath = `memory_notes/${safeId}`;
  const ref = doc(db, 'memory_notes', safeId);
  const safeCategory: MemoryCategory = VALID_MEMORY_CATEGORIES.has(note.category)
    ? note.category
    : 'note';
  const cleanContent = note.content.trim().slice(0, 300);
  if (cleanContent.length < 2) return;

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: safeUid,
        content: cleanContent,
        category: safeCategory,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          content: cleanContent,
          category: safeCategory,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteMemoryNoteFromFirestore(noteId: string): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(noteId, 'mem');
  const docPath = `memory_notes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'memory_notes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const VALID_GREETING_CATEGORIES = new Set<GreetingCategory>([
  'greeting',
  'how_are_you',
  'morning',
  'afternoon',
  'evening',
  'night',
  'thanks',
  'farewell',
]);

export async function fetchFirestoreGreetingQuotes(): Promise<GreetingQuote[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const colPath = 'greeting_quotes';
  try {
    const q = query(
      collection(db, colPath),
      where('visibility', '==', 'public_greeting'),
      orderBy('updatedAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawCat = String(data.category || 'greeting') as GreetingCategory;
      return {
        id: String(data.id || d.id),
        category: VALID_GREETING_CATEGORIES.has(rawCat) ? rawCat : 'greeting',
        triggers: Array.isArray(data.triggers)
          ? data.triggers.map(String).slice(0, 16)
          : ['hi'],
        quoteText: String(data.quoteText || ''),
        replyTemplate: String(data.replyTemplate || ''),
        visibility: 'public_greeting',
        createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function persistGreetingQuoteToFirestore(
  uid: string,
  quote: GreetingQuote,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(quote.id, 'greet');
  const safeUid = sanitizeId(uid, 'admin');
  const docPath = `greeting_quotes/${safeId}`;
  const ref = doc(db, 'greeting_quotes', safeId);
  const safeCategory: GreetingCategory = VALID_GREETING_CATEGORIES.has(quote.category)
    ? quote.category
    : 'greeting';
  const cleanTriggers = quote.triggers
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 16);
  const cleanQuote = quote.quoteText.trim().slice(0, 400);
  const cleanTemplate = quote.replyTemplate.trim().slice(0, 600);
  if (cleanTriggers.length === 0 || cleanQuote.length < 4 || cleanTemplate.length < 4) {
    return;
  }

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        category: safeCategory,
        triggers: cleanTriggers,
        quoteText: cleanQuote,
        replyTemplate: cleanTemplate,
        visibility: 'public_greeting',
        createdByUid: safeUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          category: safeCategory,
          triggers: cleanTriggers,
          quoteText: cleanQuote,
          replyTemplate: cleanTemplate,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteGreetingQuoteFromFirestore(
  greetingId: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(greetingId, 'greet');
  const docPath = `greeting_quotes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'greeting_quotes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function seedDefaultGreetingsToFirestore(
  uid: string,
  existingIds: Set<string>,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  for (const seed of DEFAULT_GREETING_QUOTES) {
    if (!existingIds.has(seed.id)) {
      await persistGreetingQuoteToFirestore(uid, seed);
    }
  }
}

const VALID_AUDIT_FOCUSES = new Set<AuditRecommendationFocus>([
  'seo',
  'security',
  'performance',
  'accessibility',
  'design_ux',
  'content',
]);

export async function loadProjectProfilesFromFirestore(): Promise<ProjectWebsiteProfile[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const colPath = 'project_profiles';
  try {
    const q = query(
      collection(db, colPath),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawChoices = Array.isArray(data.recommendationChoices)
        ? data.recommendationChoices
            .map(String)
            .filter((c): c is AuditRecommendationFocus =>
              VALID_AUDIT_FOCUSES.has(c as AuditRecommendationFocus),
            )
            .slice(0, 6)
        : [];
      return {
        id: String(data.id || d.id),
        ownerId: String(data.ownerId || ''),
        name: String(data.name || ''),
        domain: String(data.domain || ''),
        url: String(data.url || ''),
        description: String(data.description || ''),
        fedData: String(data.fedData || ''),
        recommendationChoices:
          rawChoices.length > 0 ? rawChoices : ['seo', 'design_ux', 'performance'],
        customGuidance: String(data.customGuidance || ''),
        lastAudit: data.lastAudit || undefined,
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function syncProjectProfileToFirestore(
  uid: string,
  project: ProjectWebsiteProfile,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(project.id, 'proj');
  const safeUid = sanitizeId(uid, 'admin');
  const docPath = `project_profiles/${safeId}`;
  const ref = doc(db, 'project_profiles', safeId);
  const safeChoices = project.recommendationChoices
    .filter((c): c is AuditRecommendationFocus => VALID_AUDIT_FOCUSES.has(c))
    .slice(0, 6);
  const finalChoices: AuditRecommendationFocus[] =
    safeChoices.length > 0 ? safeChoices : ['seo', 'design_ux', 'performance'];

  try {
    const existing = await getDoc(ref);
    const baseFields = {
      name: project.name.trim().slice(0, 120) || project.domain,
      domain: project.domain.trim().slice(0, 120),
      url: project.url.trim().slice(0, 300),
      description: project.description.trim().slice(0, 400),
      fedData: project.fedData.trim().slice(0, 12000),
      recommendationChoices: finalChoices,
      customGuidance: project.customGuidance.trim().slice(0, 1000),
      ...(project.lastAudit ? { lastAudit: project.lastAudit } : {}),
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: safeUid,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, baseFields, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteProjectProfileFromFirestore(
  projectId: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(projectId, 'proj');
  const docPath = `project_profiles/${safeId}`;
  try {
    await deleteDoc(doc(db, 'project_profiles', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function submitAdminAccessRequestToFirestore(
  uid: string,
  req: AdminAccessRequest,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(req.id, 'req');
  const safeUid = sanitizeId(uid, 'usr');
  const docPath = `admin_access_requests/${safeId}`;
  try {
    await setDoc(doc(db, 'admin_access_requests', safeId), {
      id: safeId,
      requesterUid: safeUid,
      requesterName: req.requesterName.trim().slice(0, 80) || 'User',
      requesterEmail: req.requesterEmail.trim().toLowerCase().slice(0, 160),
      reason: req.reason.trim().slice(0, 500) || 'Requesting Kestrel Admin Workspace access.',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function loadAdminAccessRequestsFromFirestore(): Promise<AdminAccessRequest[]> {
  if (!db || !auth?.currentUser?.emailVerified) return [];
  const colPath = 'admin_access_requests';
  try {
    const q = query(
      collection(db, colPath),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawStatus = String(data.status || 'pending');
      const status: AdminAccessRequest['status'] =
        rawStatus === 'approved' || rawStatus === 'revoked' ? rawStatus : 'pending';
      return {
        id: String(data.id || d.id),
        requesterUid: data.requesterUid ? String(data.requesterUid) : undefined,
        requesterName: String(data.requesterName || ''),
        requesterEmail: String(data.requesterEmail || ''),
        reason: String(data.reason || ''),
        status,
        reviewedByEmail: data.reviewedByEmail ? String(data.reviewedByEmail) : undefined,
        createdAt: data.createdAt?.toDate
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function syncAdminAccessRequestStatusInFirestore(
  requestId: string,
  status: 'approved' | 'revoked',
  reviewedByEmail: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeId = sanitizeId(requestId, 'req');
  const docPath = `admin_access_requests/${safeId}`;
  try {
    await setDoc(
      doc(db, 'admin_access_requests', safeId),
      {
        status,
        reviewedByEmail: reviewedByEmail.trim().toLowerCase().slice(0, 160),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function syncGrantedAdminMarkerToFirestore(
  targetUid: string,
  targetEmail: string,
  grantedByEmail: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeUid = sanitizeId(targetUid, 'usr');
  const docPath = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: targetEmail.trim().toLowerCase().slice(0, 160),
      tier: 'granted',
      grantedByEmail: grantedByEmail.trim().toLowerCase().slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteGrantedAdminMarkerFromFirestore(
  targetUid: string,
): Promise<void> {
  if (!db || !auth?.currentUser?.emailVerified) return;
  const safeUid = sanitizeId(targetUid, 'usr');
  const docPath = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

