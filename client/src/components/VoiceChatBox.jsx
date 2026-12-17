import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Square,
  Send,
  Sparkles,
  Bot,
  User,
  Trash2,
  Volume2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Wand2,
  Languages
} from 'lucide-react';

export default function VoiceChatBox({
  onAnalyzeInput,
  chatMessages = [],
  onClearChat,
  isGenerating = false,
  hasActiveEOD = false
}) {
  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speechLang, setSpeechLang] = useState('en-IN');
  const [autoGenerateOnStop, setAutoGenerateOnStop] = useState(true);
  const [micError, setMicError] = useState(null);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const timerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const transcriptAccumRef = useRef('');
  const interimAccumRef = useRef('');
  const latestAudioUrlRef = useRef(null);
  const shouldAutoSendRef = useRef(false);

  const SpeechRecognitionAPI =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isGenerating, interimText]);

  useEffect(() => {
    return () => {
      cleanupVoiceResources();
    };
  }, []);

  const cleanupVoiceResources = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const formatDuration = (sec) => {
    const mins = String(Math.floor(sec / 60)).padStart(2, '0');
    const rem = String(sec % 60).padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    latestAudioUrlRef.current = null;
    transcriptAccumRef.current = inputText ? inputText.trim() + ' ' : '';
    interimAccumRef.current = '';
    setInterimText('');
    shouldAutoSendRef.current = false;

    if (!SpeechRecognitionAPI) {
      setMicError(
        'Live voice-to-text requires Chrome or Microsoft Edge. You can still type or paste your update below.'
      );
      return;
    }

    try {
      // Request microphone stream for real audio clip recording
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];

        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            latestAudioUrlRef.current = URL.createObjectURL(blob);
          }
          if (shouldAutoSendRef.current) {
            shouldAutoSendRef.current = false;
            const combinedText = (transcriptAccumRef.current + ' ' + interimAccumRef.current).trim();
            if (combinedText) {
              setInputText('');
              setInterimText('');
              onAnalyzeInput(combinedText, {
                source: 'voice',
                audioUrl: latestAudioUrlRef.current,
                durationSec: recordingSeconds
              });
            }
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(250);
      }
    } catch (err) {
      setMicError(
        'Microphone access was denied. Please allow microphone permission in your browser address bar to dictate via voice.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = speechLang;

      recognition.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += piece + ' ';
          } else {
            interimChunk += piece;
          }
        }
        if (finalChunk) {
          transcriptAccumRef.current = (transcriptAccumRef.current + finalChunk).replace(/\s+/g, ' ');
          setInputText(transcriptAccumRef.current.trimStart());
        }
        interimAccumRef.current = interimChunk;
        setInterimText(interimChunk);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicError('Microphone permission blocked by browser. Allow mic access and try again.');
          stopVoiceRecording(false);
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setMicError(`Voice recognition note: ${event.error}`);
        }
      };

      recognition.onend = () => {
        // Keep continuous listening if user hasn't clicked Stop
        if (recognitionRef.current && !shouldAutoSendRef.current) {
          try {
            recognition.start();
          } catch (e) {}
        }
      };

      recognitionRef.current = recognition;
      recognition.start();

      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanupVoiceResources();
      setIsRecording(false);
      setMicError('Unable to start browser speech recognition. Please try typing your update.');
    }
  };

  const stopVoiceRecording = (triggerSubmit = false) => {
    const finalCombined = (transcriptAccumRef.current + ' ' + interimAccumRef.current).trim();
    shouldAutoSendRef.current = triggerSubmit;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    setIsRecording(false);
    setInterimText('');

    const hasActiveRecorder =
      mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive';

    if (hasActiveRecorder) {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        if (triggerSubmit && finalCombined) {
          setInputText('');
          onAnalyzeInput(finalCombined, { source: 'voice', durationSec: recordingSeconds });
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (!triggerSubmit && finalCombined) {
        setInputText(finalCombined);
      }
    } else {
      if (triggerSubmit && finalCombined) {
        setInputText('');
        onAnalyzeInput(finalCombined, { source: 'voice', durationSec: recordingSeconds });
      } else if (finalCombined) {
        setInputText(finalCombined);
      }
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (isRecording) {
      stopVoiceRecording(true);
      return;
    }
    const text = inputText.trim();
    if (!text || isGenerating) return;

    const audioUrl = latestAudioUrlRef.current;
    latestAudioUrlRef.current = null;
    setInputText('');
    onAnalyzeInput(text, {
      source: audioUrl ? 'voice' : 'text',
      audioUrl,
      durationSec: audioUrl ? recordingSeconds : 0
    });
  };

  const samplePrompts = [
    {
      label: 'Speak / Test Full Nexora EOD',
      text: 'Today under planned task I had Nexora dashboard UI layout, customer API integration, and role permission validation. Under completed task I finished Nexora dashboard UI layout and integrated customer API endpoints. Pending task is role permission validation. Planned tasks next day: admin analytics screen and QA testing. No blockers.'
    },
    {
      label: 'Quick Spoken Work Summary',
      text: 'Today in Nexora I built the employee status table, connected backend endpoints, and fixed mobile alignment issues. Tomorrow I will work on export functionality.'
    },
    {
      label: 'Apply for 1-Day Leave',
      text: 'Apply for leave tomorrow due to personal issue. Please grant me leave for one day.'
    }
  ];

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#0078d4]/5 via-indigo-50/40 to-white border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0078d4] to-indigo-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h2 className="text-sm font-bold text-slate-900 truncate">Nexora Voice & EOD Chat Box</h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isRecording
                    ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full mr-1 ${
                    isRecording ? 'bg-rose-600' : 'bg-emerald-500'
                  }`}
                />
                {isRecording ? 'Listening...' : 'Mic Ready'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              Speak planned & completed tasks via mic — auto-builds Nexora table
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSpeechLang((prev) => (prev === 'en-IN' ? 'en-US' : 'en-IN'))}
            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center space-x-1 border border-slate-200 transition-colors"
            title="Switch Voice Recognition Accent"
          >
            <Languages className="w-3 h-3 text-[#0078d4]" />
            <span>{speechLang}</span>
          </button>

          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
              title="Clear Chat History"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/40 min-h-[280px] max-h-[480px]">
        {chatMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-4 px-2 space-y-4">
            <button
              type="button"
              onClick={() => (isRecording ? stopVoiceRecording(autoGenerateOnStop) : startVoiceRecording())}
              className={`group relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg transition-all ${
                isRecording
                  ? 'bg-rose-600 text-white scale-105 ring-4 ring-rose-200'
                  : 'bg-gradient-to-br from-[#0078d4] to-indigo-600 text-white hover:scale-105 hover:shadow-xl'
              }`}
            >
              {isRecording ? <Square className="w-7 h-7 fill-current" /> : <Mic className="w-7 h-7" />}
            </button>

            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Tap Mic & Speak Your Nexora Update
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                Say what was in your <strong className="text-slate-700">Planned Task</strong>, what you{' '}
                <strong className="text-slate-700">Completed</strong>, any{' '}
                <strong className="text-slate-700">Pending / Next Day</strong> items — the{' '}
                <strong className="text-[#0078d4]">1. Nexora:</strong> EOD table updates automatically.
              </p>
            </div>

            {/* Quick Voice/Test Starters */}
            <div className="w-full space-y-2 text-left pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Try Example Inputs (1-Click):
              </p>
              {samplePrompts.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onAnalyzeInput(item.text, { source: 'preset' })}
                  className="w-full p-2.5 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-[#0078d4]/40 text-left transition-all shadow-xs group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 group-hover:text-[#0078d4] flex items-center space-x-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-[#0078d4]" />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-[#0078d4] opacity-0 group-hover:opacity-100 transition-opacity">
                      Run →
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{item.text}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatMessages.map((msg, idx) => (
            <div
              key={msg.id || idx}
              className={`flex items-start space-x-2.5 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[#0078d4] flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                  msg.role === 'user'
                    ? 'bg-[#0078d4] text-white rounded-tr-sm'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                }`}
              >
                {msg.source === 'voice' && (
                  <div
                    className={`flex items-center space-x-1.5 text-[10px] font-bold mb-1 ${
                      msg.role === 'user' ? 'text-blue-100' : 'text-[#0078d4]'
                    }`}
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>
                      Voice Note {msg.durationSec ? `(${formatDuration(msg.durationSec)})` : ''}
                    </span>
                  </div>
                )}

                <p className="whitespace-pre-wrap">{msg.content}</p>

                {msg.audioUrl && (
                  <div className="mt-2 pt-2 border-t border-white/20">
                    <audio
                      controls
                      src={msg.audioUrl}
                      className="h-7 w-full max-w-[240px]"
                    />
                  </div>
                )}

                {msg.summary && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0078d4] text-[10px] font-bold border border-blue-100">
                      1. {msg.summary.project || 'Nexora'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-100">
                      Planned: {msg.summary.plannedCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-100">
                      Completed: {msg.summary.completedCount}
                    </span>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center text-slate-700 flex-shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))
        )}

        {isRecording && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
                <span className="text-xs font-bold text-rose-800">
                  Recording Voice ({formatDuration(recordingSeconds)})
                </span>
              </div>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 text-[11px] font-bold hover:bg-rose-100 transition-colors"
                >
                  Stop Only
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center space-x-1 shadow-xs"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Finish & Build Table</span>
                </button>
              </div>
            </div>

            <div className="p-2 rounded-lg bg-white/80 border border-rose-100 text-xs text-slate-700 min-h-[36px]">
              {inputText || interimText ? (
                <>
                  <span>{inputText} </span>
                  <span className="text-slate-400 italic">{interimText}</span>
                </>
              ) : (
                <span className="text-slate-400 italic">
                  Speak now... e.g. "Under planned task I have Nexora UI, and under completed task I finished login screen..."
                </span>
              )}
            </div>
          </div>
        )}

        {isGenerating && (
          <div className="flex items-center space-x-2.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0078d4] font-semibold">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Analyzing voice/notes & generating Nexora EOD Table...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Mic Error Banner */}
      {micError && (
        <div className="px-3.5 py-2 bg-amber-50 border-t border-amber-200 flex items-center justify-between text-[11px] text-amber-900">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span>{micError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMicError(null)}
            className="text-amber-700 hover:text-amber-900 font-bold ml-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Refinement Chips when EOD Table is active */}
      {hasActiveEOD && (
        <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex items-center space-x-1.5 overflow-x-auto">
          <span className="text-[10px] font-bold text-slate-400 uppercase whitespace-nowrap mr-1">
            Quick Add:
          </span>
          <button
            type="button"
            onClick={() => setInputText('Add planned task: ')}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:text-[#0078d4] whitespace-nowrap"
          >
            + Planned Task
          </button>
          <button
            type="button"
            onClick={() => setInputText('Add completed task: ')}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:text-[#0078d4] whitespace-nowrap"
          >
            + Completed Task
          </button>
          <button
            type="button"
            onClick={() => setInputText('Set pending task: ')}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:text-[#0078d4] whitespace-nowrap"
          >
            + Pending
          </button>
          <button
            type="button"
            onClick={() => setInputText('Next day plan: ')}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:text-[#0078d4] whitespace-nowrap"
          >
            + Next Day
          </button>
          <button
            type="button"
            onClick={() => setInputText('Add blocker: ')}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 border border-slate-200 text-[10px] font-semibold text-slate-700 hover:text-[#0078d4] whitespace-nowrap"
          >
            + Blocker
          </button>
        </div>
      )}

      {/* Input Area with Prominent Mic Button */}
      <div className="p-3.5 bg-white border-t border-slate-200 space-y-2">
        <form onSubmit={handleSubmit} className="relative">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={3}
            placeholder="Tap the Mic to speak your Planned & Completed tasks, or type here (Enter to generate)..."
            className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0078d4] focus:ring-2 focus:ring-[#0078d4]/15 rounded-xl p-3 pr-24 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none resize-none leading-relaxed transition-all"
          />

          <div className="absolute right-2.5 bottom-2.5 flex items-center space-x-1.5">
            <button
              type="button"
              onClick={() =>
                isRecording
                  ? stopVoiceRecording(autoGenerateOnStop)
                  : startVoiceRecording()
              }
              className={`p-2 rounded-xl flex items-center justify-center transition-all shadow-sm ${
                isRecording
                  ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                  : 'bg-blue-50 hover:bg-blue-100 text-[#0078d4] border border-blue-200'
              }`}
              title={isRecording ? 'Stop Mic & Process' : 'Start Mic Voice Input'}
            >
              {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={(!inputText.trim() && !isRecording) || isGenerating}
              className="p-2 rounded-xl bg-[#0078d4] hover:bg-[#106ebe] text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              title="Analyze & Update Nexora EOD Table"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="flex items-center justify-between text-[10px] text-slate-500 px-0.5">
          <label className="flex items-center space-x-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoGenerateOnStop}
              onChange={(e) => setAutoGenerateOnStop(e.target.checked)}
              className="rounded border-slate-300 text-[#0078d4] focus:ring-[#0078d4]"
            />
            <span>Auto-build table when mic stops</span>
          </label>
          <span className="font-medium text-slate-400">
            Enter to send • Shift+Enter for new line
          </span>
        </div>
      </div>
    </div>
  );
}
