"use client";
import {atlasAccountHeaders} from "@/lib/account/native-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { App } from "@capacitor/app";
import {speakFree} from "@/lib/atlas-ai/free-voice";
import { ContinuousVoice } from "@/lib/atlas-ai/continuous-voice";
import { VoiceSession } from "@/lib/atlas-ai/voice-session";
import ModelManager from "@/components/secret/ModelManager";
import { useMusicPlayer } from "@/lib/music/MusicPlayerContext";
import { isControlRestoreActive } from "@/lib/control-room/maintenance";
import { assembleLocalContext } from "@/lib/atlas-ai/context";
import {
  AtlasStore,
  type AtlasData,
  type Message,
} from "@/lib/atlas-ai/storage";
import {
  ActionGateway,
  type ActionProposal,
  type Permission,
} from "@/lib/atlas-ai/gateway";
import { createLocalAdapters } from "@/lib/atlas-ai/local-adapters";
import {
  AtlasNative,
  generateLocal,
  requireNativeTrust,
  runtimeStatus,
  type RuntimeStatus,
} from "@/lib/atlas-ai/native";
import {
  completeReminder,
  createReminder,
  deleteReminder,
  listReminders,
  type AtlasReminder,
} from "@/lib/atlas-ai/reminders";
import {
  loadPersonalityConfig,
  savePersonalityConfig,
  type AtlasPersonalityConfig,
  type ResponseLengthPref,
} from "@/lib/atlas-ai/personality";
import {
  deletePersistentMemory,
  loadPersistentMemories,
  resetPersistentMemories,
  savePersistentMemory,
  type PersistentMemoryItem,
} from "@/lib/atlas-ai/memory";
import {
  atlasWakeWordBridge,
  getEncryptedMemoriesNative,
  getVoiceLatencyMetricsNative,
  isWakeWordNativeSupported,
  saveEncryptedMemoriesNative,
  saveVoicePersonalityNative,
  type VoiceLatencyMetrics,
  type VoiceSessionStateName,
} from "@/lib/wakeword/atlasWakeWord";
import styles from "./atlas.module.css";
import AtlasAIUsage from "@/components/control-room/AtlasAIUsage";
import {ArrowLeft, AudioLines, History, Plus, Settings, Mic, Send, Sparkles, Square, Volume2, Cloud, Mountain, Image, Bookmark} from "lucide-react";
import Link from "next/link";
import {atlasQuickReply} from "@/lib/atlas-ai/quick-replies";
type OrbState = "idle" | "listening" | "thinking" | "speaking" | "error";
const permissionsList: Permission[] = [
  "music.read",
  "music.control",
  "finance.read",
  "finance.write",
  "trips.read",
  "trips.write",
  "reminders.read",
  "reminders.write",
  "control.read",
  "navigate",
];
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "The local operation failed.";

export default function AtlasPage() { return <AtlasContent />; }

