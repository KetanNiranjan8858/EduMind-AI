import React, { useState } from 'react';
import { X, Upload, FileText, AlertCircle, Loader2 } from 'lucide-react';
import { bulkCreateAdminQuestions } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';
import { getExamTrack } from '../../data/examTracks';
import ModalDialog from '../ModalDialog';

export default function BulkUploadModal({
  isOpen,
  onClose,
  onUploadSuccess,
  pyqsOnly = false,
  examId = 'gate_cs'
}) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [jsonText, setJsonText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const exam = getExamTrack(examId);
  const sampleSubject = examId === 'ssc_chsl' ? 'ssc_quant' : exam.subjects.find(subject => subject.id !== 'all')?.id;
  const example = examId !== 'gate_cs' ? JSON.stringify([{
    subjectId: sampleSubject, topic: 'Percentages', difficulty: 'Easy', question: 'What is 15% of 240?',
    options: { A: '24', B: '30', C: '36', D: '42' }, correctAnswer: 'C', explanation: '0.15 × 240 = 36.'
  }], null, 2) : `[
  {
    "subjectId": "math",
    "subjectName": "Engineering & Discrete Mathematics",
    "topic": "Graph Theory",
    "difficulty": "Hard",
    "question": "A simple planar connected graph G has 20 vertices and each vertex has degree 3. How many faces (regions) does G divide the plane into?",
    "options": {
      "A": "12 faces",
      "B": "10 faces",
      "C": "8 faces",
      "D": "14 faces"
    },
    "correctAnswer": "A",
    "explanation": "Handshaking theorem gives 30 edges. Euler's formula V - E + F = 2 gives 20 - 30 + F = 2 => F = 12."
  }
]`;
  const sampleJSON = pyqsOnly ? JSON.stringify([{
    ...JSON.parse(example)[0], pyq: { year: 2026, set: examId === 'ssc_chsl' ? '15 July, Shift 1' : 'CS1', number: 1 }
  }], null, 2) : example;

  async function handleBulkSubmit(e) {
    e.preventDefault();
    if (reading || uploading) return;
    setErrorMsg('');

    let parsed = null;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setErrorMsg('Invalid JSON format. Please verify syntax: ' + err.message);
      return;
    }

    if (parsed?.examId && parsed.examId !== examId) {
      setErrorMsg('The file belongs to another exam. Choose its dashboard first.');
      return;
    }
    if (Array.isArray(parsed?.questions)) parsed = parsed.questions;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      setErrorMsg('JSON must be an array of questions.');
      return;
    }
    if (pyqsOnly) {
      const invalid = parsed.findIndex(item => !item?.pyq?.year &&
        !/^\s*\(PYQ\)/i.test(item?.questionText ?? item?.question ?? ''));
      if (invalid >= 0) {
        setErrorMsg('Question ' + (invalid + 1) + ' needs a pyq year or an existing (PYQ) label.');
        return;
      }
    }

    setUploading(true);
    try {
      const res = await confirmAdminChange(`Import ${parsed.length} ${parsed.length === 1 ? 'question' : 'questions'}?`, password => bulkCreateAdminQuestions(parsed, examId, password));
      onUploadSuccess(res.addedCount ?? parsed.length);
      onClose();
    } catch (err) {
      if (err.name !== 'AbortError') setErrorMsg(err.message || 'Failed to bulk upload questions');
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setReading(true);
    setErrorMsg('');
    try {
      const content = await file.text();
      if (!content.trim()) {
        setErrorMsg('The selected file is empty. Choose another JSON file.');
        return;
      }
      setJsonText(content);
    } catch {
      setErrorMsg('Unable to read the selected file. Try again or paste the JSON.');
    } finally {
      setReading(false);
    }
  }

  return (
    <ModalDialog labelledBy="bulk-question-title" onClose={uploading ? undefined : onClose} className="max-w-2xl">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col bg-white text-slate-100">
        {/* Header */}
        <div className="shrink-0 p-3 sm:p-5 border-b border-[#E6DFD3] flex items-center justify-between gap-2 bg-[#FAF7F2]">
          <div className="flex items-center gap-3">
            <div className="shrink-0 w-9 h-9 rounded-xl bg-[#173F3D] text-white flex items-center justify-center shadow-xs">
              <Upload className="w-4 h-4 text-[#FAF7F2]" />
            </div>
            <div>
              <h3 id="bulk-question-title" className="text-sm font-bold text-[#1C1917]">
                {pyqsOnly ? 'Import PYQs' : 'Import questions'}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {exam.name} question bank
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close import dialog"
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] hover:bg-[#E6DFD3]/40 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleBulkSubmit} className="min-h-0 overflow-y-auto p-3 sm:p-6 space-y-4 text-xs">

          {/* Quick Upload or Paste */}
          {pyqsOnly && <p>Include a pyq object with year, set and number, or keep the original (PYQ) label. The sample shows the format.</p>}
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <label htmlFor="bulk-questions-json" className="font-bold text-[#1C1917]">
              Paste JSON Array or Upload .json File
            </label>
            <button
              type="button"
              disabled={reading || uploading}
              onClick={() => { setJsonText(sampleJSON); setErrorMsg(''); }}
              className="text-[#173F3D] hover:underline font-bold text-[11px] cursor-pointer"
            >
              Insert Sample Template
            </button>
          </div>

          <textarea
            id="bulk-questions-json"
            disabled={reading || uploading}
            rows={10}
            value={jsonText}
            onChange={(e) => { setJsonText(e.target.value); setErrorMsg(''); }}
            placeholder={sampleJSON}
            className="w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl p-3 font-mono text-[11px] text-[#1C1917] focus:outline-none focus:border-[#173F3D] leading-relaxed"
            required
          />

          <div className="flex flex-wrap gap-2 items-center justify-between pt-1">
            <label className="px-3.5 py-2.5 bg-[#FAF7F2] hover:bg-[#F2EAE0] text-[#1C1917] border border-[#E6DFD3] rounded-xl font-semibold flex items-center gap-2 cursor-pointer shadow-2xs focus-within:ring-2 focus-within:ring-teal-800">
              <FileText className="w-3.5 h-3.5 text-[#173F3D]" />
              <span>Choose JSON file</span>
              <input type="file" disabled={reading || uploading} accept=".json" onChange={handleFileChange} className="sr-only" />
            </label>
            <span role="status" className="text-[11px] text-slate-300">
              {reading ? 'Reading file…' : 'Use a JSON array of questions.'}
            </span>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2 [overflow-wrap:anywhere]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {/* Footer */}
          <div className="pt-4 border-t border-[#E6DFD3] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="px-4 py-2 bg-[#FAF7F2] hover:bg-[#F2EAE0] text-[#1C1917] border border-[#E6DFD3] rounded-xl font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reading || uploading || !jsonText.trim()}
              className="px-5 py-2.5 bg-[#173F3D] hover:bg-[#102B2A] disabled:opacity-50 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs cursor-pointer transition-all"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validating & Uploading...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Import Questions</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
