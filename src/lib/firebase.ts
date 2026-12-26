import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  deleteUser,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ChatMessage,
  ChatThread,
  GeneratedImage,
  LibraryItem,
  ProjectSpace,
  SkillPackage,
  UserMemory,
  UserProfile,
} from '../shared/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Sila semak konfigurasi Firebase anda.');
    }
    return false;
  }
}

export function makeSafeId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function hashPin(pin: string): Promise<string> {
  const enc = new TextEncoder().encode(`imran-ai-lock:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Auth wrappers
export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function registerEmail(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // ignore if rate-limited
  }
  return cred;
}

export async function signOutUser() {
  return firebaseSignOut(auth);
}

// Upload data URL to Firebase Storage (graceful fallback returns empty string if Storage rules not ready)
export async function uploadDataUrlToStorage(
  uid: string,
  folder: string,
  filename: string,
  dataUrl: string
): Promise<string> {
  try {
    const safeName = filename.replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 80);
    const storageRef = ref(storage, `users/${uid}/${folder}/${Date.now()}_${safeName}`);
    await uploadString(storageRef, dataUrl, 'data_url');
    return await getDownloadURL(storageRef);
  } catch {
    return '';
  }
}

// Timestamp converter helper
function toMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

// ---- Profile CRUD ----
export async function getOrCreateProfile(
  uid: string,
  defaults: { displayName: string; email?: string | null; photoURL?: string | null }
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const d = snap.data();
      return {
        userId: d.userId,
        displayName: d.displayName || defaults.displayName,
        email: d.email,
        photoURL: d.photoURL,
        birthDate: d.birthDate,
        isMinor: Boolean(d.isMinor),
        parentalConsentStatus: d.parentalConsentStatus || 'not_required',
        parentEmail: d.parentEmail,
        selectedVoice: d.selectedVoice || 'perempuan_matang',
        customInstruction: d.customInstruction || '',
        nickname: d.nickname || '',
        memoryEnabled: d.memoryEnabled !== false,
        overlayEnabled: d.overlayEnabled !== false,
        lockPinHash: d.lockPinHash || '',
      };
    }
    const payload: Record<string, unknown> = {
      userId: uid,
      displayName: (defaults.displayName || 'Pengguna').slice(0, 100),
      selectedVoice: 'perempuan_matang',
      memoryEnabled: true,
      overlayEnabled: true,
      isMinor: false,
      parentalConsentStatus: 'not_required',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (defaults.email) payload.email = defaults.email.slice(0, 180);
    if (defaults.photoURL) payload.photoURL = defaults.photoURL.slice(0, 500);
    await setDoc(doc(db, 'users', uid), payload);
    return {
      userId: uid,
      displayName: String(payload.displayName),
      email: defaults.email || undefined,
      photoURL: defaults.photoURL || undefined,
      selectedVoice: 'perempuan_matang',
      memoryEnabled: true,
      overlayEnabled: true,
      isMinor: false,
      parentalConsentStatus: 'not_required',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfile(uid: string, updates: Partial<UserProfile>) {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) clean.displayName = updates.displayName.slice(0, 100);
  if (updates.birthDate !== undefined) clean.birthDate = updates.birthDate.slice(0, 20);
  if (updates.isMinor !== undefined) clean.isMinor = Boolean(updates.isMinor);
  if (updates.parentalConsentStatus !== undefined) clean.parentalConsentStatus = updates.parentalConsentStatus;
  if (updates.parentEmail !== undefined) clean.parentEmail = updates.parentEmail.slice(0, 180);
  if (updates.selectedVoice !== undefined) clean.selectedVoice = updates.selectedVoice.slice(0, 64);
  if (updates.customInstruction !== undefined) clean.customInstruction = updates.customInstruction.slice(0, 2000);
  if (updates.nickname !== undefined) clean.nickname = updates.nickname.slice(0, 80);
  if (updates.memoryEnabled !== undefined) clean.memoryEnabled = Boolean(updates.memoryEnabled);
  if (updates.overlayEnabled !== undefined) clean.overlayEnabled = Boolean(updates.overlayEnabled);
  if (updates.lockPinHash !== undefined) clean.lockPinHash = updates.lockPinHash.slice(0, 128);
  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Chats CRUD ----
export async function listUserChats(uid: string): Promise<ChatThread[]> {
  try {
    const q = query(collection(db, 'chats'), where('userId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: d.userId,
          title: d.title,
          pinned: Boolean(d.pinned),
          locked: Boolean(d.locked),
          archived: Boolean(d.archived),
          projectId: d.projectId || undefined,
          lastPreview: d.lastPreview || '',
          messageCount: Number(d.messageCount || 0),
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        } as ChatThread;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'chats');
  }
}

export async function createChatThread(uid: string, title: string, projectId?: string): Promise<ChatThread> {
  const id = makeSafeId('chat');
  const payload: Record<string, unknown> = {
    userId: uid,
    title: (title || 'Sembang Baharu').slice(0, 160),
    pinned: false,
    locked: false,
    archived: false,
    messageCount: 0,
    lastPreview: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (projectId) payload.projectId = projectId.slice(0, 128);
  try {
    await setDoc(doc(db, 'chats', id), payload);
    const now = Date.now();
    return {
      id,
      userId: uid,
      title: String(payload.title),
      pinned: false,
      locked: false,
      archived: false,
      projectId,
      lastPreview: '',
      messageCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${id}`);
  }
}

