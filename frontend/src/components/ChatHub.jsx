import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  User,
  Sparkles,
  Trash2,
  FileText,
  AlertCircle,
  HelpCircle,
  BookOpen,
  Loader2,
  Edit2,
  Check,
  X
} from 'lucide-react';
import { sendChatMessage, fetchChatHistory, clearChatHistory } from '../utils/api';
import FormattedChatMessage from './FormattedChatMessage';

export default function ChatHub({
  onRequireLogin,
  selectedSources = [],
  sourcesLoading = false,
  allSources = [],
  workspaceId = 'ws_default',
  workspaceName = 'Workspace',
  userId = null,
  onUpdateWorkspaceName,
  contentWidth = 700,
  isResizing = false
}) {
  const isCompact = contentWidth < 640;
  const isSpacious = contentWidth >= 960;
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(workspaceName);

  useEffect(() => {
    setEditedName(workspaceName);
  }, [workspaceName]);

  async function handleSaveWorkspaceName() {
    if (!editedName.trim() || editedName.trim() === workspaceName) {
      setIsEditingName(false);
      return;
    }
    if (onUpdateWorkspaceName) {
      await onUpdateWorkspaceName(workspaceId, editedName.trim());
    }
    setIsEditingName(false);
  }

  function handleNameKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveWorkspaceName();
    } else if (e.key === 'Escape') {
      setIsEditingName(false);
      setEditedName(workspaceName);
    }
  }

  const defaultWelcome = {
    id: 'welcome',
    sender: 'ai',
    text: `### Welcome to ${workspaceName}

Add study materials in **Sources**, then ask for a summary, explanation, or formula. Use **Assessments** to turn selected sources into a practice test.`
  };

  const [messages, setMessages] = useState([defaultWelcome]);
  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(Boolean(userId));
  const [historyError, setHistoryError] = useState('');
  const [retry, setRetry] = useState(0);
  const [clearing, setClearing] = useState(false);
  const busy = loadingHistory || clearing || loading || sourcesLoading;
  const messagesEndRef = useRef(null);

  // Load chat history when workspace or user changes
  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function loadHistory() {
      try {
        setLoadingHistory(true);
        setHistoryError('');
        const res = await fetchChatHistory(workspaceId);
        if (!active) return;
        if (res.messages && res.messages.length > 0) {
          setMessages(res.messages);
        } else {
          setMessages([defaultWelcome]);
        }
      } catch {
        if (active) setHistoryError('Couldn’t load your chat history.');
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    loadHistory();
    return () => { active = false; };
  }, [workspaceId, userId, retry]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }, [messages, loading]);

  async function handleSend(queryToSend) {
    if (onRequireLogin && !onRequireLogin()) return;
    const text = (queryToSend || inputQuery).trim();
    if (!text || busy || historyError) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setLoading(true);

    try {
      const sourceIds = selectedSources.map((s) => s.id);
      const res = await sendChatMessage({
        sourceIds,
        messages: messages.map((m) => ({ sender: m.sender, text: m.text })),
        userQuery: text,
        workspaceId
      });

      const aiMsg = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: res.reply || 'No response generated.'
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text: `⚠️ **Error communicating with AI**: ${err.message}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  }

  async function handleClearHistory() {
    if (onRequireLogin && !onRequireLogin()) return;
    if (!window.confirm('Clear all conversation history in this workspace?')) return;
    try {
      setClearing(true);
      await clearChatHistory(workspaceId);
      setMessages([
        {
          id: `cleared-${Date.now()}`,
          sender: 'ai',
          text: `Workspace conversation cleared for **${workspaceName}**. How can I help you study next?`
        }
      ]);
    } catch {
      setHistoryError('Couldn’t confirm whether your chat was cleared. Reload it to check.');
    } finally {
      setClearing(false);
    }
  }

  const promptSuggestions = [
    ['Summarize notes', 'Summarize key principles from the selected notes'],
    ['List formulas', 'List all critical formulas and their definitions'],
    ['Practice questions', 'What are the common tricky exam questions on this?']
  ];

  return (
    <div className={`h-full flex flex-col bg-white overflow-hidden ${isResizing ? 'transition-none select-none' : ''}`}>
      {/* Top Header */}
      <div className={`studio-section-heading border-b border-[#E2DAF2] flex items-center justify-between gap-2 ${
        isCompact ? 'px-3 py-2.5' : 'px-5 py-3'
      }`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F7F3FF] text-[#5143A4] border border-[#E2DAF2] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-[#251E41] whitespace-nowrap">Tutor chat</h2>
              {isEditingName ? (
                <div className="flex min-w-0 items-center gap-1">
                  <input
                    type="text"
                    aria-label="Workspace name" maxLength={150}
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    onKeyDown={handleNameKeyDown}
                    className="min-w-0 w-full px-2 py-0.5 text-xs bg-[#F7F3FF] text-[#251E41] rounded-md border border-[#5143A4] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleSaveWorkspaceName}
                    className="p-1 bg-[#5143A4] hover:bg-[#3D2E86] text-white rounded text-xs"
                    title="Save name"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingName(false);
                      setEditedName(workspaceName);
                    }}
                    className="p-1 bg-white hover:bg-[#F7F3FF] text-[#675F7C] rounded text-xs"
                    title="Cancel"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : onUpdateWorkspaceName ? (
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  className="group px-2.5 py-0.5 text-[11px] font-semibold bg-[#E7DFF8] hover:bg-[#D0C6E9] text-[#5143A4] rounded-md border border-[#D0C6E9] flex items-center gap-1.5 transition-colors cursor-pointer max-w-[160px] sm:max-w-xs truncate"
                  title="Click to edit workspace name"
                >
                  <span className="truncate">{workspaceName}</span>
                  <Edit2 className="w-2.5 h-2.5 text-[#5143A4]/70 group-hover:text-[#5143A4] transition-colors shrink-0" />
                </button>
              ) : (
                <span className="truncate text-xs font-semibold text-[#5143A4]">{workspaceName}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Live Drag & Layout HUD Indicator */}
          {isResizing ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#5143A4]/10 border border-[#5143A4]/30 text-[10px] font-mono text-[#5143A4] shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5143A4] animate-pulse" />
              <span>{Math.round(contentWidth)}px • {isCompact ? 'Compact' : isSpacious ? 'Spacious' : 'Standard'}</span>
            </div>
          ) : selectedSources.length > 0 ? (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F7F3FF] text-[#5143A4] border border-[#E2DAF2]">
              {selectedSources.length} source{selectedSources.length > 1 ? 's' : ''} grounded
            </span>
          ) : null}

          <button
            onClick={handleClearHistory}
            disabled={busy || Boolean(historyError)}
            className="p-1.5 text-[#675F7C] hover:text-rose-500 hover:bg-[#F7F3FF] rounded-lg transition-colors text-xs flex items-center gap-1 cursor-pointer"
            title="Clear Chat History"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Feed — Clean White Reading Area */}
      {historyError && <div role="alert" className="app-notice">
        <span>{historyError}</span>
        <button type="button" onClick={() => setRetry(value => value + 1)}>Reload chat</button>
      </div>}
      <div role="log" aria-label="Conversation" aria-busy={loadingHistory} className={`flex-1 overflow-y-auto bg-white [overflow-wrap:anywhere] ${
        isCompact ? 'p-3.5 space-y-3.5' : isSpacious ? 'p-8 space-y-6' : 'p-6 space-y-5'
      }`}>
        {loadingHistory ? (
          <div className="flex items-center justify-center h-48 text-[#675F7C] text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#5143A4]" />
            <span>Loading workspace chat...</span>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 w-full mx-auto transition-all ${
                isCompact ? 'max-w-full' : isSpacious ? 'max-w-5xl' : 'max-w-3xl'
              } ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
            >
              <div
                className={`rounded-lg flex items-center justify-center shrink-0 font-semibold mt-0.5 ${
                  isCompact ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-xs'
                } ${
                  msg.sender === 'user'
                    ? 'bg-[#5143A4] text-white'
                    : 'bg-[#F7F3FF] text-[#5143A4] border border-[#E2DAF2]'
                }`}
              >
                {msg.sender === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
              </div>

              <div
                className={`text-xs sm:text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? `bg-[#5143A4] text-white px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-2xl shadow-sm ${
                        isCompact ? 'max-w-[85%]' : isSpacious ? 'max-w-2xl' : 'max-w-xl'
                      }`
                    : 'text-[#251E41] flex-1 pt-0.5 min-w-0'
                }`}
              >
                {msg.sender === 'user' ? (
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                ) : (
                  <FormattedChatMessage content={msg.text} />
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className={`flex gap-3.5 w-full mx-auto ${
            isCompact ? 'max-w-full' : isSpacious ? 'max-w-5xl' : 'max-w-3xl'
          }`}>
            <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[#F7F3FF] text-[#5143A4] border border-[#E2DAF2] mt-0.5">
              <Bot className="w-3.5 h-3.5 animate-spin" />
            </div>
            <div className="py-1 text-xs text-[#675F7C] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#5143A4] animate-pulse" />
              <span>Analyzing selected materials and generating response...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts matching screenshot */}
      <div role="group" aria-label="Quick prompts" className="p-2 border-t border-[#E2DAF2] bg-[#F7F3FF]/40 grid grid-cols-3 gap-1 sm:gap-2">
        {promptSuggestions.map(([label, prompt]) => (
          <button
            key={label}
            onClick={() => handleSend(prompt)}
            disabled={busy || Boolean(historyError)}
            className="min-h-10 text-[#3D2E86] hover:bg-[#E7DFF8] rounded-lg disabled:opacity-60 transition-colors text-xs px-1 py-1 font-semibold"
          >
            {label}
          </button>
        ))}
      </div>

      {/* Input Area (Clean Floating Bar on White) */}
      <div className={`bg-white border-t border-[#E2DAF2] ${isCompact ? 'p-2.5' : 'p-3.5'}`}>
        <div className={`relative flex items-center mx-auto w-full transition-all bg-[#F7F3FF] border border-[#E2DAF2] rounded-2xl shadow-xs ${
          isCompact ? 'max-w-full' : isSpacious ? 'max-w-5xl' : 'max-w-4xl'
        }`}>
          <textarea
            aria-label="Ask the study assistant"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              selectedSources.length > 0
                ? `Ask anything about ${selectedSources.length} source(s) in ${workspaceName}...`
                : 'Ask a question or select study sources…'
            }
            rows={1}
            className="w-full pl-4 pr-12 py-3 bg-transparent text-[#251E41] placeholder-[#675F7C] focus:outline-none text-xs sm:text-sm font-sans resize-none"
          />
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={busy || Boolean(historyError) || !inputQuery.trim()}
            className="absolute right-2.5 p-2 bg-[#5143A4] hover:bg-[#3D2E86] text-white disabled:opacity-40 rounded-xl transition-all cursor-pointer shadow-2xs"
            title="Send query"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
