import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Square,
  Send,
  Bot,
  User,
  Trash2,
  Volume2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Wand2,
  Languages,
  AudioLines
} from 'lucide-react';

const BAR_COUNT = 18;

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
  const [audioLevels, setAudioLevels] = useState(() => Array(BAR_COUNT).fill(18));

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const timerRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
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

  const stopAudioMeter = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch (e) {}
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevels(Array(BAR_COUNT).fill(18));
  };

  const startAudioMeter = (stream) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const updateBars = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(buffer);
        const next = [];
        for (let i = 0; i < BAR_COUNT; i++) {
          const idx = Math.min(buffer.length - 1, Math.floor((i / BAR_COUNT) * buffer.length));
          const val = buffer[idx] || 0;
          const pct = Math.max(16, Math.min(100, Math.round((val / 255) * 100)));
          next.push(pct);
        }
        setAudioLevels(next);
        animFrameRef.current = requestAnimationFrame(updateBars);
      };
      updateBars();
    } catch (e) {}
  };

  const cleanupVoiceResources = () => {
    stopAudioMeter();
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
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        startAudioMeter(stream);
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
    stopAudioMeter();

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
      label: 'Full Nexora Voice EOD Demo',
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
    <div className="flex flex-col h-full bg-white dark:bg-slate-900/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-lg shadow-slate-200/50 dark:shadow-black/30 overflow-hidden transition-colors">
      {/* Header */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#0078d4]/10 via-indigo-50/70 to-white dark:from-[#0078d4]/20 dark:via-slate-900 dark:to-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0078d4] to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25 flex-shrink-0">
            <AudioLines className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Nexora Voice & EOD Chat
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isRecording
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 animate-pulse'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full mr-1 ${
                    isRecording ? 'bg-rose-600' : 'bg-emerald-500'
                  }`}
                />
                {isRecording ? 'Listening...' : 'Voice Ready'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Dictate planned & completed tasks — live table updates instantly
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSpeechLang((prev) => (prev === 'en-IN' ? 'en-US' : 'en-IN'))}
            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center space-x-1 border border-slate-200 dark:border-slate-700 transition-colors shadow-sm"
            title="Switch Voice Recognition Accent"
          >
            <Languages className="w-3 h-3 text-[#0078d4] dark:text-sky-400" />
            <span>{speechLang}</span>
          </button>

          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
              title="Clear Chat History"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Guided Dictation Structure Strip */}
      <div className="px-3.5 py-2 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto text-[10px]">
        <span className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider whitespace-nowrap">
          Say:
        </span>
        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[#0078d4] dark:text-sky-300 border border-blue-200/70 dark:border-blue-800/60 font-semibold whitespace-nowrap">
          1. Planned Task
        </span>
        <span className="text-slate-300 dark:text-slate-700">→</span>
        <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 font-semibold whitespace-nowrap">
          2. Completed Task
        </span>
        <span className="text-slate-300 dark:text-slate-700">→</span>
        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 font-semibold whitespace-nowrap">
          3. Pending / Next Day
        </span>
      </div>

      {/* Chat Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gradient-to-b from-slate-50/60 to-white dark:from-slate-950/40 dark:to-slate-900 min-h-[290px] max-h-[470px]">
        {chatMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-4 px-2 space-y-4">
            <button
              type="button"
              onClick={() => (isRecording ? stopVoiceRecording(autoGenerateOnStop) : startVoiceRecording())}
              className={`group relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg transition-all ${
                isRecording
                  ? 'bg-rose-600 text-white scale-105 ring-4 ring-rose-300/60 dark:ring-rose-800/60'
                  : 'bg-gradient-to-br from-[#0078d4] to-indigo-600 text-white hover:scale-105 hover:shadow-xl mic-halo'
              }`}
            >
              {isRecording ? <Square className="w-7 h-7 fill-current" /> : <Mic className="w-7 h-7" />}
            </button>

            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tap Mic & Speak Your Nexora Update
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1 leading-relaxed">
                Speak naturally about today&apos;s <strong className="text-slate-700 dark:text-slate-200">Planned</strong> &amp;{' '}
                <strong className="text-slate-700 dark:text-slate-200">Completed</strong> work. Your{' '}
                <strong className="text-[#0078d4] dark:text-sky-400">1. Nexora:</strong> corporate EOD table generates automatically.
              </p>
            </div>

            {/* Quick Voice/Test Starters */}
            <div className="w-full space-y-2 text-left pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                1-Click Templates:
              </p>
              {samplePrompts.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onAnalyzeInput(item.text, { source: 'preset' })}
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800/70 hover:bg-blue-50/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-[#0078d4]/50 dark:hover:border-sky-500/50 text-left transition-all shadow-sm group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-[#0078d4] dark:group-hover:text-sky-400 flex items-center space-x-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-[#0078d4] dark:text-sky-400" />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-[#0078d4] dark:text-sky-400 opacity-0 group-hover:opacity-100 transition-opacity">
                      Run →
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">{item.text}</p>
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
                <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-[#0078d4] dark:text-sky-400 flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#0078d4] to-indigo-600 text-white rounded-tr-sm'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                }`}
              >
                {msg.source === 'voice' && (
                  <div
                    className={`flex items-center space-x-1.5 text-[10px] font-bold mb-1 ${
                      msg.role === 'user' ? 'text-blue-100' : 'text-[#0078d4] dark:text-sky-400'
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
                    <audio controls src={msg.audioUrl} className="h-7 w-full max-w-[240px]" />
                  </div>
                )}

                {msg.summary && (
                  <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0078d4] dark:text-sky-300 text-[10px] font-bold border border-blue-100 dark:border-blue-800">
                      1. {msg.summary.project || 'Nexora'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-100 dark:border-emerald-800">
                      Planned: {msg.summary.plannedCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold border border-indigo-100 dark:border-indigo-800">
                      Completed: {msg.summary.completedCount}
                    </span>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 flex-shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))
        )}

        {/* Live Recording Card with Real-Time Audio Frequency Waveform */}
        {isRecording && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50/50 dark:from-rose-950/50 dark:to-slate-900 border border-rose-200 dark:border-rose-800/80 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
                <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                  Recording ({formatDuration(recordingSeconds)})
                </span>
              </div>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100 dark:hover:bg-rose-950 transition-colors"
                >
                  Stop Only
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center space-x-1 shadow-sm"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Finish &amp; Build</span>
                </button>
              </div>
            </div>

            {/* Real-time audio waveform bars */}
            <div className="flex items-center justify-center gap-1 h-9 px-2 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-rose-100 dark:border-rose-900/50">
              {audioLevels.map((lvl, idx) => (
                <div
                  key={idx}
                  className="w-1.5 rounded-full bg-gradient-to-t from-rose-500 to-orange-400 transition-all duration-75"
                  style={{ height: `${Math.max(20, Math.round(lvl * 0.28))}px` }}
                />
              ))}
            </div>

            <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-rose-100 dark:border-rose-900/50 text-xs text-slate-800 dark:text-slate-100 min-h-[38px]">
              {inputText || interimText ? (
                <>
                  <span>{inputText} </span>
                  <span className="text-slate-400 dark:text-slate-500 italic">{interimText}</span>
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500 italic">
                  Speak now... e.g. &quot;Under planned task I have Nexora UI, and under completed task I finished login screen...&quot;
                </span>
              )}
            </div>
          </div>
        )}

        {isGenerating && (
          <div className="flex items-center space-x-2.5 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs text-[#0078d4] dark:text-sky-300 font-semibold">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Analyzing voice/notes &amp; generating Nexora EOD Table...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Mic Error Banner */}
      {micError && (
        <div className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/60 border-t border-amber-200 dark:border-amber-800 flex items-center justify-between text-[11px] text-amber-900 dark:text-amber-200">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>{micError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMicError(null)}
            className="text-amber-700 dark:text-amber-300 hover:underline font-bold ml-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Refinement Chips when EOD Table is active */}
      {hasActiveEOD && (
        <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center space-x-1.5 overflow-x-auto">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase whitespace-nowrap mr-1">
            Quick Add:
          </span>
          <button
            type="button"
            onClick={() => setInputText('Add planned task: ')}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0078d4] dark:hover:text-sky-400 whitespace-nowrap transition-colors"
          >
            + Planned Task
          </button>
          <button
            type="button"
            onClick={() => setInputText('Add completed task: ')}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0078d4] dark:hover:text-sky-400 whitespace-nowrap transition-colors"
          >
            + Completed Task
          </button>
          <button
            type="button"
            onClick={() => setInputText('Set pending task: ')}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0078d4] dark:hover:text-sky-400 whitespace-nowrap transition-colors"
          >
            + Pending
          </button>
          <button
            type="button"
            onClick={() => setInputText('Next day plan: ')}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0078d4] dark:hover:text-sky-400 whitespace-nowrap transition-colors"
          >
            + Next Day
          </button>
          <button
            type="button"
            onClick={() => setInputText('Add blocker: ')}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#0078d4] dark:hover:text-sky-400 whitespace-nowrap transition-colors"
          >
            + Blocker
          </button>
        </div>
      )}

      {/* Input Area with Prominent Mic Button */}
      <div className="p-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2">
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
            className="w-full bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#0078d4] dark:focus:border-sky-500 focus:ring-2 focus:ring-[#0078d4]/15 rounded-xl p-3 pr-24 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none resize-none leading-relaxed transition-all"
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
                  : 'bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 text-[#0078d4] dark:text-sky-400 border border-blue-200 dark:border-blue-800'
              }`}
              title={isRecording ? 'Stop Mic & Process' : 'Start Mic Voice Input'}
            >
              {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={(!inputText.trim() && !isRecording) || isGenerating}
              className="p-2 rounded-xl bg-gradient-to-r from-[#0078d4] to-indigo-600 hover:from-[#106ebe] hover:to-indigo-700 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              title="Analyze & Update Nexora EOD Table"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
          <label className="flex items-center space-x-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoGenerateOnStop}
              onChange={(e) => setAutoGenerateOnStop(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-[#0078d4] focus:ring-[#0078d4]"
            />
            <span>Auto-build table when mic stops</span>
          </label>
          <span className="font-medium text-slate-400 dark:text-slate-500">
            Enter to send • Shift+Enter for new line
          </span>
        </div>
      </div>
    </div>
  );
}