export async function updateChatThread(chatId: string, updates: Partial<ChatThread>) {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) clean.title = updates.title.slice(0, 160);
  if (updates.pinned !== undefined) clean.pinned = Boolean(updates.pinned);
  if (updates.locked !== undefined) clean.locked = Boolean(updates.locked);
  if (updates.archived !== undefined) clean.archived = Boolean(updates.archived);
  if (updates.projectId !== undefined) clean.projectId = updates.projectId ? updates.projectId.slice(0, 128) : '';
  if (updates.lastPreview !== undefined) clean.lastPreview = updates.lastPreview.slice(0, 280);
  if (updates.messageCount !== undefined) clean.messageCount = Math.max(0, Math.floor(updates.messageCount));
  try {
    await updateDoc(doc(db, 'chats', chatId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function deleteChatThread(uid: string, chatId: string) {
  try {
    const msgsSnap = await getDocs(
      query(
        collection(db, 'chats', chatId, 'messages'),
        where('userId', '==', uid),
        limit(200)
      )
    );
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, 'chats', chatId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}`);
  }
}

// ---- Messages CRUD ----
export async function listChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        chatId: d.chatId,
        userId: d.userId,
        role: d.role,
        content: d.content || '',
        reaction: d.reaction || 'none',
        thinkingSummary: d.thinkingSummary || undefined,
        searchPerformed: Boolean(d.searchPerformed),
        imageUrl: d.imageUrl || undefined,
        sources: Array.isArray(d.sources) ? d.sources : undefined,
        uiBlocks: Array.isArray(d.uiBlocks) ? d.uiBlocks : undefined,
        attachments: Array.isArray(d.attachments) ? d.attachments : undefined,
        createdAtMs: toMs(d.createdAt),
      } as ChatMessage;
    });
  } catch {
    // Fallback without orderBy if composite index hasn't built yet
    try {
      const q = query(
        collection(db, 'chats', chatId, 'messages'),
        where('userId', '==', uid),
        limit(150)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            chatId: d.chatId,
            userId: d.userId,
            role: d.role,
            content: d.content || '',
            reaction: d.reaction || 'none',
            thinkingSummary: d.thinkingSummary || undefined,
            searchPerformed: Boolean(d.searchPerformed),
            imageUrl: d.imageUrl || undefined,
            sources: Array.isArray(d.sources) ? d.sources : undefined,
            uiBlocks: Array.isArray(d.uiBlocks) ? d.uiBlocks : undefined,
            attachments: Array.isArray(d.attachments) ? d.attachments : undefined,
            createdAtMs: toMs(d.createdAt),
          } as ChatMessage;
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `chats/${chatId}/messages`);
    }
  }
}

export async function saveChatMessage(uid: string, chatId: string, msg: Omit<ChatMessage, 'createdAtMs'>) {
  const safeId = msg.id || makeSafeId('msg');
  const payload: Record<string, unknown> = {
    userId: uid,
    chatId,
    role: msg.role,
    content: (msg.content || '').slice(0, 39000),
    reaction: msg.reaction || 'none',
    searchPerformed: Boolean(msg.searchPerformed),
    createdAt: serverTimestamp(),
  };
  if (msg.thinkingSummary) payload.thinkingSummary = msg.thinkingSummary.slice(0, 5800);
  if (msg.imageUrl && msg.imageUrl.length <= 980) payload.imageUrl = msg.imageUrl;
  if (Array.isArray(msg.sources) && msg.sources.length > 0) payload.sources = msg.sources.slice(0, 20);
  if (Array.isArray(msg.uiBlocks) && msg.uiBlocks.length > 0) {
    // Strip huge file contents if needed to stay well inside 1MB doc limit
    payload.uiBlocks = msg.uiBlocks.slice(0, 8).map((b) => {
      if (b.type === 'file_artifact' && b.content && b.content.length > 18000) {
        return { ...b, content: b.content.slice(0, 18000) };
      }
      return b;
    });
  }
  if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
    // Store metadata only (avoid huge base64 strings inside Firestore docs)
    payload.attachments = msg.attachments.slice(0, 8).map((a) => ({
      id: a.id,
      name: a.name.slice(0, 120),
      mimeType: a.mimeType.slice(0, 80),
      size: a.size,
      kind: a.kind,
    }));
  }
  try {
    await setDoc(doc(db, 'chats', chatId, 'messages', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${chatId}/messages/${safeId}`);
  }
}

export async function updateMessageReaction(chatId: string, messageId: string, reaction: 'none' | 'like' | 'dislike') {
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), { reaction });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

