import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Archive,
  ArrowUp,
  AudioLines,
  Brain,
  Briefcase,
  Camera,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Globe,
  History,
  Image as ImageIcon,
  Lock,
  Menu,
  Mic,
  MicOff,
  MoreVertical,
  Paperclip,
  Pencil,
  Pin,
  Plug,
  Plus,
  Search,
  Settings,
  Share2,
  Sliders,
  Smartphone,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_AI_PROVIDERS,
  FREE_CONNECTORS,
  VOICE_PERSONAS,
  type AIProviderId,
  type AIProviderInfo,
  type AttachmentItem,
  type ChatMessage,
  type ChatThread,
  type GeneratedImage,
  type LibraryItem,
  type ProjectSpace,
  type SettingsTab,
  type SidebarView,
  type SkillPackage,
  type UserMemory,
  type UserProfile,
} from './shared/types';
import {
  addGeneratedImage,
  addLibraryItem,
  addMemory,
  auth,
  createChatThread,
  createProject,
  createShareLink,
  createSkill,
  deleteChatThread,
  deleteGeneratedImage,
  deleteLibraryItem,
  deleteMemory,
  deleteProject,
  deleteSkill,
  deleteUserAccountData,
  fetchSharedChat,
  getOrCreateProfile,
  hashPin,
  listChatMessages,
  listGeneratedImages,
  listLibraryItems,
  listMemories,
  listProjects,
  listSkills,
  listUserChats,
  makeSafeId,
  saveChatMessage,
  signOutUser,
  testConnection,
  toggleSkill,
  updateChatThread,
  updateMessageReaction,
  updateUserMessageContent,
  updateUserProfile,
  uploadDataUrlToStorage,
} from './lib/firebase';
import { parseAssistantUIBlocks } from './lib/uiParser';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { BrandMark } from './components/BrandMark';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { InteractiveUIBlocks } from './components/InteractiveUIBlocks';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { AssistantOverlay } from './components/AssistantOverlay';
import { AuthModal } from './components/AuthModal';
import { CameraModal } from './components/CameraModal';
import {
  CustomizeView,
  ExploreView,
  HistoryView,
  ImagesView,
  LibraryView,
  ProjectsView,
  RemoteView,
} from './components/SecondaryViews';
import { SettingsView } from './components/SettingsView';

