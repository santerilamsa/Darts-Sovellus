/**
 * @file Ääniohjaus (Web Speech API: tunnistus ja puhesynteesi) ja yhteys paikalliseen MCP-palvelimeen.
 *
 * @ai AI-GENERATED (Claude)
 */

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Plug } from 'lucide-react';
import { parseVoiceCommand, VoiceCommand } from '../../engine/voiceCommands';

/** MCP-työkalun kutsu sellaisena kuin silta lähettää sen selaimelle. */
export interface McpCall {
  id: number;
  tool: string;
  args: { player?: string; score?: number; remaining_score?: number };
}

interface VoiceControlProps {
  isFi: boolean;
  /** Suorittaa puhutun komennon ja palauttaa ääneen sanottavan vastauksen. */
  onCommand: (command: VoiceCommand) => string;
  /** Suorittaa MCP-työkalun ja palauttaa tekstivastauksen agentille. */
  onMcpCall: (call: McpCall) => string;
}

const BRIDGE_URL = 'http://127.0.0.1:3917';

// Silta kuuntelee vain tätä konetta, joten nappi näytetään vain paikallisesti ajettavassa sovelluksessa.
const isLocalHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

/**
 * Mikrofoni- ja MCP-napit sekä viimeksi kuultu komento ja vastaus.
 * AI-GENERATED (Claude)
 */
export const VoiceControl: React.FC<VoiceControlProps> = ({ isFi, onCommand, onMcpCall }) => {
  const [listening, setListening] = useState(false);
  const [bridge, setBridge] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState('');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  // Tunnistin ja silta elävät renderöintien yli, joten käsittelijät luetaan refistä (tuorein pelitila).
  const handlers = useRef({ onCommand, onMcpCall });
  handlers.current = { onCommand, onMcpCall };
  const speaking = useRef(false);

  const Recognition =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : undefined;

  /**
   * Sanoo vastauksen ääneen. Puheen ajan kuultu ohitetaan, ettei sovellus tulkitse omaa ääntään.
   * AI-GENERATED (Claude)
   */
  const say = (text: string) => {
    setReply(text);
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isFi ? 'fi-FI' : 'en-GB';
    speaking.current = true;
    utterance.onend = utterance.onerror = () => {
      speaking.current = false;
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };
  const sayRef = useRef(say);
  sayRef.current = say;

  useEffect(() => {
    if (!listening || !Recognition) return;
    let active = true;
    const recognition = new Recognition();
    recognition.lang = isFi ? 'fi-FI' : 'en-GB';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      if (speaking.current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (!event.results[i].isFinal) continue;
        const transcript: string = event.results[i][0].transcript.trim();
        setHeard(transcript);
        const command = parseVoiceCommand(transcript);
        if (command) sayRef.current(handlers.current.onCommand(command));
        else setReply(isFi ? 'En tunnistanut komentoa.' : 'Command not recognised.');
      }
    };
    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      active = false;
      setListening(false);
      setReply(isFi ? `Mikrofonia ei voi käyttää (${event.error}).` : `Microphone unavailable (${event.error}).`);
    };
    // Selain lopettaa tunnistuksen hiljaisuuden jälkeen: käynnistetään uudelleen niin kauan kuin kuuntelu on päällä.
    recognition.onend = () => {
      if (active) recognition.start();
    };
    recognition.start();
    return () => {
      active = false;
      recognition.abort();
    };
  }, [listening, isFi, Recognition]);

  useEffect(() => {
    if (!bridge) return;
    const events = new EventSource(`${BRIDGE_URL}/events`);
    events.onopen = () => setBridgeStatus(isFi ? 'MCP yhdistetty' : 'MCP connected');
    events.onerror = () => setBridgeStatus(isFi ? 'Agentti ei ole käynnissä' : 'Agent not running');
    events.onmessage = (event) => {
      const call: McpCall = JSON.parse(event.data);
      const text = handlers.current.onMcpCall(call);
      if (call.tool !== 'get_checkout_suggestion') sayRef.current(text);
      void fetch(`${BRIDGE_URL}/result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: call.id, text })
      });
    };
    return () => {
      events.close();
      setBridgeStatus('');
    };
  }, [bridge, isFi]);

  const buttonClass = (on: boolean) =>
    `inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium ${
      on ? 'bg-accent/15 text-accent border-accent/40' : 'bg-panel text-chalk border-line-strong hover:bg-raised'
    }`;

  if (!Recognition && !isLocalHost) return null;

  return (
    <div data-testid="voice-control" className="space-y-1">
      <div className="flex gap-2">
        {Recognition && (
          <button type="button" aria-pressed={listening} onClick={() => setListening((v) => !v)} className={buttonClass(listening)}>
            {listening ? <Mic aria-hidden="true" className="size-4" /> : <MicOff aria-hidden="true" className="size-4" />}
            {listening ? (isFi ? 'Kuuntelen…' : 'Listening…') : isFi ? 'Ääniohjaus' : 'Voice control'}
          </button>
        )}
        {isLocalHost && (
          <button type="button" aria-pressed={bridge} onClick={() => setBridge((v) => !v)} className={buttonClass(bridge)}>
            <Plug aria-hidden="true" className="size-4" />
            {bridgeStatus || (isFi ? 'Tekoälyagentti (MCP)' : 'AI agent (MCP)')}
          </button>
        )}
      </div>
      {(heard || reply) && (
        <p aria-live="polite" className="text-xs text-stone-400">
          {heard && <span className="text-stone-300">”{heard}” </span>}
          {reply}
        </p>
      )}
    </div>
  );
};
