import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Search,
  Target,
  Eye,
  Loader2,
  ShieldCheck,
  BarChart2
} from 'lucide-react';
import { fetchAdminStudents } from '../../utils/api';
import StudentDetailModal from './StudentDetailModal';

export default function AdminStudentManager({ exam }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [students, setStudents] = useState([]);
  const [metrics, setMetrics] = useState({
    totalStudents: 0,
    totalExamsConducted: 0,
    systemAvgAccuracy: 0,
    totalQuestionsInBank: 0
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    loadStudents();
  }, [exam.id]);

  async function loadStudents() {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminStudents(exam.id);
      setStudents(res.students || []);
      setMetrics(res.metrics || {});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter(student => !q || [student.name, student.email, student.candidateId, student.mobileNumber]
      .some(value => value?.toLowerCase().includes(q)));
  }, [students, searchQuery]);

  function handleOpenStudent(id) {
    setSelectedStudentId(id);
    setIsDetailOpen(true);
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-dark-950 space-y-4 p-3 sm:p-6">
      <h2 className="text-lg font-bold">{exam.name} candidates</h2>
      {error && <p role="alert" className="text-sm text-rose-400">{error} <button type="button" className="underline" onClick={loadStudents}>Retry</button></p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-sand-300 py-4 sm:grid-cols-4">
        {[
          ['Total candidates', metrics.totalStudents, Users],
          ['CBT tests attempted', metrics.totalExamsConducted, Target],
          ['System accuracy', `${metrics.systemAvgAccuracy ?? 0}%`, BarChart2],
          ['Exam Prep questions', metrics.totalQuestionsInBank, ShieldCheck]
        ].map(([label, value, Icon]) => (
          <div key={label} className="min-w-0">
            <dt className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Icon size={16} className="shrink-0 text-teal-800" aria-hidden="true" /> {label}
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-100">{(value ?? 0).toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 basis-full sm:flex-1">
          <div className="relative min-w-0 flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              aria-label="Search candidates"
              placeholder="Search by name, email, ID, or mobile"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-dark-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-slate-400 hover:text-white"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          <span>{filteredStudents.length} Students Listed</span>
        </div>
      </div>

      {/* Student Roster Table */}
      <div className="border border-slate-800 rounded-2xl bg-dark-900 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500 mb-2" />
            <span className="text-xs font-semibold">Loading student directory...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs">
            No students match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-dark-850/80 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-2 sm:p-3.5">Student / Candidate</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Candidate ID</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Mobile number</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Tests Taken</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Accuracy</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Overall %</th>
                  <th className="hidden p-2 md:table-cell sm:p-3.5">Last Active</th>
                  <th className="p-2 sm:p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.id}
                    onClick={() => handleOpenStudent(student.id)}
                    className="hover:bg-dark-850/70 transition-colors cursor-pointer group"
                  >
                    <td className="p-2 sm:p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="hidden h-8 w-8 shrink-0 sm:flex rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 items-center justify-center text-white font-extrabold text-xs shadow-sm">
                          {student.name?.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="break-words font-bold text-slate-100">
                            {student.name}
                          </div>
                          <div className="text-[11px] text-slate-300 font-sans [overflow-wrap:anywhere]">
                            {student.email}
                          </div>
                          {student.mobileNumber && <p className="mt-1 text-[11px] md:hidden">{student.mobileNumber}</p>}
                        </div>
                      </div>
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono text-brand-400 font-semibold">
                      {student.candidateId}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 text-slate-300">
                      {student.mobileNumber || '—'}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono font-bold">
                      {student.stats?.totalTests || 0}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono">
                      <span
                        className={`font-bold ${
                          (student.stats?.accuracy || 0) >= 70
                            ? 'text-emerald-400'
                            : (student.stats?.accuracy || 0) >= 40
                            ? 'text-amber-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {student.stats?.accuracy || 0}%
                      </span>
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono text-slate-400">
                      {student.stats?.overallPercentage || 0}%
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 text-[11px] text-slate-500 font-mono">
                      {student.stats?.lastActive
                        ? new Date(student.stats.lastActive).toLocaleDateString()
                        : 'Never'}
                    </td>

                    <td className="p-2 sm:p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenStudent(student.id)}
                          className="px-2.5 py-1 bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 border border-brand-500/30 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="whitespace-nowrap">View profile</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Drill-down Detail Modal */}
      <StudentDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        studentId={selectedStudentId}
        examId={exam.id}
      />
    </div>
  );
}
