export default function StudentProgressCard({
  snapshot,
  schoolName = "",
  workspaceName = "",
  logoDataUrl = "",
  themeColor = "#0f4c81",
  schoolYearLabel = "",
  reportTitle = "Student FitnessGram Progress Report",
  generatedDate = "",
}) {
  if (!snapshot) return null;
  const { student, exerciseSummaries = [], timeline = [] } = snapshot;

  return (
    <article className="report-page bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5 text-slate-900">
      {/* Branded Report Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2"
        style={{ borderColor: themeColor }}
      >
        <div className="flex items-center gap-3.5">
          {logoDataUrl && (
            <img
              src={logoDataUrl}
              alt={`${schoolName || workspaceName} logo`}
              className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
            />
          )}
          <div>
            <div
              className="text-xs font-extrabold uppercase tracking-wider"
              style={{ color: themeColor }}
            >
              {schoolName || "Menifee-Fit PE"}
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 leading-tight">
              {reportTitle}
            </h2>
            <p className="text-xs text-slate-500">
              {workspaceName} • School Year {schoolYearLabel}
            </p>
          </div>
        </div>

        <div className="text-right text-xs text-slate-500">
          <div className="font-bold text-slate-800">
            Period {student.period || "—"}
          </div>
          <div>Generated {generatedDate || new Date().toLocaleDateString()}</div>
        </div>
      </div>

      {/* Student Metadata Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
        <div className="col-span-2 sm:col-span-2">
          <div className="text-[10px] font-bold uppercase text-slate-400">
            Student Name
          </div>
          <div className="text-base font-extrabold text-slate-900">
            {student.firstName} {student.lastName}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">
            Student ID
          </div>
          <div className="font-mono font-bold text-slate-800 mt-0.5">
            {student.studentId || "—"}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">
            Grade / Gender
          </div>
          <div className="font-semibold text-slate-800 mt-0.5">
            Grade {student.gradeLevel || "—"} • {student.gender || "—"}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">
            Period / Group
          </div>
          <div className="font-semibold text-slate-800 mt-0.5">
            P{student.period || "—"}
            {student.group ? ` • ${student.group}` : ""}
          </div>
        </div>
      </div>

      {/* Exercise Progress Summary Table */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          FitnessGram &amp; PE Performance Summary ({schoolYearLabel})
        </h3>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2 px-3">Exercise</th>
                <th className="py-2 px-3 text-center">Tests</th>
                <th className="py-2 px-3">First Score</th>
                <th className="py-2 px-3">Latest Score</th>
                <th className="py-2 px-3">Personal Best</th>
                <th className="py-2 px-3">Growth / Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exerciseSummaries.map((ex) => (
                <tr key={ex.exerciseId}>
                  <td className="py-2 px-3 font-bold text-slate-900">
                    {ex.exerciseName}
                  </td>
                  <td className="py-2 px-3 text-center text-slate-600">
                    {ex.attemptCount}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700">
                    <div>{ex.firstDisplay}</div>
                    {ex.firstDate && (
                      <div className="text-[10px] text-slate-400">
                        {ex.firstDate}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-slate-900">
                    <div>{ex.latestDisplay}</div>
                    {ex.latestDate && (
                      <div className="text-[10px] text-slate-400 font-normal">
                        {ex.latestDate}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-[#0f4c81]">
                    {ex.bestDisplay}
                  </td>
                  <td className="py-2 px-3">
                    <span
                      className={`inline-block font-semibold px-2 py-0.5 rounded-full text-[11px] ${
                        ex.improved === true
                          ? "bg-emerald-100 text-emerald-800"
                          : ex.improved === false
                          ? "bg-amber-100 text-amber-900"
                          : "text-slate-400"
                      }`}
                    >
                      {ex.deltaDisplay}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Attempt History */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Recorded Activity Log ({timeline.length} entries)
        </h3>
        {timeline.length === 0 ? (
          <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-4 text-center">
            No activities recorded for this student in {schoolYearLabel} yet.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-1.5 px-3">Date</th>
                  <th className="py-1.5 px-3">Exercise</th>
                  <th className="py-1.5 px-3">Activity Session</th>
                  <th className="py-1.5 px-3 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timeline.map((item, idx) => (
                  <tr key={`${item.activityId}-${idx}`}>
                    <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">
                      {item.date || "—"}
                    </td>
                    <td className="py-1.5 px-3 font-semibold text-slate-800">
                      {item.exerciseName}
                    </td>
                    <td className="py-1.5 px-3 text-slate-600">
                      {item.title}
                      {item.note ? ` (${item.note})` : ""}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {item.displayScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer / Teacher Notes */}
      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-500">
        <div>Teacher Signature / Notes: _______________________________</div>
        <div>Menifee-Fit • {schoolYearLabel}</div>
      </div>
    </article>
  );
}
