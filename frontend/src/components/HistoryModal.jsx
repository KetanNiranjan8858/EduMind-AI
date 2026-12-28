import ModalDialog from './ModalDialog';
import React from 'react';
import {
  X,
  History,
  Trophy,
  Target,
  Clock,
  Eye,
  RotateCcw,
  Trash2,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { formatTime } from '../utils/helpers';

export default function HistoryModal({
  isOpen,
  onClose,
  history = [],
  activeWorkspace,
  currentUser,
  onReviewAttempt,
  onRetakeAttempt,
  onDeleteAttempt
}) {
  if (!isOpen) return null;

  // Strict database isolation: Only show Studio document assessments, never Exam Prep attempts
  const studioAttempts = (history || []).filter(
    (item) => item.category !== 'examprep' && item.workspace_id !== 'ws_gate_prep'
  );

  return (
    <ModalDialog label="Assessment history" className="max-w-3xl" onClose={onClose}>
      <div className="bg-paper border border-line/80 rounded-2xl w-full max-w-3xl max-h-[85vh] shadow-float flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-canvas">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-wash text-brand rounded-xl">
              <History className="w-5 h-5 text-brand" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-ink text-sm">Exam Attempt History</h3>
                {currentUser ? (
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-mono bg-button/15 text-brand border border-brand/30 flex items-center gap-1">
                    <span>ID:</span>
                    <strong>{currentUser.candidateId}</strong>
                    <span>• {currentUser.name}</span>
                  </span>
                ) : (
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-mono bg-canvas text-brand border border-brand/20">
                    {activeWorkspace?.name || 'Workspace'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-body">
                {currentUser
                  ? `Filtered for candidate ID ${currentUser.candidateId}. Review solutions and timings.`
                  : 'Review past submissions, accuracy metrics, and AI explanations'}
              </p>
            </div>
          </div>

          <button
            aria-label="Close assessment history"
            onClick={onClose}
            className="p-1.5 rounded-lg text-body hover:text-ink hover:bg-wash transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List of Attempts */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3 bg-canvas/40">
          {studioAttempts.length === 0 ? (
            <div className="p-12 text-center text-body flex flex-col items-center justify-center">
              <div className="p-3.5 bg-canvas rounded-2xl border border-line mb-3 text-muted">
                <Trophy className="w-8 h-8" />
              </div>
              <p className="text-sm font-semibold text-ink mb-1">No Exam History Yet</p>
              <p className="text-xs text-muted max-w-sm mb-4">
                Completed assessments in "{activeWorkspace?.name}" will be automatically cataloged here with full question analytics and timing metrics.
              </p>
            </div>
          ) : (
            studioAttempts.map((attempt) => (
              <div
                key={attempt.id}
                className="px-1 py-4 border-b border-line hover:bg-canvas transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs sm:text-sm font-bold text-ink truncate">
                      {attempt.quiz_title}
                    </h4>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                        attempt.difficulty === 'Hard'
                          ? 'text-amber-ink border-amber-edge/30 bg-amber-wash'
                          : attempt.difficulty === 'Easy'
                          ? 'text-mint-ink border-mint-edge/30 bg-mint-wash'
                          : 'text-brand border-brand/30 bg-wash'
                      }`}
                    >
                      {attempt.difficulty}
                    </span>
                    {(attempt.candidate_id || attempt.user_email) && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-canvas text-body border border-line font-mono">
                        Candidate ID: {attempt.candidate_id || attempt.user_email}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono text-body flex-wrap">
                    <span className="flex items-center gap-1 text-body">
                      <Trophy className="w-3.5 h-3.5 text-brand" />
                      Score: <strong className="text-ink">{attempt.correct_count}</strong>/{attempt.total_questions}
                    </span>

                    <span className="flex items-center gap-1 text-body">
                      <Target className="w-3.5 h-3.5 text-mint-ink" />
                      Accuracy: <strong className="text-mint-ink">{attempt.accuracy_percentage}%</strong>
                    </span>

                    <span className="flex items-center gap-1 text-body">
                      <Clock className="w-3.5 h-3.5 text-brand" />
                      Time: <strong className="text-brand">{formatTime(attempt.time_taken_seconds)}</strong>
                    </span>

                    <span className="text-[11px] text-muted flex items-center gap-1 font-sans">
                      <Calendar className="w-3 h-3" />
                      {new Date(attempt.submitted_at).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      onReviewAttempt(attempt);
                      onClose();
                    }}
                    className="px-3.5 py-1.5 ui-primary text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Review complete paper, solutions & timing"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review Solutions</span>
                  </button>

                  <button
                    onClick={() => {
                      onRetakeAttempt(attempt);
                      onClose();
                    }}
                    className="p-1.5 text-body hover:text-ink bg-canvas hover:bg-wash rounded-lg border border-line/60 transition-colors"
                    title="Retake this test"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => onDeleteAttempt(attempt.id)}
                    className="p-1.5 text-muted hover:text-error bg-canvas hover:bg-wash rounded-lg border border-line/60 transition-colors"
                    title="Delete attempt record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