function AtlasContent() {
  const router = useRouter();
  const player = useMusicPlayer();
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);
  const store = useRef(new AtlasStore());
  const gateway = useRef<ActionGateway | null>(null);
  const granted = useRef(new Set<Permission>());
  const unlocked = useRef(false);
  const opening = useRef<Promise<void> | null>(null);
  const voiceSession = useRef(new VoiceSession());
  const conversationVoice = useRef(new ContinuousVoice());
  const [continuous, setContinuous] = useState(false);
  const voiceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceHandler = useRef<(action:"answer"|"listen",token:number,text?:string)=>void>(()=>{});
  const clearVoiceTimer = useCallback(()=>{if(voiceTimer.current)clearTimeout(voiceTimer.current);voiceTimer.current=null;},[]);
  const stopContinuous = useCallback(()=>{conversationVoice.current.stop();clearVoiceTimer();setContinuous(false);},[clearVoiceTimer]);
  const [readReplies, setReadReplies] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [permissionState, setPermissionState] = useState(new Set<Permission>());
  const [data, setData] = useState<AtlasData | null>(null);
  const [exists, setExists] = useState<boolean | null>(null);

  const [active, setActive] = useState("");
  const [sessionSearch, setSessionSearch] = useState("");
  const [memorySearch, setMemorySearch] = useState("");
  const [selectedMemories, setSelectedMemories] = useState(new Set<string>());
  const [memoryDraft, setMemoryDraft] = useState("");
  const [editingMemory, setEditingMemory] = useState<string | undefined>();
  const [draft, setDraft] = useState("");
  const [stream, setStream] = useState("");
  const [limit, setLimit] = useState(30);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel,setPanel]=useState<"chat"|"history"|"settings">("chat");
  const [publicGuide,setPublicGuide]=useState(false);
  const messageEnd=useRef<HTMLDivElement>(null);
  const [state, setState] = useState<OrbState>("idle");
  const [runtime, setRuntime] = useState<RuntimeStatus | null>(null);
  const [voice, setVoice] = useState({
    recognition: false,
    speech: false,
    reason: "Offline voice requires the Android app.",
  });
  const [proposal, setProposal] = useState<ActionProposal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "conversation" | "memory";
    id: string;
  } | null>(null);
  const [actionKind, setActionKind] = useState("music.search");
  const [query, setQuery] = useState("");
  const [recordId, setRecordId] = useState("");
  const [extraId, setExtraId] = useState("");
  const [amount, setAmount] = useState("");

  const [reminders, setReminders] = useState<AtlasReminder[]>(() =>
    listReminders(false),
  );
  const [reminderDraft, setReminderDraft] = useState("");
  const [wakeVoiceState, setWakeVoiceState] =
    useState<VoiceSessionStateName>("IDLE");
  const [wakeTranscript, setWakeTranscript] = useState("");
  const [companionTraits, setCompanionTraits] =
    useState<AtlasPersonalityConfig>(() => loadPersonalityConfig());
  const [keystoreMemories, setKeystoreMemories] = useState<
    PersistentMemoryItem[]
  >([]);
  const [keystoreMemDraft, setKeystoreMemDraft] = useState("");
  const [latencyMetrics, setLatencyMetrics] =
    useState<VoiceLatencyMetrics | null>(null);
  const refreshReminders = useCallback(
    () => setReminders(listReminders(false)),
    [],
  );
  const refresh = useCallback(() => {
    if (unlocked.current) setData(store.current.snapshot());
  }, []);
  const cancelProposal = useCallback(() => {
    gateway.current?.revoke();
    setProposal(null);
  }, []);
  const stop = useCallback(() => {
    stopContinuous();
    voiceSession.current.stop();
    controller.current?.abort();
    if (Capacitor.isPluginAvailable("AtlasLocalAI"))
      void AtlasNative.stopVoice().catch(() => {});
    setState("idle");
  }, [stopContinuous]);
  const lock = useCallback(() => {
    stop();
    opening.current = null;
    unlocked.current = false;
    store.current.lock();
    gateway.current?.revoke();
    granted.current.clear();
    setPermissionState(new Set());
    setData(null);
    setDraft("");
    setMemoryDraft("");
    setStream("");
    setProposal(null);
    setDeleteTarget(null);
    setSelectedMemories(new Set());
    setTitle("");
    setQuery("");
    setRecordId("");
    setExtraId("");
    setAmount("");
    setError("");
    setBusy(false);
  }, [stop]);
  const unlock = useCallback((): Promise<void> => {
    if (opening.current) return opening.current;
    const pending = (async () => {
      await store.current.openDevice();
      unlocked.current = true;
      gateway.current = new ActionGateway(
        createLocalAdapters(
          () => playerRef.current,
          (href) => router.push(href),
        ),
        () => granted.current,
        requireNativeTrust,
        () => unlocked.current && !isControlRestoreActive(),
      );
      const first = store.current.sessions()[0];
      const id=first?.id??await store.current.create();
      refresh();
      setActive(id);
      setTitle(first?.title ?? "New conversation");
      setState("idle");
      setError("");
    })();
    opening.current = pending;
    return pending.finally(() => {
      if (opening.current === pending) opening.current = null;
    });
  }, [refresh, router]);

  useEffect(() => {
    const currentStore = store.current;
    let alive = true;
    let listener: PluginListenerHandle | undefined;
    let appListener: PluginListenerHandle | undefined;
    if (Capacitor.isNativePlatform())
      void App.addListener("appStateChange", (event) => {
        if (alive && !event.isActive) lock();
        else if (alive && event.isActive)
          void unlock().catch((e) => setError(errorText(e)));
      }).then((handle) => {
        if (alive) appListener = handle;
        else void handle.remove();
      });
    void unlock().catch((e) => {
      if (alive) setError(errorText(e));
    });
    void AtlasStore.exists()
      .then((value) => {
        if (alive) setExists(value);
      })
      .catch(() => {});
    void runtimeStatus()
      .then((value) => {
        if (alive) setRuntime(value);
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      });
    if (Capacitor.isPluginAvailable("AtlasLocalAI")) {
      void AtlasNative.voiceStatus()
        .then((value) => {
          if (alive) setVoice(value);
        })
        .catch(() => {});
      void AtlasNative.addListener("voice", (event) => {
        if (!alive || !unlocked.current) return;
        const loop=conversationVoice.current;
        if(loop.active){
          const action=loop.event(event.requestId,event.state,event.text,event.completed);
          if(action==="stop"){stopContinuous();setState("idle");if(event.error)setError(event.error);return;}
          if(action==="answer"||action==="listen"){clearVoiceTimer();voiceHandler.current(action,loop.current,event.text);return;}
          if(event.state==="idle"||event.state==="error")return;
        }
        if (event.text && voiceSession.current.accept(event.requestId))
          setDraft(event.text.slice(0, 8000));
        if (event.error) setError(event.error);
        if (
          ["idle", "listening", "thinking", "speaking", "error"].includes(
            event.state ?? "",
          )
        )
          setState(event.state as OrbState);
      }).then((handle) => {
        if (alive) listener = handle;
        else void handle.remove();
      });
    }
    const hide = () => {
      if (document.visibilityState === "hidden") lock();
      else if (!unlocked.current)
        void unlock().catch((e) => setError(errorText(e)));
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", lock);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", lock);
      conversationVoice.current.stop();clearVoiceTimer();
      controller.current?.abort();
      unlocked.current = false;
      currentStore.lock();
      gateway.current?.revoke();
      if (listener) void listener.remove();
      if (appListener) void appListener.remove();
      if (Capacitor.isPluginAvailable("AtlasLocalAI")) {
        void AtlasNative.stopVoice().catch(() => {});
        void AtlasNative.unload().catch(() => {});
      }
    };
  }, [lock, unlock,clearVoiceTimer,stopContinuous]);
  useEffect(() => {
    if (!isWakeWordNativeSupported()) return;
    let alive = true;
    const handles: PluginListenerHandle[] = [];
    void atlasWakeWordBridge
      .consumePendingNativeReminders()
      .then(({ reminders: pending }) => {
        for (const item of pending) {
          if (item.title) {
            try {
              createReminder(item.title);
            } catch {}
          }
        }
        if (alive) refreshReminders();
      });
    void atlasWakeWordBridge
      .getVoiceSessionStatus()
      .then((st) => {
        if (alive) setWakeVoiceState(st.state);
      })
      .catch(() => {});
    void loadPersistentMemories({
      getEncryptedMemories: getEncryptedMemoriesNative,
    })
      .then((items) => {
        if (alive) setKeystoreMemories(items);
      })
      .catch(() => {});
    void getVoiceLatencyMetricsNative()
      .then((m) => {
        if (alive && m) setLatencyMetrics(m);
      })
      .catch(() => {});
    void atlasWakeWordBridge
      .addVoiceLatencyMetricsListener((m) => {
        if (alive) setLatencyMetrics(m);
      })
      .then((h) => {
        if (!alive) void h?.remove();
        else if (h) handles.push(h);
      });
    void atlasWakeWordBridge
      .addVoiceSessionStateListener((ev) => {
        if (!alive) return;
        setWakeVoiceState(ev.state);
        if (
          ev.state === "COMMAND_LISTENING" ||
          ev.state === "FOLLOW_UP_LISTENING"
        )
          setState("listening");
        else if (ev.state === "THINKING" || ev.state === "TRANSCRIBING")
          setState("thinking");
        else if (ev.state === "SPEAKING") setState("speaking");
        else if (ev.state === "ERROR_RECOVERY") setState("error");
        else setState("idle");
        if (ev.state === "IDLE" || ev.state === "WAKE_LISTENING") {
          setWakeTranscript("");
          refreshReminders();
        }
      })
      .then((h) => {
        if (!alive) void h?.remove();
        else if (h) handles.push(h);
      });
    void atlasWakeWordBridge
      .addVoiceTranscriptListener((ev) => {
        if (alive && ev.text) setWakeTranscript(ev.text);
      })
      .then((h) => {
        if (!alive) void h?.remove();
        else if (h) handles.push(h);
      });
    return () => {
      alive = false;
      for (const h of handles) void h.remove();
    };
  }, [refreshReminders]);
  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (e) {
      if (unlocked.current || !data) {
        setError(errorText(e));
        setState("error");
      }
    } finally {
      setBusy(false);
    }
  }

  function switchSession(id: string, nextTitle: string) {
    stop();
    cancelProposal();
    setActive(id);
    setTitle(nextTitle);
    setPanel("chat");
    setLimit(30);
    setStream("");
    setSelectedMemories(new Set());
  }
  async function newSession() {
    const id = await store.current.create();
    refresh();
    switchSession(id, "New conversation");
    setPanel("chat");
  }
  async function send(regenerate = false, transcript?:string, loopToken?:number) {
    const text = (transcript??draft).trim();
    const loop=conversationVoice.current;
    if(loopToken!==undefined&&!loop.valid(loopToken))return;
    if ((!regenerate && !text) || !active) return;
    if(!regenerate&&loopToken===undefined&&/^(?:show|list|read|view) (?:me )?my (?:saved )?(?:trips|destinations)[?.! ]*$/i.test(text)){await readMyTrips();setDraft("");return;}
    const sessionId = active;
    if (!regenerate) {
      setDraft("");
      await store.current.append(sessionId, { role: "user", text });
      refresh();
    }
    if (!runtime?.available) {
      const answer=atlasQuickReply(text);
      if(unlocked.current) await store.current.append(sessionId,{role:"assistant",text:answer,status:"complete",memoryIds:[]});
      refresh();
      if(unlocked.current&&voice.speech&&(readReplies||loopToken!==undefined)){
        playerRef.current.pause();
        if(loopToken!==undefined){
          const id=crypto.randomUUID();
          if(loop.speak(loopToken,id)){armVoiceTimeout(loopToken,120000);setState("speaking");try{await speakFree(answer,id);}catch(e){stopContinuous();setError(errorText(e));}}
        }else await speakFree(answer).catch(e=>setError(errorText(e)));
      }
      return;
    }
    if(loopToken!==undefined&&!loop.valid(loopToken))return;
    const abort = new AbortController();
    controller.current = abort;
    const context = assembleLocalContext(
      store.current.snapshot(),
      sessionId,
      selectedMemories,
      regenerate,
    );
    const prompt = context.prompt+(loopToken!==undefined?"\nFor this spoken conversation, reply in two or three natural sentences, without markdown or stage directions.":"");
    let output = "";
    setState("thinking");
    setStream("");
    try {
      await generateLocal(prompt, abort.signal, (token) => {
        if (
          !abort.signal.aborted &&
          unlocked.current &&
          output.length < 24000
        ) {
          output = (output + token).slice(0, 24000);
          setStream(output);
        }
      });
      if (unlocked.current && output)
        await store.current.append(sessionId, {
          role: "assistant",
          text: output,
          memoryIds: context.memoryIds,
          status: abort.signal.aborted ? "interrupted" : "complete",
        });
      if (
        unlocked.current &&
        output &&
        !abort.signal.aborted &&
        (readReplies || loopToken!==undefined) &&
        voice.speech
      ) {
        playerRef.current.pause();
        if(loopToken!==undefined){
          const id=crypto.randomUUID();
          if(loop.speak(loopToken,id)){
            armVoiceTimeout(loopToken,120000);
            setState("speaking");
            try{await speakFree(output.slice(0,1600),id);}catch(e){stopContinuous();setError(errorText(e));}
          }
        }else await speakFree(output).catch((e)=>setError(errorText(e)));
      }
    } catch (e) {
      if(loopToken!==undefined)stopContinuous();
      if (unlocked.current && output)
        await store.current.append(sessionId, {
          role: "assistant",
          text: output,
          memoryIds: context.memoryIds,
          status: "interrupted",
        });
      if (unlocked.current) setError(errorText(e));
    } finally {
      if (controller.current === abort) controller.current = null;
      setStream("");
      if(!loop.active)setState("idle");
      if(loopToken!==undefined&&(!output||abort.signal.aborted)&&loop.valid(loopToken))stopContinuous();
      refresh();
    }
  }
  async function readMyTrips() {
    if(!active||!unlocked.current||!gateway.current)return;
    if(!granted.current.has("trips.read")){
      if(!window.confirm("Allow Atlas to read your saved trips on this device during this assistant session? Nothing is sent online."))return;
      granted.current.add("trips.read");setPermissionState(new Set(granted.current));
    }
    const session=active;
    const result=await gateway.current.request(session,{kind:"trips.list"});
    if(!unlocked.current)return;
    if(!Array.isArray(result.result))throw Error("Trips could not be read.");
    const rows=result.result as {title:string;destination:string;startDate:string;status:string}[];
    const reply=rows.length?"Here are your locally saved trips (up to 25):\n"+rows.map(t=>"• "+t.title+(t.destination!==t.title?" — "+t.destination:"")+(t.startDate?" · "+t.startDate:"")).join("\n")+"\n\nOpen Trips to manage dates or add a memory.":"No trips saved yet. Save a destination whenever you find a place worth visiting.";
    await store.current.append(session,{role:"user",text:"Show my saved trips"});
    await store.current.append(session,{role:"assistant",text:reply,status:"complete",memoryIds:[]});
    refresh();
    if(readReplies&&voice.speech&&unlocked.current){playerRef.current.pause();await speakFree(reply.slice(0,1600)).catch(e=>setError(errorText(e)));}
  }
  async function sendPrivateCloud() {
    const text=draft.trim(), sessionId=active;
    if(!sessionId||!text||text.length>2000)return;
    if(!confirm("Send only this message to your configured private CompactifAI provider? Paid text request. No saved memories or other conversations are sent."))return;
    await requireNativeTrust();
    if(!unlocked.current)return;
    const abort=new AbortController();controller.current=abort;
    setState("thinking");
    try{
      const r=await fetch("/api/account/ai",{method:"POST",headers:{"Content-Type":"application/json","X-Atlas-Account":"1",...atlasAccountHeaders()},body:JSON.stringify({task:"chat",consent:"compactifai-v1",text}),signal:abort.signal});
      if(!r.ok)throw Error("Private AI unavailable. Sign in, check your settings, or use the local model. Nothing was sent to another provider.");
      const result=await r.json();
      if(result.provider!=="carina"||typeof result.answer!=="string")throw Error("Private response unavailable.");
      if(abort.signal.aborted||!unlocked.current)return;
      await store.current.append(sessionId,{role:"user",text});
      await store.current.append(sessionId,{role:"assistant",text:result.answer,status:"complete",memoryIds:[]});
      setDraft("");refresh();
      if(readReplies&&voice.speech){playerRef.current.pause();await speakFree(result.answer).catch(()=>{});}
    }finally{if(controller.current===abort)controller.current=null;setState("idle");}
  }
  async function summarize() {
    if (!active || !runtime?.available)
      throw new Error("A local model is required for summarization.");
    const context = assembleLocalContext(
      store.current.snapshot(),
      active,
      new Set(),
    );
    const abort = new AbortController();
    controller.current = abort;
    const sessionId = active;
    let output = "";
    setState("thinking");
    try {
      await generateLocal(
        "Summarize this conversation faithfully. Do not invent facts or execute actions. Return only a concise summary.\n" +
          context.prompt,
        abort.signal,
        (token) => {
          if (!abort.signal.aborted && unlocked.current) {
            output = (output + token).slice(0, 12000);
            setStream(output);
          }
        },
      );
      if (!abort.signal.aborted && unlocked.current && output)
        await store.current.append(sessionId, {
          role: "notice",
          text: "Local model summary (recent bounded context):\n" + output,
        });
    } finally {
      if (controller.current === abort) controller.current = null;
      setStream("");
      setState("idle");
      refresh();
    }
  }
  function armVoiceTimeout(token:number,ms:number){
    clearVoiceTimer();voiceTimer.current=setTimeout(()=>{
      if(conversationVoice.current.valid(token)){stop();setError("Voice session timed out. Tap Talk to start again.");}
    },ms);
  }
  async function loopListen(token:number){
    if(!conversationVoice.current.valid(token)||!unlocked.current||document.hidden)return;
    await requireNativeTrust();
    if(!conversationVoice.current.valid(token)||!unlocked.current||document.hidden)return;
    const id=crypto.randomUUID();
    if(!conversationVoice.current.listen(token,id))return;
    playerRef.current.pause();setState("listening");armVoiceTimeout(token,30000);
    await AtlasNative.listen({requestId:id});
  }
  voiceHandler.current=(action,token,text)=>{
    const task=action==="answer"?async()=>{armVoiceTimeout(token,120000);await send(false,text,token);}:()=>loopListen(token);
    void run(async()=>{try{await task();}catch(e){if(conversationVoice.current.valid(token))stop();throw e;}});
  };
  async function startContinuous(){
    if(!active||!voice.recognition||!voice.speech)throw Error("Enable offline microphone and voice support in Settings first.");
    await requireNativeTrust();
    if(!unlocked.current||document.hidden)return;
    const token=conversationVoice.current.start();setContinuous(true);
    try{await loopListen(token);}catch(e){stop();throw e;}
  }
  async function voiceAction(speakText?: string) {
    if(conversationVoice.current.active)stop();
    if (!Capacitor.isPluginAvailable("AtlasLocalAI"))
      throw new Error(
        "Offline voice is available only in a supported Android build.",
      );
    playerRef.current.pause(); // Explicitly interrupt Music; never resume it unexpectedly.
    if (speakText) await speakFree(speakText);
    else await AtlasNative.listen({ requestId: voiceSession.current.begin() });
  }
  function actionInput() {
    switch (actionKind) {
      case "music.search":
      case "trips.search":
        return { kind: actionKind, query };
      case "music.play":
      case "music.playlist":
      case "trips.itinerary":
      case "trips.open":
        return { kind: actionKind, id: recordId };
      case "finance.expense":
        return {
          kind: actionKind,
          accountId: recordId,
          amountPaise: Math.round(Number(amount) * 100),
          description: query,
        };
      case "finance.categorize":
        return { kind: actionKind, id: recordId, categoryId: extraId };
      case "trips.editTitle":
        return {
          kind: actionKind,
          tripId: recordId,
          dayId: extraId,
          title: query,
        };
      case "navigate":
        return { kind: actionKind, section: query };
      default:
        return { kind: actionKind };
    }
  }
  async function requestAction() {
    if (!gateway.current || !active)
      throw new Error("Create or open a conversation first.");
    cancelProposal();
    const result = await gateway.current.request(active, actionInput());
    if (result.proposal) setProposal(result.proposal);
    else if (unlocked.current) {
      await store.current.append(active, {
        role: "notice",
        text: `Local action result\n${JSON.stringify(result.result, null, 2).slice(0, 28000)}`,
      });
      refresh();
    }
  }
  const sessions = (data?.conversations ?? [])
    .filter((c) =>
      `${c.title} ${c.messages.map((m) => m.text).join(" ")}`
        .toLocaleLowerCase()
        .includes(sessionSearch.toLocaleLowerCase()),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((c) => ({ ...c, count: c.messages.length }));
  const conversation = data?.conversations.find((c) => c.id === active);
  const messages: Message[] = conversation?.messages.slice(-limit) ?? [];
  const memories =
    data?.memories.filter((m) =>
      m.text.toLocaleLowerCase().includes(memorySearch.toLocaleLowerCase()),
    ) ?? [];
  useEffect(()=>{if(panel==="chat")messageEnd.current?.scrollIntoView({block:"nearest"});},[messages.length,panel]);
  useEffect(()=>{const back=(e:Event)=>{if(panel!=="chat"){e.preventDefault();setPanel("chat");}else if(continuous||state==="listening"||state==="speaking"||state==="thinking"){e.preventDefault();stop();}};window.addEventListener("atlas:back",back);return()=>window.removeEventListener("atlas:back",back);},[panel,continuous,state,stop]);
  return (
    <main className={styles.shell} data-atlas-chat>
      <header className={styles.header}>
        <button className={styles.iconButton} aria-label="Back to Trips" onClick={()=>{lock();router.push("/secret/vault");}}><ArrowLeft size={21}/></button>
        <div className={styles.identity}><span><Sparkles size={21}/></span><div><h1>Atlas AI</h1><small>{runtime?.available?"On-device model":"Local tools · private AI optional"}</small></div></div>
        <button className={styles.iconButton} aria-label="Conversation history" aria-pressed={panel==="history"} onClick={()=>setPanel(panel==="history"?"chat":"history")}><History size={20}/></button>
        <button className={styles.iconButton} aria-label="Assistant settings" aria-pressed={panel==="settings"} onClick={()=>setPanel(panel==="settings"?"chat":"settings")}><Settings size={20}/></button>
      </header>
      {!data ? (
        <section className={styles.card}><h2>Opening Atlas</h2>{error?<><p role="alert">{error}</p><button disabled={busy} onClick={()=>void run(unlock)}>Try again</button></>:<p role="status">Loading your conversations…</p>}</section>
      ) : (
        <>
          {panel==="history"&&<section className={styles.card}><div className={styles.row}><h2>Conversations</h2><button disabled={busy} onClick={()=>void run(newSession)}><Plus size={17}/> New</button></div><input aria-label="Search conversations" placeholder="Find a conversation" value={sessionSearch} onChange={e=>setSessionSearch(e.target.value)}/><nav aria-label="Atlas conversations">{sessions.map(item=><button className={styles.session} aria-current={item.id===active?"page":undefined} disabled={busy} key={item.id} onClick={()=>switchSession(item.id,item.title)}>{item.title}<small>{item.count} messages</small></button>)}</nav>{active&&<div className={styles.row}><input aria-label="Conversation title" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/><button disabled={busy} onClick={()=>void run(async()=>{await store.current.rename(active,title);refresh();})}>Rename</button><button disabled={busy} onClick={()=>setDeleteTarget({kind:"conversation",id:active})}>Delete</button></div>}</section>}
          {panel==="chat"&&<section className={styles.chat} aria-label="Atlas conversation">
            <div className={styles.messages} role="log" aria-live="polite">
              {!messages.length&&!stream&&<div className={styles.empty}><div className={styles.heroOrb}><Sparkles size={38}/></div><h2>What’s on your mind?</h2><p>Plan a journey, remember an adventure, or find your way around Atlas.</p><div className={styles.suggestions}><Link href="/secret/vault/new"><Mountain size={22}/><span>Plan a trip<small>Save somewhere new</small></span></Link><Link href="/secret/vault/new?past=1"><Image size={22}/><span>Tell a trip story<small>Add a past adventure</small></span></Link><button onClick={()=>{setPanel("settings");setPublicGuide(true);}}><Cloud size={22}/><span>Destination guide<small>Explore a public place</small></span></button><button disabled={busy||!active} onClick={()=>void run(readMyTrips)}><Bookmark size={22}/><span>My saved trips<small>Read your local collection</small></span></button></div></div>}
              {(conversation?.messages.length??0)>limit&&<button onClick={()=>setLimit(n=>n+30)}>Load older messages</button>}
              {messages.map(m=><article className={styles.message} data-role={m.role} key={m.id}><small>{m.role==="assistant"?"Atlas":m.role==="user"?"You":"Local action"}{m.status==="interrupted"?" · interrupted":""}</small><p>{m.text}</p>{!!m.memoryIds?.length&&<details><summary>Memories used ({m.memoryIds.length})</summary>{m.memoryIds.map(id=><p key={id}>{data.memories.find(memory=>memory.id===id)?.text??"Memory deleted"}</p>)}</details>}{m.role==="assistant"&&<button className={styles.readButton} aria-label="Read reply aloud" disabled={!voice.speech||busy} onClick={()=>void run(()=>voiceAction(m.text))}><Volume2 size={16}/></button>}</article>)}
              {stream&&<article className={styles.message} data-role="assistant"><small>Atlas · replying</small><p>{stream}</p></article>}
              {busy&&!stream&&state==="thinking"&&<p role="status" className={styles.thinkingLabel}>Atlas is thinking…</p>}<div ref={messageEnd}/>
            </div>
            <div className={styles.composer}>
              {error&&<p role="alert" className={styles.error}>{error}</p>}
              <div className={styles.composerTools}><button className={styles.pill} disabled={busy||continuous} onClick={()=>void run(newSession)}><Plus size={16}/> New chat</button><button className={styles.pill} type="button" disabled={busy||continuous||!active||!draft.trim()||draft.trim().length>2000||!Capacitor.isNativePlatform()} onClick={()=>void run(sendPrivateCloud)}><Cloud size={16}/> Private AI</button><button className={styles.pill} aria-pressed={continuous} disabled={!continuous&&(busy||!active||!voice.recognition||!voice.speech)} onClick={()=>continuous?stop():void run(startContinuous)}><AudioLines size={16}/> {continuous?"End voice":"Live voice"}</button></div>
              <form onSubmit={e=>{e.preventDefault();void run(send);}}><textarea aria-label="Message to Atlas" maxLength={8000} disabled={continuous} rows={2} placeholder="Ask Atlas…" value={draft} onChange={e=>setDraft(e.target.value)}/><div className={styles.composerButtons}><button type="button" className={styles.iconButton} aria-label="Speak to Atlas" disabled={!voice.recognition||busy||continuous} aria-pressed={state==="listening"} onClick={()=>void run(()=>voiceAction())}><Mic size={22}/></button>{busy||continuous||state==="listening"||state==="speaking"?<button type="button" className={styles.sendButton} aria-label="Stop" onClick={stop}><Square size={20}/></button>:<button className={styles.sendButton} aria-label="Send message" disabled={!active||!draft.trim()}><Send size={20}/></button>}</div></form>
              <small className={styles.privacy}>{runtime?.available?"Replies stay on device":"Local tools work offline. Private AI sends only your approved message."}</small>
            </div>
          </section>}
          {panel==="settings"&&<div className={styles.settings}>
          <section className={styles.card}><h2>Voice &amp; response</h2><label><input type="checkbox" checked={readReplies} onChange={e=>setReadReplies(e.target.checked)}/> Read replies aloud</label><p>{voice.recognition&&voice.speech?"Offline microphone and voice ready.":"Set up offline voice on this device to talk naturally."}</p><button disabled={busy} onClick={()=>void run(async()=>{setRuntime(await runtimeStatus());if(Capacitor.isPluginAvailable("AtlasLocalAI"))setVoice(await AtlasNative.voiceStatus());})}>Refresh device capabilities</button><button disabled={busy||continuous||!runtime?.available||!conversation?.messages.some(m=>m.role==="user")} onClick={()=>void run(()=>send(true))}>Regenerate last response</button><button disabled={busy||continuous||!runtime?.available||!active} onClick={()=>void run(summarize)}>Summarize recent context</button></section>
          <details className={styles.card} open={publicGuide} onToggle={e=>setPublicGuide(e.currentTarget.open)}><summary>Online destination guides &amp; usage</summary><AtlasAIUsage/></details>
          <details className={styles.card}><summary>Optional on-device language model</summary><ModelManager/></details>
          <details className={styles.card}>
            <summary>Memory · explicitly saved facts and preferences</summary>
            <p>
              Nothing is saved as memory automatically. Select memories below to
              include them in the next local AI response. Avoid passwords,
              banking details and other secrets.
            </p>
            <input
              aria-label="Search memories"
              value={memorySearch}
              onChange={(e) => setMemorySearch(e.target.value)}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await store.current.saveMemory(memoryDraft, editingMemory);
                  setMemoryDraft("");
                  setEditingMemory(undefined);
                  refresh();
                });
              }}
            >
              <textarea
                aria-label="Memory text"
                value={memoryDraft}
                maxLength={2000}
                onChange={(e) => setMemoryDraft(e.target.value)}
              />
              <button disabled={busy || !memoryDraft.trim()}>
                {editingMemory
                  ? "Save edited memory"
                  : "Explicitly save memory"}
              </button>
              {editingMemory && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMemory(undefined);
                    setMemoryDraft("");
                  }}
                >
                  Cancel edit
                </button>
              )}
            </form>
            {memories.map((m) => (
              <article key={m.id} className={styles.message}>
                <label>
                  <input
                    type="checkbox"
                    checked={selectedMemories.has(m.id)}
                    disabled={busy}
                    onChange={(e) =>
                      setSelectedMemories((old) => {
                        const next = new Set(old);
                        if (e.target.checked) next.add(m.id);
                        else next.delete(m.id);
                        return next;
                      })
                    }
                  />{" "}
                  Include in next response
                </label>
                <p>{m.text}</p>
                <small>{new Date(m.updatedAt).toLocaleString()}</small>
                <button
                  disabled={busy}
                  onClick={() => {
                    setEditingMemory(m.id);
                    setMemoryDraft(m.text);
                  }}
                >
                  Edit
                </button>
                <button
                  disabled={busy}
                  onClick={() => setDeleteTarget({ kind: "memory", id: m.id })}
                >
                  Delete memory
                </button>
              </article>
            ))}
            <p>
              Deleting a memory removes it from active retrieval. Older exported
              encrypted archives may still contain it, and past chat messages
              may quote it. Delete those copies separately if needed.
            </p>
          </details>
          <details className={styles.card}>
            <summary>Personality Studio (Companion &amp; Vault)</summary>
            <div className={styles.message}>
              <strong>Companion Voice Traits</strong>
              <p>
                Tune how Atlas sounds in hands-free and chat conversations.
                Never overrides privacy locks or confirmations.
              </p>
              {(
                [
                  ["humor", "Humor"],
                  ["playfulness", "Playfulness"],
                  ["sweetness", "Sweetness & Warmth"],
                  ["directness", "Directness"],
                  ["energy", "Conversational Energy"],
                  ["formality", "Formality (Casual → Formal)"],
                  ["teasing", "Playful Teasing"],
                  ["proactivity", "Proactive Follow-ups"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    marginTop: 6,
                  }}
                >
                  <span>
                    {label}: {companionTraits[key]}/10
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={companionTraits[key]}
                    onChange={(e) => {
                      const next = savePersonalityConfig({
                        [key]: Number(e.target.value),
                      });
                      setCompanionTraits(next);
                      if (isWakeWordNativeSupported())
                        void saveVoicePersonalityNative(
                          next as unknown as Record<string, unknown>,
                        );
                    }}
                  />
                </label>
              ))}
              <label
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 8,
                }}
              >
                <span>Response Length</span>
                <select
                  value={companionTraits.responseLength}
                  onChange={(e) => {
                    const next = savePersonalityConfig({
                      responseLength: e.target.value as ResponseLengthPref,
                    });
                    setCompanionTraits(next);
                    if (isWakeWordNativeSupported())
                      void saveVoicePersonalityNative(
                        next as unknown as Record<string, unknown>,
                      );
                  }}
                >
                  <option value="brief">Brief (1 sentence)</option>
                  <option value="balanced">Balanced (1–3 sentences)</option>
                  <option value="detailed">Detailed (2–4 sentences)</option>
                </select>
              </label>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void run(async () => {
                  await store.current.setPersonality({
                    tone: String(form.get("tone")),
                    behavior: String(form.get("behavior")),
                  });
                  refresh();
                });
              }}
            >
              <label>
                Vault Tone
                <input
                  key={data.personality.tone}
                  name="tone"
                  defaultValue={data.personality.tone}
                  maxLength={120}
                />
              </label>
              <label>
                Vault Behavior
                <textarea
                  key={data.personality.behavior}
                  name="behavior"
                  defaultValue={data.personality.behavior}
                  maxLength={1000}
                />
              </label>
              <button disabled={busy}>Save vault personality</button>
            </form>
            <p>Personality cannot grant module access or approve actions.</p>
          </details>
          <details className={styles.card}>
            <summary>
              Keystore Companion Memories ({keystoreMemories.length})
            </summary>
            <p>
              Only explicitly approved preferences are kept here (passwords,
              PINs, OTPs, and API keys are rejected). Encrypted with Android
              Keystore AES-256-GCM on device.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!keystoreMemDraft.trim()) return;
                void run(async () => {
                  await savePersistentMemory(
                    {
                      text: keystoreMemDraft,
                      category: "preference",
                      approvedByUser: true,
                    },
                    isWakeWordNativeSupported()
                      ? { saveEncryptedMemories: saveEncryptedMemoriesNative }
                      : undefined,
                  );
                  setKeystoreMemDraft("");
                  setKeystoreMemories(
                    await loadPersistentMemories({
                      getEncryptedMemories: getEncryptedMemoriesNative,
                    }),
                  );
                });
              }}
            >
              <input
                aria-label="Companion preference memory"
                placeholder="e.g. Prefer aisle seats and quiet homestays"
                value={keystoreMemDraft}
                onChange={(e) => setKeystoreMemDraft(e.target.value)}
                maxLength={400}
              />
              <button disabled={!keystoreMemDraft.trim() || busy}>
                Approve &amp; Save
              </button>
            </form>
            {keystoreMemories.map((item) => (
              <article key={item.id} className={styles.message}>
                <p>{item.text}</p>
                <small>
                  {item.category} · {new Date(item.updatedAt).toLocaleString()}
                </small>
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      await deletePersistentMemory(
                        item.id,
                        isWakeWordNativeSupported()
                          ? {
                              saveEncryptedMemories:
                                saveEncryptedMemoriesNative,
                            }
                          : undefined,
                      );
                      setKeystoreMemories(
                        await loadPersistentMemories({
                          getEncryptedMemories: getEncryptedMemoriesNative,
                        }),
                      );
                    })
                  }
                >
                  Delete
                </button>
              </article>
            ))}
            {keystoreMemories.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void run(async () => {
                    await resetPersistentMemories(
                      undefined,
                      isWakeWordNativeSupported()
                        ? { saveEncryptedMemories: saveEncryptedMemoriesNative }
                        : undefined,
                    );
                    setKeystoreMemories([]);
                  })
                }
              >
                Reset all companion memories
              </button>
            )}
          </details>
          <details className={styles.card}>
            <summary>Voice Pipeline Latency Telemetry</summary>
            {!latencyMetrics || latencyMetrics.updatedAt === 0 ? (
              <p>
                Not measured yet on this session. Trigger &quot;Hey Atlas&quot;
                or Start Hands-Free Voice on the Android device to record real
                monotonic timings.
              </p>
            ) : (
              <ul>
                <li>
                  Wake → Greeting:{" "}
                  {latencyMetrics.wakeToGreetingMs >= 0
                    ? `${latencyMetrics.wakeToGreetingMs} ms`
                    : "Not recorded"}
                </li>
                <li>
                  Greeting → Command Listening:{" "}
                  {latencyMetrics.greetingToListenMs >= 0
                    ? `${latencyMetrics.greetingToListenMs} ms`
                    : "Not recorded"}
                </li>
                <li>
                  Speech End → Final Transcript:{" "}
                  {latencyMetrics.speechEndToTranscriptMs >= 0
                    ? `${latencyMetrics.speechEndToTranscriptMs} ms`
                    : "Not recorded"}
                </li>
                <li>
                  Transcript → AI Response Ready:{" "}
                  {latencyMetrics.transcriptToAiResponseMs >= 0
                    ? `${latencyMetrics.transcriptToAiResponseMs} ms`
                    : "Not recorded"}
                </li>
                <li>
                  AI Response → TTS start callback:{" "}
                  {latencyMetrics.aiResponseToFirstAudioMs >= 0
                    ? `${latencyMetrics.aiResponseToFirstAudioMs} ms`
                    : "Not recorded"}
                </li>
                <li>
                  Session End → Wake Resumed:{" "}
                  {latencyMetrics.sessionEndToWakeMs >= 0
                    ? `${latencyMetrics.sessionEndToWakeMs} ms`
                    : "Not recorded"}
                </li>
              </ul>
            )}
            {!!latencyMetrics?.pipeline?.events.length && (
              <div>
                <p>
                  Native pipeline timings since recognition completed. TTS
                  callbacks do not measure audible sound.
                </p>
                <ul>
                  {latencyMetrics.pipeline.events.map((event, index) => (
                    <li key={`${event.stage}-${index}`}>
                      {event.stage}: {Math.round(event.sinceRecognitionMs)} ms ·{" "}
                      {event.measurement}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </details>
          <details className={styles.card}>
            <summary>Local module actions</summary>
            <p>
              Authentication follows your Control Room settings and is off by
              default. Module permissions apply while the assistant is open.
              Financial writes and itinerary changes require a separate
              confirmation.
            </p>
            <fieldset>
              <legend>Allow local access</legend>
              {permissionsList.map((permission) => (
                <label className={styles.grant} key={permission}>
                  <input
                    disabled={busy}
                    type="checkbox"
                    checked={permissionState.has(permission)}
                    onChange={(e) => {
                      if (e.target.checked) granted.current.add(permission);
                      else granted.current.delete(permission);
                      setPermissionState(new Set(granted.current));
                      cancelProposal();
                    }}
                  />
                  {permission}
                </label>
              ))}
            </fieldset>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(requestAction);
              }}
            >
              <label>
                Action
                <select
                  value={actionKind}
                  onChange={(e) => {
                    cancelProposal();
                    setActionKind(e.target.value);
                  }}
                >
                  {[
                    "music.search",
                    "music.play",
                    "music.pause",
                    "music.resume",
                    "music.next",
                    "music.state",
                    "music.playlist",
                    "finance.summary",
                    "finance.expense",
                    "finance.categorize",
                    "trips.search",
                    "trips.itinerary",
                    "trips.open",
                    "trips.editTitle",
                    "navigate",
                  ].map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              {[
                "music.search",
                "trips.search",
                "finance.expense",
                "trips.editTitle",
                "navigate",
              ].includes(actionKind) && (
                <label>
                  {actionKind === "navigate"
                    ? "Section: home, music, finance or trips"
                    : actionKind === "finance.expense"
                      ? "Expense description"
                      : actionKind === "trips.editTitle"
                        ? "New day title"
                        : "Search"}
                  <input
                    value={query}
                    maxLength={240}
                    onChange={(e) => {
                      cancelProposal();
                      setQuery(e.target.value);
                    }}
                  />
                </label>
              )}
              {[
                "music.play",
                "music.playlist",
                "finance.expense",
                "finance.categorize",
                "trips.itinerary",
                "trips.open",
                "trips.editTitle",
              ].includes(actionKind) && (
                <label>
                  {actionKind === "finance.expense"
                    ? "Account ID"
                    : actionKind === "trips.editTitle"
                      ? "Trip ID"
                      : "Record ID (from local search results)"}
                  <input
                    value={recordId}
                    maxLength={180}
                    onChange={(e) => {
                      cancelProposal();
                      setRecordId(e.target.value);
                    }}
                  />
                </label>
              )}
              {["finance.categorize", "trips.editTitle"].includes(
                actionKind,
              ) && (
                <label>
                  {actionKind === "finance.categorize"
                    ? "Category ID"
                    : "Itinerary day ID"}
                  <input
                    value={extraId}
                    maxLength={180}
                    onChange={(e) => {
                      cancelProposal();
                      setExtraId(e.target.value);
                    }}
                  />
                </label>
              )}
              {actionKind === "finance.expense" && (
                <label>
                  Amount in account currency
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="1000000"
                    value={amount}
                    onChange={(e) => {
                      cancelProposal();
                      setAmount(e.target.value);
                    }}
                  />
                </label>
              )}
              <button disabled={busy || !active}>Run / review proposal</button>
            </form>
            {proposal && (
              <section role="alert">
                <h3>Confirm this exact local change</h3>
                <p>{proposal.description}</p>
                <pre>{JSON.stringify(proposal.action, null, 2)}</pre>
                <p>
                  Expires at {new Date(proposal.expiresAt).toLocaleTimeString()}
                  .
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const receipt = await gateway.current!.confirm(
                        active,
                        proposal.token,
                      );
                      setProposal(null);
                      try {
                        await store.current.append(active, {
                          role: "notice",
                          text: `Action receipt\n${JSON.stringify(receipt, null, 2)}`,
                        });
                        refresh();
                      } catch {
                        throw new Error(
                          `Action completed (${receipt.id}), but the encrypted receipt could not be saved. Check the module before retrying.`,
                        );
                      }
                    })
                  }
                >
                  Confirm change
                </button>
                <button onClick={cancelProposal}>Cancel</button>
              </section>
            )}
          </details>
          <details className={styles.card}>
            <summary>Voice Reminders ({reminders.length})</summary>
            <p>
              Reminders saved by saying &quot;Hey Atlas, remind me to...&quot;
              or added manually here stay offline on this device.
            </p>
            {isWakeWordNativeSupported() && (
              <div className={styles.row}>
                <span>
                  Hands-free state: {wakeVoiceState}
                  {wakeTranscript ? ` · "${wakeTranscript}"` : ""}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void atlasWakeWordBridge
                      .startManualVoiceSession()
                      .catch((e) => setError(errorText(e)))
                  }
                >
                  Start Hands-Free Voice
                </button>
                <button
                  type="button"
                  onClick={() => void atlasWakeWordBridge.stopVoiceSession()}
                >
                  Stop Hands-Free Voice
                </button>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reminderDraft.trim()) return;
                createReminder(reminderDraft);
                setReminderDraft("");
                refreshReminders();
              }}
            >
              <input
                aria-label="New reminder"
                placeholder="Add reminder"
                maxLength={180}
                value={reminderDraft}
                onChange={(e) => setReminderDraft(e.target.value)}
              />
              <button disabled={!reminderDraft.trim()}>Save reminder</button>
            </form>
            {reminders.length === 0 ? (
              <p>No active reminders.</p>
            ) : (
              reminders.map((r) => (
                <article key={r.id} className={styles.message}>
                  <p>{r.title}</p>
                  <small>{new Date(r.createdAt).toLocaleString()}</small>
                  <div className={styles.row}>
                    <button
                      type="button"
                      onClick={() => {
                        completeReminder(r.id);
                        refreshReminders();
                      }}
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteReminder(r.id);
                        refreshReminders();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </details>
          <details className={styles.card}>
            <summary>Backup & recovery</summary>
            <p>
              Export an encrypted archive using your Atlas recovery file. No
              password to create or remember. Keep the recovery file separate
              from your archives.
            </p>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { R2, systemAction } = await import("@/lib/r2/native");
                  await systemAction(() => R2.exportAssistantArchive());
                })
              }
            >
              Export encrypted conversations
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { R2, systemAction } = await import("@/lib/r2/native");
                  const recovered = await systemAction(() =>
                    R2.importAssistantArchive(),
                  );
                  await unlock();
                  await store.current.mergeRecovered(recovered.data);
                  refresh();
                })
              }
            >
              Import encrypted conversations
            </button>
            <button
              onClick={() => router.push("/secret/control-room?tab=storage")}
            >
              Manage recovery file
            </button>
            {exists && (
              <p>
                Earlier protected conversations remain saved separately. Recover
                them from Control Room → Security & authentication.
              </p>
            )}
          </details>
          </div>}
          {deleteTarget && (
            <section className={styles.card} role="alert">
              <p>
                Delete this {deleteTarget.kind} from active local storage?
                Exported archives remain unchanged.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (deleteTarget.kind === "memory") {
                      await store.current.deleteMemory(deleteTarget.id);
                      setSelectedMemories((old) => {
                        const next = new Set(old);
                        next.delete(deleteTarget.id);
                        return next;
                      });
                    } else {
                      await store.current.deleteConversation(deleteTarget.id);
                      if (active === deleteTarget.id) {const id=await store.current.create();switchSession(id,"New conversation");}
                    }
                    setDeleteTarget(null);
                    refresh();
                  })
                }
              >
                Delete selected item
              </button>
              <button onClick={() => setDeleteTarget(null)}>Cancel</button>
            </section>
          )}
        </>
      )}
      {data&&error&&panel!=="chat"&&<p role="alert" className={styles.error}>{error}</p>}
    </main>
  );
}
