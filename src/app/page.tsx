"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type SessionState = "disconnected" | "connecting" | "idle" | "listening" | "thinking" | "speaking";

interface LogEntry {
  who: "you" | "ryu" | "system";
  text: string;
}

export default function Home() {
  const [state, setState] = useState<SessionState>("disconnected");
  const [holding, setHolding] = useState(false);
  const [mode, setMode] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<{ mode: string; secondsLeft: number } | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const holdingRef = useRef(false);
  const playQueueRef = useRef<string[]>([]);
  const playingRef = useRef<HTMLAudioElement | null>(null);
  const agentLineRef = useRef(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const appendLog = useCallback((who: LogEntry["who"], text: string) => {
    setLog((prev) => {
      // Merge consecutive RYU tokens into one line.
      if (who === "ryu" && agentLineRef.current && prev.length > 0 && prev[prev.length - 1].who === "ryu") {
        const merged = [...prev];
        merged[merged.length - 1] = { who, text: merged[merged.length - 1].text + text };
        return merged;
      }
      agentLineRef.current = who === "ryu";
      return [...prev, { who, text }];
    });
  }, []);

  const stopPlayback = useCallback(() => {
    playQueueRef.current = [];
    playingRef.current?.pause();
    playingRef.current = null;
  }, []);

  // Named function expression: onended/onerror reference the function itself,
  // which the outer const hasn't finished declaring yet.
  const playNext = useCallback(function playNext() {
    const next = playQueueRef.current.shift();
    if (!next) {
      playingRef.current = null;
      return;
    }
    const audio = new Audio(next);
    playingRef.current = audio;
    audio.onended = playNext;
    audio.onerror = playNext;
    void audio.play();
  }, []);

  const setupMic = useCallback(async (ws: WebSocket) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    streamRef.current = stream;

    const ctx = new AudioContext({ sampleRate: 16000 });
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (event) => {
      if (!holdingRef.current || ws.readyState !== WebSocket.OPEN) return;
      const input = event.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const sample = Math.max(-1, Math.min(1, input[i]));
        pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      }
      const bytes = new Uint8Array(pcm.buffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      ws.send(JSON.stringify({ type: "audio-chunk", audioBase64: btoa(binary) }));
    };
    source.connect(processor);
    processor.connect(ctx.destination);
  }, []);

  const connect = useCallback(() => {
    // WebSocket first so the session (and UI feedback) starts immediately;
    // mic permission is requested after and reported if it fails.
    setState("connecting");
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setupMic(ws).catch((error: unknown) => {
        appendLog("system", `Microphone unavailable: ${error instanceof Error ? error.message : String(error)}`);
      });
    };
    ws.onerror = () => appendLog("system", "WebSocket connection failed — is the server running?");

    ws.onmessage = (message) => {
      const event = JSON.parse(message.data as string) as
        | { type: "state"; state: Exclude<SessionState, "disconnected"> }
        | { type: "transcript"; chunk: { text: string; isFinal: boolean } }
        | { type: "agent-text"; text: string }
        | { type: "agent-audio"; audioBase64: string; mimeType: string }
        | { type: "mode-countdown"; mode: string; secondsLeft: number }
        | { type: "mode-changed"; mode: string | null }
        | { type: "error"; message: string };
      switch (event.type) {
        case "state":
          setState(event.state);
          break;
        case "transcript":
          if (event.chunk.isFinal) appendLog("you", event.chunk.text);
          break;
        case "agent-text":
          appendLog("ryu", event.text);
          break;
        case "agent-audio": {
          playQueueRef.current.push(`data:${event.mimeType};base64,${event.audioBase64}`);
          if (!playingRef.current) playNext();
          break;
        }
        case "mode-countdown":
          setCountdown({ mode: event.mode, secondsLeft: event.secondsLeft });
          break;
        case "mode-changed":
          setCountdown(null);
          setMode(event.mode);
          break;
        case "error":
          appendLog("system", event.message);
          break;
      }
    };
    ws.onclose = () => setState("disconnected");
  }, [appendLog, playNext, setupMic]);

  const disconnect = useCallback(() => {
    wsRef.current?.send(JSON.stringify({ type: "end-session" }));
    wsRef.current?.close();
    processorRef.current?.disconnect();
    // disconnect() also runs as effect cleanup after an explicit End —
    // closing an already-closed AudioContext throws.
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    stopPlayback();
    setState("disconnected");
  }, [stopPlayback]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [log]);

  const startHold = () => {
    if (state === "disconnected") return;
    // Talking over RYU = barge-in.
    if (playingRef.current || state === "speaking" || state === "thinking") {
      stopPlayback();
      wsRef.current?.send(JSON.stringify({ type: "barge-in" }));
    }
    holdingRef.current = true;
    setHolding(true);
  };

  const endHold = () => {
    holdingRef.current = false;
    setHolding(false);
    wsRef.current?.send(JSON.stringify({ type: "flush" }));
  };

  const disconnected = state === "disconnected" || state === "connecting";

  const stateLabel: Record<SessionState, string> = {
    disconnected: "asleep",
    connecting: "waking",
    idle: "still",
    listening: "listening",
    thinking: "thinking",
    speaking: "speaking",
  };
  const stateColor: Record<SessionState, string> = {
    disconnected: "text-faint",
    connecting: "text-dim",
    idle: "text-dim",
    listening: "text-user",
    thinking: "text-ryu",
    speaking: "text-ryu",
  };
  const entryStyle: Record<LogEntry["who"], { bar: string; label: string; text: string }> = {
    you: { bar: "border-user/50", label: "text-user", text: "text-fg" },
    ryu: { bar: "border-ryu/50", label: "text-ryu", text: "text-fg" },
    system: { bar: "border-danger/50", label: "text-danger", text: "text-danger" },
  };

  return (
    <main className="flex min-h-screen flex-col">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-6 pb-8 pt-6">
        <header className="flex items-baseline justify-between border-b border-line pb-4">
          <h1 className="font-display text-xl font-bold tracking-[0.35em] text-fg">RYU</h1>
          <div className="flex items-baseline gap-5 font-display text-[11px] uppercase tracking-[0.25em]">
            {mode && <span className="text-ryu">{mode}</span>}
            <span className={stateColor[state]} aria-live="polite">
              {stateLabel[state]}
            </span>
            <Link href="/memory" className="text-dim transition-colors hover:text-fg">
              Memory
            </Link>
          </div>
        </header>

        {countdown && (
          <div className="mt-4 flex items-center justify-between border border-ryu/40 bg-panel px-4 py-3">
            <span className="text-sm">
              <span className="font-display uppercase tracking-[0.2em] text-ryu">{countdown.mode}</span>
              {" "}mode in {countdown.secondsLeft}s
            </span>
            <button
              className="font-display text-[11px] uppercase tracking-[0.2em] text-dim transition-colors hover:text-fg"
              onClick={() => wsRef.current?.send(JSON.stringify({ type: "cancel-mode-activation" }))}
            >
              Cancel
            </button>
          </div>
        )}

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto py-2">
          {log.length === 0 && (
            <p className="text-sm text-faint">
              {disconnected
                ? "He sleeps. Touch the core to wake him."
                : "Hold the core and speak. Release, and he answers."}
            </p>
          )}
          {log.map((entry, i) => (
            <div key={i} className={`border-l-2 pl-3 ${entryStyle[entry.who].bar}`}>
              <p className={`font-display text-[10px] uppercase tracking-[0.25em] ${entryStyle[entry.who].label}`}>
                {entry.who}
              </p>
              <p className={`text-sm leading-relaxed ${entryStyle[entry.who].text}`}>{entry.text}</p>
            </div>
          ))}
          <div ref={logEndRef} />
        </div>

        {/* The core: one element carries all session state through motion. */}
        <div className="flex flex-col items-center gap-4 pb-2 pt-6">
          <div className="relative">
            {holding && (
              <>
                <span className="pointer-events-none absolute inset-0 rounded-full border border-user/60 animate-ripple" />
                <span className="pointer-events-none absolute inset-0 rounded-full border border-user/40 animate-ripple [animation-delay:0.6s]" />
              </>
            )}
            {state === "thinking" && (
              <span className="core-arc pointer-events-none absolute -inset-2 rounded-full animate-arc" />
            )}
            <button
              className={`relative grid size-36 touch-none select-none place-items-center rounded-full border font-display text-[11px] uppercase tracking-[0.3em] transition-colors ${
                disconnected
                  ? "border-line bg-panel text-dim hover:border-faint hover:text-fg disabled:opacity-60"
                  : holding
                    ? "border-user bg-panel-2 text-user"
                    : state === "speaking"
                      ? "border-ryu/70 bg-panel-2 text-ryu animate-speak"
                      : "border-ryu/40 bg-panel text-dim animate-breath hover:text-fg"
              }`}
              disabled={state === "connecting"}
              onClick={disconnected ? connect : undefined}
              onPointerDown={disconnected ? undefined : startHold}
              onPointerUp={disconnected ? undefined : endHold}
              onPointerLeave={disconnected ? undefined : () => holding && endHold()}
            >
              {disconnected
                ? state === "connecting" ? "waking" : "wake"
                : holding ? "release" : "hold"}
            </button>
          </div>
          {!disconnected && (
            <button
              className="font-display text-[11px] uppercase tracking-[0.25em] text-faint transition-colors hover:text-danger"
              onClick={disconnect}
            >
              Let him rest
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