const DEFAULT_PROFILE: UserProfile = {
  userId: 'guest',
  displayName: 'Tetamu IMRAN AI',
  selectedVoice: 'perempuan_matang',
  memoryEnabled: true,
  overlayEnabled: true,
  isMinor: false,
  parentalConsentStatus: 'not_required',
  customInstruction: '',
  nickname: '',
};

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isIOS, install } = usePWAInstall();

  // Auth & Profile
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Navigation & UI
  const [view, setView] = useState<SidebarView>('chat');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Data Collections
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [memories, setMemories] = useState<UserMemory[]>([]);
  const [projects, setProjects] = useState<ProjectSpace[]>([]);
  const [skills, setSkills] = useState<SkillPackage[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [images, setImages] = useState<GeneratedImage[]>([]);

  // Composer State
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [deepThinking, setDeepThinking] = useState(false);
  const [activeConnectors, setActiveConnectors] = useState<string[]>(
    FREE_CONNECTORS.map((c) => c.id)
  );
  const [aiProviders, setAiProviders] = useState<AIProviderInfo[]>(DEFAULT_AI_PROVIDERS);
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>(() => {
    try {
      const saved = localStorage.getItem('imran_ai_provider') as AIProviderId | null;
      if (saved && DEFAULT_AI_PROVIDERS.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [pluginMenuOpen, setPluginMenuOpen] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [dictating, setDictating] = useState(false);

  // Modals
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [pinModal, setPinModal] = useState<{ mode: 'lock' | 'unlock'; chatId: string } | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [userActionSheet, setUserActionSheet] = useState<ChatMessage | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [selectTextModal, setSelectTextModal] = useState<string | null>(null);
  const [sharedView, setSharedView] = useState<{ title: string; messages: Array<{ role: string; content: string }> } | null>(null);
  const [unlockedChats, setUnlockedChats] = useState<Record<string, boolean>>({});
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  // Boot Firestore connection check & check shared link query param
  useEffect(() => {
    testConnection();
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share');
    if (shareId) {
      fetchSharedChat(shareId).then((res) => {
        if (res) setSharedView(res);
      });
    }
  }, []);

  // Auth listener & load isolated user workspace from Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(DEFAULT_PROFILE);
        return;
      }
      try {
        const [prof, chatList, memList, projList, skillList, libList, imgList] =
          await Promise.all([
            getOrCreateProfile(user.uid, {
              displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna',
              email: user.email,
              photoURL: user.photoURL,
            }),
            listUserChats(user.uid),
            listMemories(user.uid),
            listProjects(user.uid),
            listSkills(user.uid),
            listLibraryItems(user.uid),
            listGeneratedImages(user.uid),
          ]);
        setProfile(prof);
        setChats(chatList);
        setMemories(memList);
        setProjects(projList);
        setSkills(skillList);
        setLibrary(libList);
        setImages(imgList);
      } catch (err) {
        console.error('Gagal memuat data pengguna:', err);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    fetch('/api/ai-providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.providers) && data.providers.length > 0) {
          setAiProviders(data.providers);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSelectProvider = (id: AIProviderId) => {
    setSelectedProvider(id);
    try {
      localStorage.setItem('imran_ai_provider', id);
    } catch {
      // ignore storage errors
    }
    const meta = aiProviders.find((p) => p.id === id);
    if (meta) {
      if (id !== 'auto' && !meta.configured) {
        showToast(`${meta.name} belum ada Secret — sandaran percuma automatik akan digunakan.`);
      } else {
        showToast(`Penyambung AI ditukar ke ${meta.shortLabel}.`);
      }
    }
  };

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const activeMessages = useMemo(() => {
    const list = activeChatId ? messagesByChat[activeChatId] || [] : [];
    if (!inChatSearch.trim()) return list;
    const q = inChatSearch.toLowerCase();
    return list.filter((m) => m.content.toLowerCase().includes(q));
  }, [activeChatId, messagesByChat, inChatSearch]);

  useEffect(() => {
    if (view === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length, sending, view]);

  const openChatThread = async (chatId: string) => {
    const target = chats.find((c) => c.id === chatId);
    if (target?.locked && !unlockedChats[chatId]) {
      setPinValue('');
      setPinModal({ mode: 'unlock', chatId });
      return;
    }
    setActiveChatId(chatId);
    setView('chat');
    setSidebarOpen(false);
    setChatMenuOpen(false);
    if (firebaseUser && !messagesByChat[chatId]) {
      try {
        const msgs = await listChatMessages(firebaseUser.uid, chatId);
        setMessagesByChat((prev) => ({ ...prev, [chatId]: msgs }));
      } catch {
        // ignore
      }
    }
  };

  const startNewChat = () => {
    setActiveChatId(null);
    setView('chat');
    setSidebarOpen(false);
    setChatMenuOpen(false);
    setInChatSearchOpen(false);
    setInChatSearch('');
    setAttachments([]);
    setInput('');
  };

  // Core send message pipeline (ChatGPT-immediate, always-on search, memory, skills, free connectors)
  const sendMessage = async (overrideText?: string, isOverlay = false): Promise<string> => {
    const text = (overrideText ?? input).trim();
    const currentAttachments = isOverlay ? [] : attachments;
    if (!text && currentAttachments.length === 0) return '';
    if (sending && !isOverlay) return '';

    if (!isOverlay) {
      setInput('');
      setAttachments([]);
      setPlusMenuOpen(false);
      setPluginMenuOpen(false);
      setSending(true);
    }

    let chatId = activeChatId;
    const isNewChat = !chatId;
    const titleSeed = (text || currentAttachments[0]?.name || 'Sembang Baharu').slice(0, 60);

    if (!chatId) {
      if (firebaseUser) {
        const created = await createChatThread(firebaseUser.uid, titleSeed);
        chatId = created.id;
        setChats((prev) => [created, ...prev]);
      } else {
        chatId = makeSafeId('local');
        const localThread: ChatThread = {
          id: chatId,
          userId: 'guest',
          title: titleSeed,
          pinned: false,
          locked: false,
          archived: false,
          lastPreview: text.slice(0, 100),
          messageCount: 0,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        setChats((prev) => [localThread, ...prev]);
      }
      if (!isOverlay) setActiveChatId(chatId);
    }

    const priorMsgs = messagesByChat[chatId] || [];
    const userMsg: ChatMessage = {
      id: makeSafeId('msg'),
      chatId,
      userId: firebaseUser?.uid || 'guest',
      role: 'user',
      content: text || `Lampiran fail: ${currentAttachments.map((a) => a.name).join(', ')}`,
      attachments: currentAttachments,
      createdAtMs: Date.now(),
    };

    if (!isOverlay) {
      setMessagesByChat((prev) => ({
        ...prev,
        [chatId!]: [...(prev[chatId!] || []), userMsg],
      }));
    }

    if (firebaseUser && !chatId.startsWith('local_')) {
      saveChatMessage(firebaseUser.uid, chatId, userMsg).catch(() => undefined);
    }

    let insertedStreamMsg = false;
    const aiMsgId = makeSafeId('msg');

    try {
      const enabledSkills = skills
        .filter((s) => s.enabled && s.scanStatus !== 'blocked')
        .map((s) => ({ name: s.name, instructions: s.instructions }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: priorMsgs.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          message: text,
          attachments: currentAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
            textContent: a.textContent,
          })),
          deepThinking,
          provider: selectedProvider,
          stream: !isOverlay,
          nickname: profile.nickname,
          customInstruction: profile.customInstruction,
          memories: profile.memoryEnabled
            ? memories.slice(0, 18).map((m) => ({ fact: m.fact, category: m.category }))
            : [],
          skills: enabledSkills,
          activeConnectors: FREE_CONNECTORS.filter((c) => activeConnectors.includes(c.id)).map(
            (c) => c.name
          ),
          isMinor: profile.isMinor,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        let errMessage = 'Gagal mendapatkan jawapan daripada AI.';
        if (contentType.includes('application/json')) {
          const errData = await res.json().catch(() => null);
          if (errData?.error) errMessage = String(errData.error);
        }
        throw new Error(errMessage);
      }

      let rawReplyText = '';
      let thinkingSummary: string | undefined;
      let searchPerformed = false;
      let sources: Array<{ url: string; title?: string }> = [];
      let providerLabel: string | undefined;

      const upsertAssistantMsg = (msg: ChatMessage) => {
        setMessagesByChat((prev) => {
          const list = prev[chatId!] || [];
          const idx = list.findIndex((m) => m.id === msg.id);
          if (idx >= 0) {
            const next = [...list];
            next[idx] = msg;
            return { ...prev, [chatId!]: next };
          }
          return { ...prev, [chatId!]: [...list, msg] };
        });
      };

      if (!isOverlay && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let doneReceived = false;

        const formatStreamingPreview = (accumulated: string) => {
          const fenceIdx = accumulated.search(/```imran-ui/i);
          if (fenceIdx >= 0) {
            const before = accumulated.slice(0, fenceIdx).trim();
            return before || 'Menyediakan paparan interaktif...';
          }
          return accumulated;
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            for (const line of lines) {
              const trimmedLine = line.trim();
              if (!trimmedLine.startsWith('data:')) continue;
              const jsonStr = trimmedLine.slice(5).trim();
              if (!jsonStr) continue;

              let evt: {
                type?: string;
                text?: string;
                thinkingSummary?: string;
                searchPerformed?: boolean;
                sources?: Array<{ url: string; title?: string }>;
                providerLabel?: string;
                error?: string;
              };
              try {
                evt = JSON.parse(jsonStr);
              } catch {
                continue;
              }

              if (evt.type === 'delta' && evt.text) {
                rawReplyText += evt.text;
                if (!insertedStreamMsg) {
                  insertedStreamMsg = true;
                  setSending(false);
                }
                const liveMsg: ChatMessage = {
                  id: aiMsgId,
                  chatId,
                  userId: firebaseUser?.uid || 'guest',
                  role: 'assistant',
                  content: formatStreamingPreview(rawReplyText),
                  reaction: 'none',
                  createdAtMs: Date.now(),
                };
                upsertAssistantMsg(liveMsg);
              } else if (evt.type === 'done') {
                doneReceived = true;
                rawReplyText = evt.text || rawReplyText;
                thinkingSummary = evt.thinkingSummary;
                searchPerformed = Boolean(evt.searchPerformed);
                sources = Array.isArray(evt.sources) ? evt.sources : [];
                providerLabel = evt.providerLabel;
              } else if (evt.type === 'error') {
                throw new Error(evt.error || 'Sambungan gagal.');
              }
            }
          }
        }

        if (!doneReceived && !rawReplyText.trim()) {
          throw new Error('Jawapan terputus sebelum selesai.');
        }
      } else {
        const data = await res.json();
        rawReplyText = data.text || '';
        thinkingSummary = data.thinkingSummary;
        searchPerformed = Boolean(data.searchPerformed);
        sources = Array.isArray(data.sources) ? data.sources : [];
        providerLabel = data.providerLabel;
      }

      const { cleanText, uiBlocks } = parseAssistantUIBlocks(rawReplyText);
      const finalContent = cleanText || rawReplyText || '';
      const aiMsg: ChatMessage = {
        id: aiMsgId,
        chatId,
        userId: firebaseUser?.uid || 'guest',
        role: 'assistant',
        content: finalContent,
        reaction: 'none',
        thinkingSummary,
        searchPerformed,
        sources,
        uiBlocks,
        providerLabel,
        createdAtMs: Date.now(),
      };

      if (!isOverlay) {
        upsertAssistantMsg(aiMsg);
      }

      // Persist thread update & assistant message
      const nextCount = priorMsgs.length + 2;
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                title: isNewChat ? titleSeed : c.title,
                lastPreview: finalContent.slice(0, 120),
                messageCount: nextCount,
                updatedAtMs: Date.now(),
              }
            : c
        )
      );

      if (firebaseUser && !chatId.startsWith('local_')) {
        saveChatMessage(firebaseUser.uid, chatId, aiMsg).catch(() => undefined);
        updateChatThread(chatId, {
          lastPreview: finalContent.slice(0, 120),
          messageCount: nextCount,
        }).catch(() => undefined);

        // Quiet long-term memory extraction
        if (profile.memoryEnabled && text.length > 18) {
          fetch('/api/memory/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userMessage: text, assistantMessage: cleanText }),
          })
            .then((r) => r.json())
            .then(async (ext) => {
              if (Array.isArray(ext.memories)) {
                for (const item of ext.memories) {
                  if (item?.fact && !memories.some((m) => m.fact.toLowerCase() === String(item.fact).toLowerCase())) {
                    const added = await addMemory(firebaseUser.uid, item.fact, item.category || 'context', chatId!);
                    setMemories((prev) => [added, ...prev]);
                  }
                }
              }
            })
            .catch(() => undefined);
        }
      }

      return finalContent;
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Sambungan gagal.';
      if (!isOverlay) {
        const failMsg: ChatMessage = {
          id: insertedStreamMsg ? aiMsgId : makeSafeId('msg'),
          chatId,
          userId: firebaseUser?.uid || 'guest',
          role: 'assistant',
          content: `Maaf, terdapat masalah sementara: ${errText} 😔`,
          createdAtMs: Date.now(),
        };
        setMessagesByChat((prev) => {
          const list = prev[chatId!] || [];
          const idx = list.findIndex((m) => m.id === failMsg.id);
          if (idx >= 0) {
            const next = [...list];
            next[idx] = failMsg;
            return { ...prev, [chatId!]: next };
          }
          return { ...prev, [chatId!]: [...list, failMsg] };
        });
      }
      return errText;
    } finally {
      if (!isOverlay) setSending(false);
    }
  };

  // File / photo upload handler
  const handleFilesSelected = async (files: FileList | null, kind: 'image' | 'file') => {
    if (!files || files.length === 0) return;
    const next: AttachmentItem[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      if (file.size > 8 * 1024 * 1024) {
        showToast(`Fail "${file.name}" melebihi had 8MB.`);
        continue;
      }
      const isImg = file.type.startsWith('image/');
      const isText = /\.(txt|md|json|csv|ts|tsx|js|jsx|py|html|css|sql|xml|yaml|yml)$/i.test(file.name);
      if (isText) {
        const textContent = await file.text();
        next.push({
          id: makeSafeId('att'),
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'file',
          textContent: textContent.slice(0, 12000),
        });
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        next.push({
          id: makeSafeId('att'),
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          kind: isImg ? 'image' : kind,
          dataUrl,
        });
      }
      if (firebaseUser) {
        addLibraryItem(firebaseUser.uid, {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          kind: 'upload',
          chatId: activeChatId || undefined,
        })
          .then((item) => setLibrary((prev) => [item, ...prev]))
          .catch(() => undefined);
      }
    }
    if (next.length > 0) setAttachments((prev) => [...prev, ...next].slice(0, 5));
    setPlusMenuOpen(false);
    setChatMenuOpen(false);
  };

  // Speech-to-text MIC button
  const toggleDictation = () => {
    if (dictating && speechRecRef.current) {
      speechRecRef.current.stop();
      setDictating(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setLiveVoiceOpen(true);
      return;
    }
    const rec = new SR();
    rec.lang = 'ms-MY';
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (event: { results: ArrayLike<{ 0: { transcript: string } }> }) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
    };
    rec.onend = () => setDictating(false);
    rec.onerror = () => setDictating(false);
    speechRecRef.current = rec;
    setDictating(true);
    rec.start();
  };

  // Read AI message aloud using selected persona
  const speakMessage = async (msg: ChatMessage) => {
    if (speakingMsgId === msg.id) {
      window.speechSynthesis?.cancel();
      setSpeakingMsgId(null);
      return;
    }
    const persona = VOICE_PERSONAS.find((v) => v.id === profile.selectedVoice) || VOICE_PERSONAS[3];
    setSpeakingMsgId(msg.id);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.content.slice(0, 600), voiceId: persona.id }),
      });
      const data = await res.json();
      if (!data.fallback && data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => setSpeakingMsgId(null);
        await audio.play();
        return;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(msg.content.slice(0, 600));
        u.lang = 'ms-MY';
        u.pitch = persona.pitch;
        u.rate = persona.rate;
        u.onend = () => setSpeakingMsgId(null);
        window.speechSynthesis.speak(u);
      } else {
        setSpeakingMsgId(null);
      }
    } catch {
      setSpeakingMsgId(null);
    }
  };

  // Share text helper
  const shareText = async (title: string, text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
      } else {
        await navigator.clipboard.writeText(text);
        showToast('Teks disalin untuk dikongsi!');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        showToast('Teks disalin untuk dikongsi!');
      } catch {
        // ignore
      }
    }
  };

  // Save profile helper
  const handleSaveProfile = async (updates: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...updates }));
    if (firebaseUser) {
      await updateUserProfile(firebaseUser.uid, updates).catch(() => undefined);
    }
  };

  // Generated image saved handler
  const handleImageGenerated = async (prompt: string, imageUrl: string, aspectRatio: string) => {
    let savedUrl = imageUrl;
    if (firebaseUser) {
      const storageUrl = await uploadDataUrlToStorage(firebaseUser.uid, 'images', 'generated.jpg', imageUrl);
      if (storageUrl) {
        savedUrl = storageUrl;
        addGeneratedImage(firebaseUser.uid, {
          prompt,
          imageUrl: storageUrl,
          aspectRatio,
          chatId: activeChatId || undefined,
        }).catch(() => undefined);
      }
    }
    setImages((prev) => [
      {
        id: makeSafeId('img'),
        userId: firebaseUser?.uid || 'guest',
        prompt,
        imageUrl: savedUrl,
        aspectRatio,
        createdAtMs: Date.now(),
      },
      ...prev,
    ]);
  };

  // Skill ZIP upload & scan
  const handleUploadSkillZip = async (name: string, description: string, file: File) => {
    const base64Zip = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const str = String(reader.result || '');
        resolve(str.split(',')[1] || '');
      };
      reader.onerror = () => reject(new Error('Gagal membaca fail ZIP.'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/skills/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64Zip, skillName: name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Imbasan fail ZIP gagal.');

    const payload = {
      name: name || data.name,
      description: description || 'Skill tersuai pengguna',
      instructions: data.instructions || '',
      enabled: data.scanStatus !== 'blocked',
      fileCount: Number(data.fileCount || 0),
      scanStatus: data.scanStatus as 'safe' | 'warning' | 'blocked',
      scanWarnings: Array.isArray(data.scanWarnings) ? data.scanWarnings : [],
      fileNames: Array.isArray(data.fileNames) ? data.fileNames : [],
    };
    if (firebaseUser) {
      const created = await createSkill(firebaseUser.uid, payload);
      setSkills((prev) => [created, ...prev]);
    } else {
      setSkills((prev) => [
        { id: makeSafeId('skill'), userId: 'guest', ...payload, createdAtMs: Date.now(), updatedAtMs: Date.now() },
        ...prev,
      ]);
    }
    showToast(
      data.scanStatus === 'blocked'
        ? 'Fail ZIP disekat kerana mengandungi kandungan berisiko.'
        : 'Skill berjaya diimbas dan disimpan!'
    );
  };

  // 3-dot Chat Menu actions
  const handleShareChat = async () => {
    setChatMenuOpen(false);
    if (!activeChat) return;
    const msgs = messagesByChat[activeChat.id] || [];
    if (firebaseUser && !activeChat.id.startsWith('local_')) {
      const url = await createShareLink(
        firebaseUser.uid,
        activeChat.title,
        msgs.map((m) => ({ role: m.role, content: m.content }))
      );
      await navigator.clipboard.writeText(url).catch(() => undefined);
      showToast('Pautan kongsi sembang berjaya disalin!');
    } else {
      await shareText(
        activeChat.title,
        msgs.map((m) => `${m.role === 'user' ? 'Anda' : 'IMRAN AI'}: ${m.content}`).join('\n\n')
      );
    }
  };

  const handleTogglePin = async () => {
    setChatMenuOpen(false);
    if (!activeChat) return;
    const next = !activeChat.pinned;
    setChats((prev) =>
      prev
        .map((c) => (c.id === activeChat.id ? { ...c, pinned: next } : c))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAtMs - a.updatedAtMs)
    );
    if (firebaseUser && !activeChat.id.startsWith('local_')) {
      await updateChatThread(activeChat.id, { pinned: next }).catch(() => undefined);
    }
    showToast(next ? 'Sembang dipin.' : 'Pin sembang dibatalkan.');
  };

  const handleArchiveChat = async () => {
    setChatMenuOpen(false);
    if (!activeChat) return;
    const next = !activeChat.archived;
    setChats((prev) => prev.map((c) => (c.id === activeChat.id ? { ...c, archived: next } : c)));
    if (firebaseUser && !activeChat.id.startsWith('local_')) {
      await updateChatThread(activeChat.id, { archived: next }).catch(() => undefined);
    }
    showToast(next ? 'Sembang diarkibkan.' : 'Sembang dikembalikan dari arkib.');
    if (next) setActiveChatId(null);
  };

  const handleDeleteChat = async (chatId: string) => {
    setChatMenuOpen(false);
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) setActiveChatId(null);
    if (firebaseUser && !chatId.startsWith('local_')) {
      await deleteChatThread(firebaseUser.uid, chatId).catch(() => undefined);
    }
    showToast('Sembang dipadam.');
  };

  const handlePinConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinModal || pinValue.length < 4) return;
    const digest = await hashPin(pinValue);
    if (pinModal.mode === 'lock') {
      if (!profile.lockPinHash) {
        await handleSaveProfile({ lockPinHash: digest });
      } else if (profile.lockPinHash !== digest) {
        showToast('PIN tidak sepadan dengan tetapan keselamatan anda.');
        return;
      }
      setChats((prev) => prev.map((c) => (c.id === pinModal.chatId ? { ...c, locked: true } : c)));
      if (firebaseUser && !pinModal.chatId.startsWith('local_')) {
        await updateChatThread(pinModal.chatId, { locked: true }).catch(() => undefined);
      }
      setUnlockedChats((p) => ({ ...p, [pinModal.chatId]: false }));
      showToast('Sembang dikunci dengan PIN.');
    } else {
      if (profile.lockPinHash && profile.lockPinHash !== digest) {
        showToast('PIN salah. Sila cuba lagi.');
        return;
      }
      setUnlockedChats((p) => ({ ...p, [pinModal.chatId]: true }));
      const targetId = pinModal.chatId;
      setPinModal(null);
      setPinValue('');
      setActiveChatId(targetId);
      setView('chat');
      return;
    }
    setPinModal(null);
    setPinValue('');
  };

  const handleAddToHomeScreen = async () => {
    setChatMenuOpen(false);
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') showToast('IMRAN AI sedang dipasang ke skrin utama!');
    } else if (isIOS) {
      showToast('Pada Safari: tekan ikon Kongsi > Add to Home Screen.');
    } else {
      showToast('Buka menu pelayar anda dan pilih "Add to Home Screen / Install app".');
    }
  };

  // Shared chat link view
  if (sharedView) {
    return (
      <div className="min-h-screen bg-[#09090b] px-4 py-10 text-zinc-100">
        <div className="mx-auto max-w-3xl">
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark size={30} />
              <div>
                <h1 className="text-lg font-semibold text-white">{sharedView.title}</h1>
                <p className="text-xs text-zinc-400">Dikongsi melalui IMRAN AI</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState({}, '', '/');
                setSharedView(null);
              }}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
            >
              Buka IMRAN AI
            </button>
          </div>
          <div className="space-y-4">
            {sharedView.messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl p-4 ${
                  m.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-violet-600/20 border border-violet-500/25 text-zinc-100'
                    : 'bg-[#13111c] border border-white/[0.06]'
                }`}
              >
                <MarkdownRenderer content={m.content} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const sidebarItems: Array<{ id: SidebarView; label: string; icon: React.ReactNode; action?: () => void }> = [
    { id: 'chat', label: 'Tambah sembang', icon: <SquarePen className="h-4 w-4" />, action: startNewChat },
    { id: 'history', label: 'Sejarah chat', icon: <History className="h-4 w-4" /> },
    { id: 'images', label: 'Imej', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'library', label: 'Pustaka', icon: <FolderOpen className="h-4 w-4" /> },
    { id: 'customize', label: 'Sesuaikan', icon: <Sliders className="h-4 w-4" /> },
    { id: 'projects', label: 'Projek', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'remote', label: 'Jarak jauh', icon: <Smartphone className="h-4 w-4" /> },
    { id: 'explore', label: 'Teroka', icon: <Compass className="h-4 w-4" /> },
  ];

  const recentChats = chats.filter((c) => !c.archived).slice(0, 10);

  return (
    <div className="flex h-screen h-[100dvh] w-full overflow-hidden bg-[#09090b] text-zinc-100">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files, 'file');
          e.target.value = '';
        }}
      />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files, 'image');
          e.target.value = '';
        }}
      />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (All 8 required Bahasa Melayu sections + recent chats + settings) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col border-r border-white/[0.06] bg-[#0c0a12] transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <button type="button" onClick={startNewChat} className="flex items-center gap-2.5">
            <BrandMark size={28} />
            <span className="text-[15px] font-semibold tracking-tight text-white">IMRAN AI</span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-0.5 px-2.5 py-2">
          {sidebarItems.map((item) => {
            const active = item.id === 'chat' ? view === 'chat' && !activeChatId : view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.action) item.action();
                  else {
                    setView(item.id);
                    setSidebarOpen(false);
                  }
                }}
                className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-sm transition ${
                  active
                    ? 'bg-violet-600/20 text-violet-100 font-medium'
                    : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <span className={active ? 'text-violet-300' : 'text-zinc-400'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3 flex-1 overflow-y-auto px-2.5">
          {recentChats.length > 0 && (
            <>
              <p className="px-3 pb-1.5 text-[11px] font-medium text-zinc-500">Perbualan terkini</p>
              <div className="space-y-0.5">
                {recentChats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => openChatThread(chat.id)}
                    className={`flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs transition ${
                      activeChatId === chat.id && view === 'chat'
                        ? 'bg-white/[0.07] text-white'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                    }`}
                  >
                    {chat.pinned && <Pin className="h-3 w-3 shrink-0 text-violet-400" />}
                    {chat.locked && <Lock className="h-3 w-3 shrink-0 text-amber-400" />}
                    <span className="truncate">{chat.title}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="border-t border-white/[0.06] p-2.5 space-y-1">
          <button
            type="button"
            onClick={() => {
              setSettingsTab('account');
              setView('settings');
              setSidebarOpen(false);
            }}
            className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-sm transition ${
              view === 'settings'
                ? 'bg-violet-600/20 text-violet-100'
                : 'text-zinc-300 hover:bg-white/[0.04]'
            }`}
          >
            <Settings className="h-4 w-4 text-zinc-400" />
            <span>Tetapan</span>
          </button>
          <button
            type="button"
            onClick={() => (firebaseUser ? (setSettingsTab('account'), setView('settings'), setSidebarOpen(false)) : setAuthModalOpen(true))}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left transition hover:bg-white/[0.04]"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-600/30 text-xs font-semibold text-violet-200">
              {profile.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white">
                {firebaseUser ? profile.displayName : 'Log masuk akaun'}
              </p>
              <p className="truncate text-[11px] text-zinc-500">
                {firebaseUser ? 'Firebase disegerakkan' : 'Mod tetamu'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Header */}
        <header className="relative z-20 flex h-14 shrink-0 items-center justify-between border-b border-white/[0.05] bg-[#09090b]/90 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-300 hover:bg-white/[0.06] lg:hidden"
              aria-label="Buka menu sisi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-white">
              {view === 'chat' ? (activeChat ? activeChat.title : 'IMRAN AI') : 'IMRAN AI'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLiveVoiceOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20"
              title="Buka Live Voice"
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Live Voice</span>
            </button>
            <button
              type="button"
              onClick={startNewChat}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
              title="Sembang baharu"
              aria-label="Sembang baharu"
            >
              <SquarePen className="h-4 w-4" />
            </button>
            {view === 'chat' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setChatMenuOpen((o) => !o)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
                  aria-label="Menu perbualan"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {chatMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setChatMenuOpen(false)} />
                    <div className="absolute right-0 top-11 z-40 w-56 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#13111c] p-1.5 text-xs shadow-2xl">
                      {[
                        { label: 'Kongsi sembang', icon: <Share2 className="h-3.5 w-3.5" />, onClick: handleShareChat, disabled: !activeChat },
                        { label: activeChat?.pinned ? 'Nyahpin sembang' : 'Pin sembang', icon: <Pin className="h-3.5 w-3.5" />, onClick: handleTogglePin, disabled: !activeChat },
                        {
                          label: 'Kunci sembang',
                          icon: <Lock className="h-3.5 w-3.5" />,
                          onClick: () => {
                            setChatMenuOpen(false);
                            if (activeChat) {
                              setPinValue('');
                              setPinModal({ mode: 'lock', chatId: activeChat.id });
                            }
                          },
                          disabled: !activeChat,
                        },
                        {
                          label: 'Tambah pada projek',
                          icon: <FolderPlus className="h-3.5 w-3.5" />,
                          onClick: () => {
                            setChatMenuOpen(false);
                            setProjectPickerOpen(true);
                          },
                          disabled: !activeChat,
                        },
                        {
                          label: 'Fail muat naik',
                          icon: <Paperclip className="h-3.5 w-3.5" />,
                          onClick: () => {
                            setChatMenuOpen(false);
                            fileInputRef.current?.click();
                          },
                        },
                        {
                          label: 'Cari dalam sembang',
                          icon: <Search className="h-3.5 w-3.5" />,
                          onClick: () => {
                            setChatMenuOpen(false);
                            setInChatSearchOpen((s) => !s);
                          },
                        },
                        { label: 'Tambah ke skrin utama', icon: <Download className="h-3.5 w-3.5" />, onClick: handleAddToHomeScreen },
                        { label: activeChat?.archived ? 'Nyaharkibkan' : 'Arkibkan', icon: <Archive className="h-3.5 w-3.5" />, onClick: handleArchiveChat, disabled: !activeChat },
                      ].map((m) => (
                        <button
                          key={m.label}
                          type="button"
                          disabled={m.disabled}
                          onClick={m.onClick}
                          className="flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-zinc-200 transition hover:bg-white/[0.06] disabled:opacity-35"
                        >
                          <span className="text-zinc-400">{m.icon}</span>
                          <span>{m.label}</span>
                        </button>
                      ))}
                      <div className="my-1 h-px bg-white/[0.07]" />
                      <button
                        type="button"
                        disabled={!activeChat}
                        onClick={() => activeChat && handleDeleteChat(activeChat.id)}
                        className="flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Padam</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </header>

        {!isOnline && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            <span>Tiada sambungan internet. Sesetengah ciri AI dan penyegerakan Firebase memerlukan internet.</span>
            <button
              type="button"
              onClick={() => {
                if (navigator.onLine) {
                  testConnection();
                  showToast('Sambungan dipulihkan.');
                } else {
                  window.location.reload();
                }
              }}
              className="rounded-lg bg-amber-500/20 px-3 py-1 font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Cuba Semula
            </button>
          </div>
        )}

        {/* Inline In-Chat Search */}
        {view === 'chat' && inChatSearchOpen && (
          <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#110f19] px-4 py-2">
            <Search className="h-4 w-4 text-zinc-400" />
            <input
              autoFocus
              value={inChatSearch}
              onChange={(e) => setInChatSearch(e.target.value)}
              placeholder="Cari perkataan dalam perbualan ini..."
              className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setInChatSearch('');
                setInChatSearchOpen(false);
              }}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto">
          {view === 'chat' && (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col px-4 pb-6 pt-6 sm:px-6">
              {activeMessages.length === 0 ? (
                <div className="my-auto flex flex-col items-center py-12 text-center">
                  <BrandMark size={56} />
                  <h1 className="mt-5 text-2xl font-semibold text-white sm:text-3xl [text-wrap:balance]">
                    Hai{profile.nickname ? `, ${profile.nickname}` : ''}! Apa kita nak buat hari ini?
                  </h1>
                  <p className="mt-2 max-w-lg text-sm text-zinc-400">
                    Sembang santai, cari maklumat semasa, jana gambar, buat kuiz interaktif, atau hasilkan dokumen PDF, Word, Excel dan kod.
                  </p>
                  <div className="mt-8 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
                    {[
                      'Cuaca Kuala Lumpur hari ini macam mana?',
                      'Buatkan kuiz 3 soalan sains angkasa interaktif',
                      'Jana gambar kota futuristik Malaysia waktu malam',
                      'Bina rangka laporan projek PDF yang boleh dimuat turun',
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => sendMessage(starter)}
                        className="rounded-2xl border border-white/[0.08] bg-[#13111c] px-4 py-3 text-left text-xs leading-relaxed text-zinc-300 transition hover:border-violet-500/40 hover:bg-violet-500/[0.08] hover:text-white"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6 pb-4">
                  {activeMessages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isEditing = editingMsgId === msg.id;

                    if (isUser) {
                      return (
                        <div key={msg.id} className="imran-fade-up flex flex-col items-end">
                          <div
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setUserActionSheet(msg);
                            }}
                            onTouchStart={() => {
                              longPressTimerRef.current = window.setTimeout(
                                () => setUserActionSheet(msg),
                                520
                              );
                            }}
                            onTouchEnd={() => {
                              if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                            }}
                            onTouchMove={() => {
                              if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                            }}
                            className="group relative max-w-[86%] rounded-3xl rounded-br-lg bg-violet-600/25 border border-violet-500/25 px-4 py-3 text-[15px] leading-relaxed text-zinc-100 sm:max-w-[75%]"
                          >
                            {isEditing ? (
                              <div className="space-y-2">
                                <textarea
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  rows={3}
                                  className="w-full min-w-[220px] rounded-xl border border-violet-400/40 bg-[#09090b] p-2.5 text-sm text-white focus:outline-none"
                                />
                                <div className="flex justify-end gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => setEditingMsgId(null)}
                                    className="rounded-lg px-2.5 py-1 text-zinc-400 hover:text-white"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const trimmed = editingText.trim();
                                      if (!trimmed) return;
                                      setMessagesByChat((prev) => ({
                                        ...prev,
                                        [msg.chatId]: (prev[msg.chatId] || []).map((m) =>
                                          m.id === msg.id ? { ...m, content: trimmed } : m
                                        ),
                                      }));
                                      if (firebaseUser && !msg.chatId.startsWith('local_')) {
                                        await updateUserMessageContent(msg.chatId, msg.id, trimmed).catch(() => undefined);
                                      }
                                      setEditingMsgId(null);
                                      showToast('Mesej dikemas kini.');
                                    }}
                                    className="rounded-lg bg-violet-600 px-3 py-1 font-medium text-white hover:bg-violet-500"
                                  >
                                    Simpan
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                {msg.attachments && msg.attachments.length > 0 && (
                                  <div className="mb-2 flex flex-wrap gap-2">
                                    {msg.attachments.map((att) =>
                                      att.dataUrl && att.kind !== 'file' ? (
                                        <img
                                          key={att.id}
                                          src={att.dataUrl}
                                          alt={att.name}
                                          className="h-24 w-24 rounded-xl object-cover border border-white/10"
                                        />
                                      ) : (
                                        <span key={att.id} className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 text-xs text-violet-200">
                                          <Paperclip className="h-3 w-3" />
                                          {att.name}
                                        </span>
                                      )
                                    )}
                                  </div>
                                )}
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                              </>
                            )}
                          </div>
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => setUserActionSheet(msg)}
                              className="mt-1 px-2 text-[11px] text-zinc-500 transition hover:text-zinc-300"
                            >
                              Tindakan mesej
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="imran-fade-up flex items-start gap-3">
                        <BrandMark size={28} className="mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          {msg.thinkingSummary && (
                            <details className="mb-2.5 rounded-xl border border-violet-500/15 bg-violet-500/[0.04] px-3.5 py-2 text-xs text-zinc-400">
                              <summary className="cursor-pointer font-medium text-violet-300">
                                Ringkasan pemikiran mendalam
                              </summary>
                              <p className="mt-2 whitespace-pre-wrap leading-relaxed">{msg.thinkingSummary}</p>
                            </details>
                          )}

                          <MarkdownRenderer content={msg.content} />

                          {msg.uiBlocks && msg.uiBlocks.length > 0 && (
                            <InteractiveUIBlocks
                              blocks={msg.uiBlocks}
                              onQuickReply={(reply) => sendMessage(reply)}
                              onImageGenerated={handleImageGenerated}
                              onFileSaved={(filename, mimeType, size, preview) => {
                                if (firebaseUser) {
                                  addLibraryItem(firebaseUser.uid, {
                                    name: filename,
                                    mimeType,
                                    size,
                                    kind: 'document',
                                    contentPreview: preview,
                                    chatId: msg.chatId,
                                  })
                                    .then((item) => setLibrary((p) => [item, ...p]))
                                    .catch(() => undefined);
                                }
                                showToast(`Fail "${filename}" berjaya dimuat turun!`);
                              }}
                            />
                          )}

                          {/* Verified Web Sources (only shown when real search returned links!) */}
                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-3 border-t border-white/[0.06] pt-2.5">
                              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                                <Globe className="h-3 w-3 text-violet-400" />
                                Sumber carian web semasa
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {msg.sources.map((src, i) => (
                                  <a
                                    key={i}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-[260px] items-center gap-1.5 truncate rounded-lg border border-white/[0.08] bg-[#13111c] px-2.5 py-1 text-[11px] text-violet-200 transition hover:border-violet-500/40"
                                  >
                                    <span className="truncate">{src.title || src.url.replace(/^https?:\/\//, '')}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0 text-zinc-500" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* AI Message Actions: Like, Dislike, Copy, Share, Read Aloud */}
                          <div className="mt-2.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const next = msg.reaction === 'like' ? 'none' : 'like';
                                setMessagesByChat((p) => ({
                                  ...p,
                                  [msg.chatId]: (p[msg.chatId] || []).map((m) =>
                                    m.id === msg.id ? { ...m, reaction: next } : m
                                  ),
                                }));
                                if (firebaseUser && !msg.chatId.startsWith('local_')) {
                                  await updateMessageReaction(msg.chatId, msg.id, next).catch(() => undefined);
                                }
                              }}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                                msg.reaction === 'like'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'
                              }`}
                              title="Suka"
                            >
                              <ThumbsUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const next = msg.reaction === 'dislike' ? 'none' : 'dislike';
                                setMessagesByChat((p) => ({
                                  ...p,
                                  [msg.chatId]: (p[msg.chatId] || []).map((m) =>
                                    m.id === msg.id ? { ...m, reaction: next } : m
                                  ),
                                }));
                                if (firebaseUser && !msg.chatId.startsWith('local_')) {
                                  await updateMessageReaction(msg.chatId, msg.id, next).catch(() => undefined);
                                }
                              }}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                                msg.reaction === 'dislike'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'
                              }`}
                              title="Tidak suka"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(msg.content).catch(() => undefined);
                                showToast('Jawapan disalin!');
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-200"
                              title="Salin"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => shareText('IMRAN AI', msg.content)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-200"
                              title="Kongsi"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => speakMessage(msg)}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                                speakingMsgId === msg.id
                                  ? 'bg-violet-500/20 text-violet-200'
                                  : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'
                              }`}
                              title="Dengar jawapan"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                            {msg.providerLabel && (
                              <span className="ml-1.5 text-[11px] text-zinc-500">
                                {msg.providerLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {sending && (
                    <div className="flex items-center gap-3">
                      <BrandMark size={28} />
                      <div className="flex items-center gap-1.5 text-sm text-zinc-400">
                        <span>{deepThinking ? 'Berfikir lebih mendalam...' : 'Sedang menyediakan jawapan...'}</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>
          )}

          {view === 'history' && (
            <HistoryView
              chats={chats}
              onOpenChat={openChatThread}
              onDeleteChat={handleDeleteChat}
              onNewChat={startNewChat}
            />
          )}

          {view === 'images' && (
            <ImagesView
              images={images}
              onImageGenerated={handleImageGenerated}
              onDeleteImage={async (id) => {
                setImages((p) => p.filter((x) => x.id !== id));
                if (firebaseUser) await deleteGeneratedImage(id).catch(() => undefined);
              }}
            />
          )}

          {view === 'library' && (
            <LibraryView
              items={library}
              onSaveItem={async (name, mimeType, size, kind, preview) => {
                if (firebaseUser) {
                  const created = await addLibraryItem(firebaseUser.uid, {
                    name,
                    mimeType,
                    size,
                    kind,
                    contentPreview: preview,
                  });
                  setLibrary((p) => [created, ...p]);
                } else {
                  setLibrary((p) => [
                    { id: makeSafeId('file'), userId: 'guest', name, mimeType, size, kind, contentPreview: preview, createdAtMs: Date.now() },
                    ...p,
                  ]);
                }
                showToast(`Fail "${name}" disimpan & dimuat turun!`);
              }}
              onDeleteItem={async (id) => {
                setLibrary((p) => p.filter((x) => x.id !== id));
                if (firebaseUser) await deleteLibraryItem(id).catch(() => undefined);
              }}
            />
          )}

          {view === 'customize' && (
            <CustomizeView
              profile={profile}
              memories={memories}
              skills={skills}
              onSaveProfile={handleSaveProfile}
              onAddMemory={async (fact, category) => {
                if (firebaseUser) {
                  const added = await addMemory(firebaseUser.uid, fact, category);
                  setMemories((p) => [added, ...p]);
                } else {
                  setMemories((p) => [
                    { id: makeSafeId('mem'), userId: 'guest', fact, category, createdAtMs: Date.now(), updatedAtMs: Date.now() },
                    ...p,
                  ]);
                }
                showToast('Memori disimpan!');
              }}
              onDeleteMemory={async (id) => {
                setMemories((p) => p.filter((x) => x.id !== id));
                if (firebaseUser) await deleteMemory(id).catch(() => undefined);
              }}
              onUploadSkillZip={handleUploadSkillZip}
              onToggleSkill={async (id, enabled) => {
                setSkills((p) => p.map((s) => (s.id === id ? { ...s, enabled } : s)));
                if (firebaseUser) await toggleSkill(id, enabled).catch(() => undefined);
              }}
              onDeleteSkill={async (id) => {
                setSkills((p) => p.filter((s) => s.id !== id));
                if (firebaseUser) await deleteSkill(id).catch(() => undefined);
              }}
            />
          )}

          {view === 'projects' && (
            <ProjectsView
              projects={projects}
              chats={chats}
              onCreateProject={async (name, description, color) => {
                if (firebaseUser) {
                  const created = await createProject(firebaseUser.uid, name, description, color);
                  setProjects((p) => [created, ...p]);
                } else {
                  setProjects((p) => [
                    { id: makeSafeId('proj'), userId: 'guest', name, description, color, createdAtMs: Date.now(), updatedAtMs: Date.now() },
                    ...p,
                  ]);
                }
                showToast('Projek baharu dicipta!');
              }}
              onDeleteProject={async (id) => {
                setProjects((p) => p.filter((x) => x.id !== id));
                if (firebaseUser) await deleteProject(id).catch(() => undefined);
              }}
              onOpenChat={openChatThread}
            />
          )}

          {view === 'remote' && (
            <RemoteView
              overlayEnabled={profile.overlayEnabled}
              onToggleOverlay={() => handleSaveProfile({ overlayEnabled: !profile.overlayEnabled })}
            />
          )}

          {view === 'explore' && (
            <ExploreView
              aiProviders={aiProviders}
              selectedProvider={selectedProvider}
              onSelectProvider={handleSelectProvider}
              onStartPrompt={(prompt) => {
                setView('chat');
                setActiveChatId(null);
                sendMessage(prompt);
              }}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              isAuthenticated={Boolean(firebaseUser)}
              emailVerified={Boolean(firebaseUser?.emailVerified)}
              profile={profile}
              initialTab={settingsTab}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={async () => {
                await signOutUser();
                setChats([]);
                setMessagesByChat({});
                setActiveChatId(null);
                setMemories([]);
                setProjects([]);
                setSkills([]);
                setLibrary([]);
                setImages([]);
                showToast('Anda telah log keluar.');
              }}
              onSaveProfile={handleSaveProfile}
              onClearLocalData={() => {
                localStorage.clear();
                showToast('Cache tempatan dikosongkan.');
              }}
              onDeleteAccount={async () => {
                if (!firebaseUser) {
                  localStorage.clear();
                  return { deletedAuth: false, requiresRecentLogin: false };
                }
                const result = await deleteUserAccountData(firebaseUser.uid);
                setChats([]);
                setMessagesByChat({});
                setActiveChatId(null);
                setMemories([]);
                setProjects([]);
                setSkills([]);
                setLibrary([]);
                setImages([]);
                localStorage.clear();
                if (result.deletedAuth) {
                  showToast('Akaun & data dipadam secara kekal.');
                }
                return {
                  deletedAuth: result.deletedAuth,
                  requiresRecentLogin: result.requiresRecentLogin,
                };
              }}
              onOpenCustomize={() => setView('customize')}
            />
          )}
        </main>

        {/* Bottom Chat Input Bar (All 9 requested buttons wired cleanly) */}
        {view === 'chat' && (
          <div className="shrink-0 bg-gradient-to-t from-[#09090b] via-[#09090b] to-transparent px-3 pb-3 pt-2 pb-safe sm:px-6">
            <div className="relative mx-auto max-w-3xl">
              {/* Plus Popover */}
              {plusMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setPlusMenuOpen(false)} />
                  <div className="absolute bottom-full left-0 z-30 mb-2 w-60 rounded-2xl border border-white/[0.1] bg-[#13111c] p-1.5 text-xs shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setCameraOpen(true);
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <Camera className="h-4 w-4 text-violet-300" />
                      <span>Kamera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <ImageIcon className="h-4 w-4 text-violet-300" />
                      <span>Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <Paperclip className="h-4 w-4 text-violet-300" />
                      <span>Fail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setPluginMenuOpen(true);
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <Plug className="h-4 w-4 text-violet-300" />
                      <span>Pemalam</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeepThinking((d) => !d);
                        setPlusMenuOpen(false);
                      }}
                      className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-3 text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Brain className="h-4 w-4 text-violet-300" />
                        Berfikir lebih dalam
                      </span>
                      {deepThinking && <Check className="h-3.5 w-3.5 text-violet-300" />}
                    </button>
                  </div>
                </>
              )}

              {/* Pemalam (Free Connectors) Popover */}
              {pluginMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setPluginMenuOpen(false)} />
                  <div className="absolute bottom-full left-0 z-30 mb-2 max-h-[70vh] w-80 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#13111c] p-3 text-xs shadow-2xl">
                    <p className="mb-1.5 font-semibold text-white">Penyambung AI Percuma</p>
                    <div className="mb-3 space-y-1 border-b border-white/[0.08] pb-2.5">
                      {aiProviders.map((p) => {
                        const selected = selectedProvider === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              handleSelectProvider(p.id);
                              setPluginMenuOpen(false);
                            }}
                            className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-left transition ${
                              selected ? 'bg-violet-500/[0.14]' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <div>
                              <p className="font-medium text-zinc-200">{p.name}</p>
                              <p className="text-[11px] text-zinc-500">{p.freeQuota}</p>
                            </div>
                            <span
                              className={`text-[11px] font-medium ${
                                selected
                                  ? 'text-violet-300'
                                  : p.configured
                                    ? 'text-emerald-400'
                                    : 'text-zinc-600'
                              }`}
                            >
                              {selected ? 'Dipilih' : p.configured ? 'Aktif' : 'Secret'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mb-2 font-semibold text-white">Pemalam Data Percuma</p>
                    <div className="space-y-1">
                      {FREE_CONNECTORS.map((c) => {
                        const on = activeConnectors.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setActiveConnectors((prev) =>
                                prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                              )
                            }
                            className="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-left hover:bg-white/[0.05]"
                          >
                            <div>
                              <p className="font-medium text-zinc-200">{c.name}</p>
                              <p className="text-[11px] text-zinc-500">{c.endpointLabel}</p>
                            </div>
                            <span className={`text-[11px] font-medium ${on ? 'text-violet-300' : 'text-zinc-600'}`}>
                              {on ? 'Aktif' : 'Mati'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="rounded-3xl border border-white/[0.1] bg-[#13111c] p-2.5 shadow-xl shadow-black/40 transition focus-within:border-violet-500/45">
                {/* Attachment previews */}
                {attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2 px-1">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-200"
                      >
                        {att.dataUrl && att.kind !== 'file' ? (
                          <img src={att.dataUrl} alt={att.name} className="h-6 w-6 rounded object-cover" />
                        ) : (
                          <Paperclip className="h-3.5 w-3.5 text-violet-300" />
                        )}
                        <span className="max-w-[140px] truncate">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachments((p) => p.filter((x) => x.id !== att.id))}
                          className="text-zinc-500 hover:text-rose-300"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  rows={1}
                  placeholder="Tanya apa saja kepada IMRAN AI..."
                  className="max-h-36 min-h-[42px] w-full resize-none bg-transparent px-2.5 py-2 text-[15px] text-white placeholder-zinc-500 focus:outline-none"
                />

                <div className="flex items-center justify-between gap-1 pt-1">
                  <div className="flex items-center gap-0.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen((o) => !o);
                        setPluginMenuOpen(false);
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/[0.07] hover:text-white"
                      title="Tambah lampiran & ciri"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraOpen(true)}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white sm:flex"
                      title="Kamera"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white sm:flex"
                      title="Foto"
                    >
                      <ImageIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white sm:flex"
                      title="Fail"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPluginMenuOpen((o) => !o);
                        setPlusMenuOpen(false);
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white"
                      title="Pemalam percuma"
                    >
                      <Plug className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeepThinking((d) => !d)}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs transition ${
                        deepThinking
                          ? 'bg-violet-600/25 text-violet-200 border border-violet-500/35'
                          : 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
                      }`}
                      title="Berfikir lebih dalam"
                    >
                      <Brain className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Berfikir</span>
                    </button>
                    <button
                      type="button"
                      onClick={startNewChat}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white sm:flex"
                      title="Sembang baharu"
                    >
                      <SquarePen className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleDictation}
                      className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                        dictating
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                      }`}
                      title={dictating ? 'Hentikan rakaman suara' : 'Cakap dengan mikrofon'}
                    >
                      {dictating ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={sending || (!input.trim() && attachments.length === 0)}
                      onClick={() => sendMessage()}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 text-white transition hover:bg-violet-500 disabled:bg-white/[0.08] disabled:text-zinc-500"
                      title="Hantar mesej"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 rounded-xl border border-amber-500/40 bg-amber-950/90 px-3.5 py-2 text-xs text-amber-100 shadow-lg">
          Mod luar talian — sambungan internet diperlukan untuk jawapan AI.
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="imran-fade-up fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-violet-500/35 bg-[#171324] px-4 py-2 text-xs font-medium text-violet-100 shadow-2xl">
          {toast}
        </div>
      )}

      {/* User Message Long-Press / Action Sheet (Share, Copy, Edit, Select Text) */}
      {userActionSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setUserActionSheet(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="imran-fade-up w-full max-w-xs overflow-hidden rounded-3xl border border-white/[0.1] bg-[#13111c] p-2 text-sm shadow-2xl"
          >
            <p className="px-3 py-2 text-xs text-zinc-500">Tindakan Mesej Anda</p>
            <button
              type="button"
              onClick={() => {
                shareText('Mesej IMRAN AI', userActionSheet.content);
                setUserActionSheet(null);
              }}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-zinc-100 hover:bg-white/[0.06]"
            >
              <Share2 className="h-4 w-4 text-violet-300" />
              Kongsi (Share)
            </button>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(userActionSheet.content).catch(() => undefined);
                showToast('Mesej disalin!');
                setUserActionSheet(null);
              }}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-zinc-100 hover:bg-white/[0.06]"
            >
              <Copy className="h-4 w-4 text-violet-300" />
              Salin (Copy)
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingMsgId(userActionSheet.id);
                setEditingText(userActionSheet.content);
                setUserActionSheet(null);
              }}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-zinc-100 hover:bg-white/[0.06]"
            >
              <Pencil className="h-4 w-4 text-violet-300" />
              Sunting (Edit)
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectTextModal(userActionSheet.content);
                setUserActionSheet(null);
              }}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-zinc-100 hover:bg-white/[0.06]"
            >
              <Copy className="h-4 w-4 text-violet-300" />
              Pilih Teks (Select Text)
            </button>
          </div>
        </div>
      )}

      {/* Select Text Modal */}
      {selectTextModal !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setSelectTextModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/[0.1] bg-[#13111c] p-5"
          >
            <h3 className="text-sm font-semibold text-white">Pilih Teks</h3>
            <textarea
              readOnly
              value={selectTextModal}
              rows={6}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-3 w-full rounded-xl border border-white/[0.1] bg-[#09090b] p-3 text-sm text-zinc-100 select-all focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setSelectTextModal(null)}
              className="mt-3 w-full min-h-[40px] rounded-xl bg-violet-600 text-xs font-medium text-white hover:bg-violet-500"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Project Picker Modal */}
      {projectPickerOpen && activeChat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setProjectPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#13111c] p-5"
          >
            <h3 className="text-sm font-semibold text-white">Tambah sembang pada projek</h3>
            <div className="mt-3 space-y-2">
              {projects.length === 0 ? (
                <p className="text-xs text-zinc-400">Belum ada projek. Cipta satu di menu Projek dahulu.</p>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={async () => {
                      setChats((prev) =>
                        prev.map((c) => (c.id === activeChat.id ? { ...c, projectId: p.id } : c))
                      );
                      if (firebaseUser && !activeChat.id.startsWith('local_')) {
                        await updateChatThread(activeChat.id, { projectId: p.id }).catch(() => undefined);
                      }
                      setProjectPickerOpen(false);
                      showToast(`Dipautkan ke projek "${p.name}".`);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-white/[0.08] px-3 text-left text-sm text-zinc-200 hover:bg-white/[0.05]"
                  >
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                    <span>{p.name}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PIN Lock / Unlock Modal */}
      {pinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handlePinConfirm}
            className="w-full max-w-xs rounded-3xl border border-violet-500/25 bg-[#13111c] p-5"
          >
            <h3 className="text-sm font-semibold text-white">
              {pinModal.mode === 'lock' ? 'Kunci Sembang' : 'Masukkan PIN Sembang'}
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              {pinModal.mode === 'lock' && !profile.lockPinHash
                ? 'Tetapkan PIN 4–8 digit pertama anda.'
                : 'Masukkan kod PIN 4–8 digit anda.'}
            </p>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={8}
              minLength={4}
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="mt-3 min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#09090b] px-4 text-center text-lg tracking-widest text-white focus:border-violet-400 focus:outline-none"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPinModal(null);
                  setPinValue('');
                }}
                className="flex-1 min-h-[40px] rounded-xl border border-white/[0.1] text-xs text-zinc-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={pinValue.length < 4}
                className="flex-1 min-h-[40px] rounded-xl bg-violet-600 text-xs font-medium text-white disabled:opacity-50"
              >
                Sahkan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modals & Floating Overlay */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(m) => m && showToast(m)}
      />
      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl, name) =>
          setAttachments((prev) => [
            ...prev,
            { id: makeSafeId('cam'), name, mimeType: 'image/jpeg', size: dataUrl.length, kind: 'camera', dataUrl },
          ])
        }
      />
      <LiveVoiceModal
        open={liveVoiceOpen}
        selectedVoice={profile.selectedVoice}
        onVoiceChange={(voiceId) => handleSaveProfile({ selectedVoice: voiceId })}
        onClose={() => setLiveVoiceOpen(false)}
      />
      <AssistantOverlay
        enabled={profile.overlayEnabled}
        onSendMessage={(text) => sendMessage(text, true)}
        onOpenLiveVoice={() => setLiveVoiceOpen(true)}
        onExpandFull={() => setView('chat')}
      />
    </div>
  );
}
