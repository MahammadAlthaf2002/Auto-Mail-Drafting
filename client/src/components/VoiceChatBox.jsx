import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Bot,
  User,
  Trash2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

export default function VoiceChatBox({
  onAnalyzeInput,
  chatMessages = [],
  onClearChat,
  isGenerating = false
}) {
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState(null);

  const recognitionRef = useRef(null);
  const restartTimeoutRef = useRef(null);
  const messagesEndRef = useRef(null);
  const baseTextRef = useRef('');
  const sessionTranscriptRef = useRef('');
  const manualStopRef = useRef(false);
  const usedMicRef = useRef(false);

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isGenerating]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch (e) {}
      }
    };
  }, []);

  const launchRecognitionSession = (lang = 'en-IN') => {
    if (manualStopRef.current || !SpeechRecognitionAPI) return;

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = lang;

      recognition.onstart = () => {
        setIsRecording(true);
        setMicError(null);
      };

      recognition.onresult = (event) => {
        let finalized = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalized += piece + ' ';
          } else {
            interim += piece + ' ';
          }
        }
        const sessionPart = (finalized + interim).replace(/\s+/g, ' ').trim();
        sessionTranscriptRef.current = sessionPart;
        const combined = [baseTextRef.current, sessionPart].filter(Boolean).join(' ');
        setInputText(combined);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          manualStopRef.current = true;
          setIsRecording(false);
          setMicError('Microphone permission blocked. Click the lock icon in your browser address bar to allow Microphone.');
        } else if (event.error === 'audio-capture') {
          manualStopRef.current = true;
          setIsRecording(false);
          setMicError('No microphone found. Check your Windows mic input settings.');
        } else if (event.error === 'language-not-supported' && lang !== 'en-US') {
          try {
            recognition.stop();
          } catch (e) {}
          restartTimeoutRef.current = setTimeout(() => launchRecognitionSession('en-US'), 100);
        } else if (event.error === 'network') {
          manualStopRef.current = true;
          setIsRecording(false);
          setMicError('Speech service unavailable in this browser (network error). Use Chrome or Edge, or type below.');
        }
      };

      recognition.onend = () => {
        // Commit anything heard in this session before deciding whether to restart
        if (sessionTranscriptRef.current) {
          baseTextRef.current = [baseTextRef.current, sessionTranscriptRef.current].filter(Boolean).join(' ');
          sessionTranscriptRef.current = '';
          setInputText(baseTextRef.current);
        }

        if (!manualStopRef.current) {
          restartTimeoutRef.current = setTimeout(() => {
            if (!manualStopRef.current) {
              launchRecognitionSession(lang);
            }
          }, 150);
        } else {
          setIsRecording(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      manualStopRef.current = true;
      setIsRecording(false);
      setMicError('Unable to start microphone speech recognition. Please type your update below.');
    }
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    if (!SpeechRecognitionAPI) {
      setMicError('Live mic dictation requires Google Chrome or Microsoft Edge. You can type your update below.');
      return;
    }

    // Request mic permission explicitly first so Windows/Chrome prompts cleanly
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        setMicError('Microphone permission denied. Please allow mic access in browser settings.');
        return;
      }
    }

    manualStopRef.current = false;
    usedMicRef.current = true;
    baseTextRef.current = inputText.trim();
    sessionTranscriptRef.current = '';
    setIsRecording(true);
    launchRecognitionSession('en-IN');
  };

  const stopVoiceRecording = () => {
    manualStopRef.current = true;
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }

    const latest = [baseTextRef.current, sessionTranscriptRef.current].filter(Boolean).join(' ').trim();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    baseTextRef.current = latest;
    sessionTranscriptRef.current = '';
    setIsRecording(false);
    if (latest) {
      setInputText(latest);
    }
    return latest;
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    let finalPrompt = inputText.trim();
    const wasVoice = usedMicRef.current;

    if (isRecording) {
      finalPrompt = stopVoiceRecording() || finalPrompt;
    }

    if (!finalPrompt || isGenerating) return;

    usedMicRef.current = false;
    baseTextRef.current = '';
    sessionTranscriptRef.current = '';
    setInputText('');
    onAnalyzeInput(finalPrompt, { source: wasVoice ? 'voice' : 'text' });
  };

  return (
    <div className="flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Simple Clean Header */}
      <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#0078d4] text-white flex items-center justify-center flex-shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">Nexora Prompt Box</h2>
          {isRecording && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 animate-pulse flex-shrink-0">
              Listening...
            </span>
          )}
        </div>

        {chatMessages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors flex-shrink-0"
            title="Clear chat"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Compact Message Feed */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 min-h-[180px] max-h-[340px] bg-slate-50/40 dark:bg-slate-950/30">
        {chatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center py-6 px-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Click the <strong className="text-[#0078d4] dark:text-sky-400">Mic icon</strong> below to speak what you worked on today (planned, completed, pending, next day), then click <strong className="text-slate-700 dark:text-slate-200">Submit</strong> to update your EOD table.
            </p>
          </div>
        ) : (
          chatMessages.map((msg, idx) => (
            <div
              key={msg.id || idx}
              className={`flex items-start space-x-2 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="w-6 h-6 rounded-md bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-[#0078d4] dark:text-sky-400 flex-shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed break-words ${
                  msg.role === 'user'
                    ? 'bg-[#0078d4] text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>

              {msg.role === 'user' && (
                <div className="w-6 h-6 rounded-md bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 flex-shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          ))
        )}

        {isGenerating && (
          <div className="flex items-center space-x-2 p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs text-[#0078d4] dark:text-sky-300 font-medium">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Updating Nexora EOD Table...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {micError && (
        <div className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/60 border-t border-amber-200 dark:border-amber-800 flex items-center justify-between text-[11px] text-amber-900 dark:text-amber-200 gap-2">
          <div className="flex items-center space-x-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span className="break-words">{micError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMicError(null)}
            className="font-bold hover:underline flex-shrink-0"
          >
            Close
          </button>
        </div>
      )}

      {/* Clean Prompt Input with Small Mic Beside Submit */}
      <form onSubmit={handleSubmit} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <textarea
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            if (!isRecording) {
              baseTextRef.current = e.target.value;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          rows={4}
          placeholder="Keep today's planned tasks, completed, pending, and next day updates..."
          className="w-full bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#0078d4] dark:focus:border-sky-500 focus:ring-2 focus:ring-[#0078d4]/15 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none resize-none leading-relaxed"
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {isRecording ? 'Speak clearly — words type live above' : 'Press Enter to submit'}
          </span>

          <div className="flex items-center space-x-2 ml-auto">
            <button
              type="button"
              onClick={() => (isRecording ? stopVoiceRecording() : startVoiceRecording())}
              className={`p-2 rounded-xl border transition-all flex items-center justify-center ${
                isRecording
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600 animate-pulse'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-[#0078d4] dark:text-sky-400 border-slate-300 dark:border-slate-700'
              }`}
              title={isRecording ? 'Stop Mic' : 'Speak via Mic'}
            >
              {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={!inputText.trim() || isGenerating}
              className="px-4 py-2 rounded-xl bg-[#0078d4] hover:bg-[#106ebe] text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