export async function updateUserMessageContent(chatId: string, messageId: string, content: string) {
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      content: content.slice(0, 39000),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

// ---- Memories CRUD ----
export async function listMemories(uid: string): Promise<UserMemory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'memories'), where('userId', '==', uid), limit(60)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          fact: data.fact,
          category: data.category,
          sourceChatId: data.sourceChatId,
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        } as UserMemory;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'memories');
  }
}

export async function addMemory(
  uid: string,
  fact: string,
  category: UserMemory['category'],
  sourceChatId?: string
): Promise<UserMemory> {
  const id = makeSafeId('mem');
  const payload: Record<string, unknown> = {
    userId: uid,
    fact: fact.trim().slice(0, 600),
    category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (sourceChatId) payload.sourceChatId = sourceChatId.slice(0, 128);
  try {
    await setDoc(doc(db, 'memories', id), payload);
    const now = Date.now();
    return {
      id,
      userId: uid,
      fact: String(payload.fact),
      category,
      sourceChatId,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `memories/${id}`);
  }
}

export async function updateMemory(memoryId: string, fact: string, category: UserMemory['category']) {
  try {
    await updateDoc(doc(db, 'memories', memoryId), {
      fact: fact.trim().slice(0, 600),
      category,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memories/${memoryId}`);
  }
}

export async function deleteMemory(memoryId: string) {
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `memories/${memoryId}`);
  }
}

// ---- Projects CRUD ----
export async function listProjects(uid: string): Promise<ProjectSpace[]> {
  try {
    const snap = await getDocs(query(collection(db, 'projects'), where('userId', '==', uid), limit(40)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          name: data.name,
          description: data.description || '',
          color: data.color || '#8b5cf6',
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        } as ProjectSpace;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function createProject(
  uid: string,
  name: string,
  description: string,
  color = '#8b5cf6'
): Promise<ProjectSpace> {
  const id = makeSafeId('proj');
  try {
    await setDoc(doc(db, 'projects', id), {
      userId: uid,
      name: name.trim().slice(0, 120),
      description: description.trim().slice(0, 800),
      color: color.slice(0, 32),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return { id, userId: uid, name: name.trim(), description: description.trim(), color, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${id}`);
  }
}

export async function deleteProject(projectId: string) {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

// ---- Skills CRUD ----
export async function listSkills(uid: string): Promise<SkillPackage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'skills'), where('userId', '==', uid), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          name: data.name,
          description: data.description || '',
          instructions: data.instructions || '',
          enabled: Boolean(data.enabled),
          fileCount: Number(data.fileCount || 0),
          scanStatus: data.scanStatus || 'safe',
          scanWarnings: Array.isArray(data.scanWarnings) ? data.scanWarnings : [],
          fileNames: Array.isArray(data.fileNames) ? data.fileNames : [],
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        } as SkillPackage;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'skills');
  }
}

