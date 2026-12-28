import React from 'react';
import {
  Brain,
  Trash2,
  Loader2,
  Send,
  TrendingUp,
  ArrowRight,
  AlertTriangle,
  Award
} from 'lucide-react';
import FormattedChatMessage from '../FormattedChatMessage';

export default function ExamPrepAiSidebar({
  chatMessages = [],
  chatInput = '',
  onChangeChatInput,
  onKeyDownChatInput,
  onSendMessage,
  onClearChat,
  isAiThinking = false,
  chatEndRef,
  style,
  examName,
  tutorPrompts,
  className = '',
  // Subject Analytics Props for Performance Coaching
  hasPerformanceData = false,
  focusSubject = null,
  bestSubject = null,
  accuracy = 0,
  totalAttempted = 0
}) {
  return (
    <aside
      style={style}
      className={`shrink-0 h-full flex flex-col bg-paper rounded-2xl border border-line overflow-hidden font-sans ${
        style?.width || className ? '' : 'w-96'
      } ${className}`}
    >
      {/* 1. Header: Dedicated AI {examName} Tutor for Doubts & Performance Coaching */}
      <div className="p-4 border-b border-line flex items-center justify-between bg-paper shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-button text-white flex items-center justify-center">
            <Brain className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-ink uppercase tracking-wider">
              AI {examName} Tutor
            </h3>
            <p className="text-[11px] text-muted">
              Doubt solver & performance coaching
            </p>
          </div>
        </div>

        {chatMessages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="p-1.5 text-muted hover:text-error hover:bg-canvas rounded-lg transition-colors cursor-pointer"
            title="Clear Conversation"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {(totalAttempted > 0 || hasPerformanceData) && (
        <div className="space-y-2 border-b border-line bg-canvas p-3.5">
          {totalAttempted > 0 && <p className="text-xs font-semibold text-ink">Practice accuracy <strong className="text-brand">{accuracy}%</strong></p>}
          {focusSubject && bestSubject && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-line bg-paper p-2">
                <p className="flex items-center gap-1 font-semibold text-amber-ink"><AlertTriangle className="h-3 w-3 shrink-0" /> Needs focus</p>
                <p className="mt-1 font-bold text-ink">{focusSubject.shortName}</p>
                <p className="text-body">{focusSubject.accuracy}% accuracy</p>
              </div>
              <div className="rounded-xl border border-line bg-paper p-2">
                <p className="flex items-center gap-1 font-semibold text-mint-ink"><Award className="h-3 w-3 shrink-0" /> Strongest area</p>
                <p className="mt-1 font-bold text-ink">{bestSubject.shortName}</p>
                <p className="text-body">{bestSubject.accuracy}% accuracy</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => onSendMessage('What are my weak topics and what should I focus on next?')}
            className="flex w-full items-center justify-between gap-2 rounded-lg bg-button px-3 py-2 text-xs font-semibold text-white hover:bg-hover"
          >
            <TrendingUp className="h-4 w-4 shrink-0" />
            What should I focus on next?
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>
      )}

      {/* 3. Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-paper">
        {chatMessages.length === 0 ? (
          <div className="py-4 space-y-3">
            <div className="text-center">
              <div className="w-9 h-9 rounded-xl bg-canvas border border-line text-brand flex items-center justify-center mx-auto mb-2">
                <Brain className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-ink">
                AI {examName} Tutor Ready
              </h4>
              <p className="text-[11px] text-muted max-w-[220px] mx-auto mt-1 leading-relaxed">
                Ask about {examName} or work through a practice question.
              </p>
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider block px-1">
                Suggested Doubts & Coaching
              </span>

              {focusSubject && (
                <button
                  type="button"
                  onClick={() => onSendMessage('How can I improve my performance in ' + focusSubject.name + '?')}
                  className="w-full text-left p-2 rounded-xl bg-canvas hover:bg-wash border border-line text-[11px] text-ink transition-colors cursor-pointer leading-snug font-medium"
                >
                  🎯 How can I improve my score in {focusSubject.name}?
                </button>
              )}

              {tutorPrompts.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSendMessage(preset)}
                  className="w-full text-left p-2 rounded-xl bg-canvas hover:bg-wash border border-line text-[11px] text-ink transition-colors cursor-pointer leading-snug"
                >
                  💡 {preset}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-6 h-6 rounded-lg bg-canvas border border-line text-brand flex items-center justify-center shrink-0 mt-0.5">
                    <Brain className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`leading-relaxed ${
                    isUser
                      ? 'bg-button text-white px-3.5 py-2 rounded-2xl max-w-[85%] text-xs font-medium'
                      : 'text-ink flex-1 pt-0.5'
                  }`}
                >
                  {isUser ? (
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  ) : (
                    <FormattedChatMessage content={msg.text} />
                  )}
                </div>
              </div>
            );
          })
        )}

        {isAiThinking && (
          <div className="flex items-center gap-2 text-muted text-xs py-1">
            <Loader2 className="w-4 h-4 animate-spin text-brand" />
            <span>AI Tutor is analyzing your problem...</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* 4. AI Input Box */}
      <div className="p-3 border-t border-line bg-paper shrink-0">
        <div className="relative flex items-center bg-canvas border border-line rounded-xl">
          <textarea
            rows={2}
            value={chatInput}
            onChange={(e) => onChangeChatInput(e.target.value)}
            onKeyDown={onKeyDownChatInput}
            aria-label="Ask AI Tutor"
            placeholder={'Ask about ' + examName + '…'}
            className="w-full pl-3 pr-10 py-2 bg-transparent text-ink placeholder-muted text-xs focus:outline-none resize-none"
          />
          <button
            type="button"
            onClick={() => onSendMessage()}
            disabled={!chatInput.trim() || isAiThinking}
            className="absolute right-2 p-1.5 bg-wash hover:bg-line text-brand disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
            title="Send to AI Tutor"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
