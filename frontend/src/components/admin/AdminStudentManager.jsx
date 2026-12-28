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
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    fetchAdminStudents(exam.id).then(res => {
      if (!current) return;
      setStudents(res.students || []);
      setMetrics(res.metrics || {});
    }).catch(err => {
      if (current) setError(err.message || 'Could not load the candidate directory.');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [exam.id, refresh]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter(student => !q || [student.name, student.email, student.candidateId, student.mobileNumber]
      .some(value => String(value ?? '').toLowerCase().includes(q)));
  }, [students, searchQuery]);

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-canvas space-y-4 p-3 sm:p-6">
      <h2 className="text-lg font-bold">{exam.name} candidates</h2>
      {error && <p role="alert" className="text-sm text-error">{error} <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-line py-4 sm:grid-cols-4">
        {[
          ['Total candidates', metrics.totalStudents, Users],
          ['CBT tests attempted', metrics.totalExamsConducted, Target],
          ['System accuracy', `${metrics.systemAvgAccuracy ?? 0}%`, BarChart2],
          ['Exam Prep questions', metrics.totalQuestionsInBank, ShieldCheck]
        ].map(([label, value, Icon]) => (
          <div key={label} className="min-w-0">
            <dt className="flex items-center gap-2 text-xs font-semibold text-body">
              <Icon size={16} className="shrink-0 text-brand" aria-hidden="true" /> {label}
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">{loading || error ? '—' : (value ?? 0).toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 basis-full sm:flex-1">
          <div className="relative min-w-0 flex-1">
            <Search className="w-4 h-4 text-body absolute left-3.5 top-3" />
            <input
              type="text"
              aria-label="Search candidates"
              placeholder="Search by name, email, ID, or mobile"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ui-field w-full pl-9 pr-4 py-2 text-xs placeholder-muted focus:outline-none"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-body hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>

        {!loading && !error && <span role="status" className="text-xs text-body">{filteredStudents.length} candidates</span>}
      </div>

      {/* Student Roster Table */}
      {!error && <div className="border border-line rounded-2xl bg-paper overflow-hidden">
        {loading ? (
          <div role="status" className="py-20 flex flex-col items-center justify-center text-body">
            <Loader2 className="w-8 h-8 animate-spin text-brand mb-2" />
            <span className="text-xs font-semibold">Loading student directory...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-16 text-center text-muted text-xs">
            {students.length ? 'No candidates match your search.' : 'No candidates have selected this exam yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas/80 text-body border-b border-line uppercase tracking-wider text-[11px]">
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
              <tbody className="divide-y divide-line/60 text-body">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.id}
                    onClick={() => setSelectedStudentId(student.id)}
                    className="hover:bg-canvas/70 transition-colors cursor-pointer group"
                  >
                    <td className="p-2 sm:p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="hidden h-8 w-8 shrink-0 sm:flex rounded-xl bg-button items-center justify-center text-white font-extrabold text-xs">
                          {student.name?.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="[overflow-wrap:anywhere] font-bold text-ink">
                            {student.name}
                          </div>
                          <div className="text-[11px] text-body font-sans [overflow-wrap:anywhere]">
                            {student.email}
                          </div>
                          {student.mobileNumber && <p className="mt-1 text-[11px] md:hidden">{student.mobileNumber}</p>}
                        </div>
                      </div>
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono text-brand font-semibold">
                      {student.candidateId}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 text-body">
                      {student.mobileNumber || '—'}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono font-bold">
                      {student.stats?.totalTests || 0}
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono">
                      <span
                        className={`font-bold ${
                          (student.stats?.accuracy || 0) >= 70
                            ? 'text-mint-ink'
                            : (student.stats?.accuracy || 0) >= 40
                            ? 'text-amber-ink'
                            : 'text-body'
                        }`}
                      >
                        {student.stats?.accuracy || 0}%
                      </span>
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 font-mono text-body">
                      {student.stats?.overallPercentage || 0}%
                    </td>

                    <td className="hidden p-2 md:table-cell sm:p-3.5 text-[11px] text-muted font-mono">
                      {student.stats?.lastActive
                        ? new Date(student.stats.lastActive).toLocaleDateString()
                        : 'Never'}
                    </td>

                    <td className="p-2 sm:p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(student.id)}
                          aria-label={`View profile for ${student.name || student.candidateId}`}
                          aria-haspopup="dialog"
                          className="px-2.5 py-1 bg-wash hover:bg-brand/20 text-brand border border-brand/30 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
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
      </div>}

      {/* Drill-down Detail Modal */}
      {selectedStudentId && <StudentDetailModal
        key={selectedStudentId}
        isOpen
        onClose={() => setSelectedStudentId(null)}
        studentId={selectedStudentId}
        examId={exam.id}
      />}
    </div>
  );
}