export async function createSkill(
  uid: string,
  skill: Omit<SkillPackage, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>
): Promise<SkillPackage> {
  const id = makeSafeId('skill');
  try {
    await setDoc(doc(db, 'skills', id), {
      userId: uid,
      name: skill.name.slice(0, 120),
      description: skill.description.slice(0, 600),
      instructions: skill.instructions.slice(0, 15500),
      enabled: skill.scanStatus !== 'blocked' ? Boolean(skill.enabled) : false,
      fileCount: Math.max(0, Math.min(500, skill.fileCount)),
      scanStatus: skill.scanStatus,
      scanWarnings: (skill.scanWarnings || []).slice(0, 25),
      fileNames: (skill.fileNames || []).slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return { id, userId: uid, ...skill, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `skills/${id}`);
  }
}

export async function toggleSkill(skillId: string, enabled: boolean) {
  try {
    await updateDoc(doc(db, 'skills', skillId), { enabled, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `skills/${skillId}`);
  }
}

export async function deleteSkill(skillId: string) {
  try {
    await deleteDoc(doc(db, 'skills', skillId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `skills/${skillId}`);
  }
}

// ---- Library CRUD ----
export async function listLibraryItems(uid: string): Promise<LibraryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'library'), where('userId', '==', uid), limit(80)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          name: data.name,
          mimeType: data.mimeType,
          size: Number(data.size || 0),
          kind: data.kind,
          storageUrl: data.storageUrl,
          contentPreview: data.contentPreview,
          chatId: data.chatId,
          projectId: data.projectId,
          createdAtMs: toMs(data.createdAt),
        } as LibraryItem;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'library');
  }
}

export async function addLibraryItem(
  uid: string,
  item: Omit<LibraryItem, 'id' | 'userId' | 'createdAtMs'>
): Promise<LibraryItem> {
  const id = makeSafeId('file');
  const payload: Record<string, unknown> = {
    userId: uid,
    name: item.name.slice(0, 180),
    mimeType: item.mimeType.slice(0, 120),
    size: Math.max(0, Math.min(50000000, Math.floor(item.size))),
    kind: item.kind,
    createdAt: serverTimestamp(),
  };
  if (item.storageUrl && item.storageUrl.length <= 980) payload.storageUrl = item.storageUrl;
  if (item.contentPreview) payload.contentPreview = item.contentPreview.slice(0, 7800);
  if (item.chatId) payload.chatId = item.chatId.slice(0, 128);
  if (item.projectId) payload.projectId = item.projectId.slice(0, 128);
  try {
    await setDoc(doc(db, 'library', id), payload);
    return { id, userId: uid, ...item, createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `library/${id}`);
  }
}

export async function deleteLibraryItem(fileId: string) {
  try {
    await deleteDoc(doc(db, 'library', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `library/${fileId}`);
  }
}

// ---- Images CRUD ----
export async function listGeneratedImages(uid: string): Promise<GeneratedImage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'images'), where('userId', '==', uid), limit(60)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          prompt: data.prompt,
          imageUrl: data.imageUrl,
          aspectRatio: data.aspectRatio,
          chatId: data.chatId,
          createdAtMs: toMs(data.createdAt),
        } as GeneratedImage;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'images');
  }
}

export async function addGeneratedImage(
  uid: string,
  img: Omit<GeneratedImage, 'id' | 'userId' | 'createdAtMs'>
): Promise<GeneratedImage | null> {
  if (!img.imageUrl || img.imageUrl.length > 980) return null;
  const id = makeSafeId('img');
  try {
    await setDoc(doc(db, 'images', id), {
      userId: uid,
      prompt: img.prompt.slice(0, 1000),
      imageUrl: img.imageUrl,
      aspectRatio: (img.aspectRatio || '1:1').slice(0, 16),
      chatId: img.chatId ? img.chatId.slice(0, 128) : '',
      createdAt: serverTimestamp(),
    });
    return { id, userId: uid, ...img, createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `images/${id}`);
  }
}

export async function deleteGeneratedImage(imageId: string) {
  try {
    await deleteDoc(doc(db, 'images', imageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `images/${imageId}`);
  }
}

// ---- Shared Chats ----
export async function createShareLink(
  uid: string,
  title: string,
  messages: Array<{ role: string; content: string }>
): Promise<string> {
  const id = makeSafeId('share');
  try {
    await setDoc(doc(db, 'shares', id), {
      userId: uid,
      title: title.slice(0, 160),
      messages: messages.slice(0, 100).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content.slice(0, 5000),
      })),
      createdAt: serverTimestamp(),
    });
    return `${window.location.origin}/?share=${id}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shares/${id}`);
  }
}

export async function fetchSharedChat(shareId: string): Promise<{ title: string; messages: Array<{ role: string; content: string }> } | null> {
  if (!/^[a-zA-Z0-9_\-]+$/.test(shareId)) return null;
  try {
    const snap = await getDoc(doc(db, 'shares', shareId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      title: d.title || 'Sembang Dikongsi',
      messages: Array.isArray(d.messages) ? d.messages : [],
    };
  } catch {
    return null;
  }
}

// ---- Real Account & User Data Deletion ----
export async function deleteUserAccountData(uid: string): Promise<{
  deletedDocs: number;
  deletedAuth: boolean;
  requiresRecentLogin: boolean;
}> {
  let deletedDocs = 0;

  // Delete all chat threads and their messages
  const chatsSnap = await getDocs(query(collection(db, 'chats'), where('userId', '==', uid), limit(100)));
  for (const chatDoc of chatsSnap.docs) {
    const msgsSnap = await getDocs(
      query(collection(db, 'chats', chatDoc.id, 'messages'), where('userId', '==', uid), limit(200))
    );
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((m) => {
      batch.delete(m.ref);
      deletedDocs += 1;
    });
    batch.delete(chatDoc.ref);
    deletedDocs += 1;
    await batch.commit();
  }

  // Delete user-scoped top-level collections
  const collections = ['memories', 'projects', 'skills', 'library', 'images', 'shares'];
  for (const colName of collections) {
    const snap = await getDocs(query(collection(db, colName), where('userId', '==', uid), limit(150)));
    if (snap.empty) continue;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.delete(d.ref);
      deletedDocs += 1;
    });
    await batch.commit();
  }

  // Delete profile doc
  try {
    await deleteDoc(doc(db, 'users', uid));
    deletedDocs += 1;
  } catch {
    // ignore if profile doc already absent
  }

  // Delete Firebase Auth account if signed in as matching user
  let deletedAuth = false;
  let requiresRecentLogin = false;
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid) {
    try {
      await deleteUser(currentUser);
      deletedAuth = true;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        requiresRecentLogin = true;
      } else {
        throw err;
      }
    }
  }

  return { deletedDocs, deletedAuth, requiresRecentLogin };
}

