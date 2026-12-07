export default function PrivacyPolicyPage({
  isSignedIn = false,
  onExitPrivacy,
}) {
  const effectiveDate = "December 6, 2026";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      <header className="bg-[#0f4c81] text-white shadow-md no-print">
        <div className="max-w-4xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
              Menifee-Fit PE &amp; FitnessGram
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Student Data &amp; Privacy Policy
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition"
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onExitPrivacy}
              className="px-3.5 py-1.5 rounded-xl bg-white text-[#0f4c81] hover:bg-sky-50 text-xs font-bold shadow-xs transition"
            >
              {isSignedIn ? "← Back to Menifee-Fit" : "← Back to Sign In"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-4 py-6 sm:py-8 flex-1">
        <article className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Menifee-Fit Student Privacy &amp; K–12 Compliance Notice
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Effective Date: {effectiveDate} • Designed for California K–12
                Public Schools
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              Zero Ads • Zero Trackers • Zero Student IDs
            </span>
          </div>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              1. Purpose &amp; Scope
            </h3>
            <p>
              Menifee-Fit is a school-directed physical education (PE) and
              FitnessGram assessment tool built exclusively for authorized PE
              teachers. Menifee-Fit processes limited educational performance
              data solely on behalf of participating schools and school
              districts for instructional and fitness-assessment purposes.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              2. Data Minimization (No Student IDs Collected)
            </h3>
            <p>
              Menifee-Fit follows strict data minimization. The application
              stores only the minimum fields required to run PE assessments and
              generate teacher progress reports:
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-700 pl-1">
              <li>
                <strong>Stored for PE Instruction:</strong> Student first name,
                last name, grade level, gender (for FitnessGram divisions), PE
                period/group, and teacher-recorded PE/FitnessGram activity
                scores.
              </li>
              <li>
                <strong>Never Collected or Stored:</strong> District or state
                Student ID numbers (SSIDs/Local IDs), dates of birth, home
                addresses, phone numbers, student email addresses, student
                photos, medical/IEP details, or geolocation data.
              </li>
              <li>
                <strong>Automatic Aeries ID Stripping:</strong> When teachers
                upload a raw Aeries <em>Class List by Section</em> export, any{" "}
                <code className="bg-slate-100 px-1 rounded text-xs">
                  Stu Id
                </code>{" "}
                / Student ID column is discarded locally in the browser and is
                never saved to the database. Database security rules
                independently reject writes containing a Student ID field.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              3. Alignment with Federal &amp; California K–12 Privacy Laws
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0f4c81]">
                  FERPA &amp; CA AB 1584 (Ed. Code § 49073.1)
                </div>
                <p className="text-xs text-slate-700">
                  All student records remain the exclusive property and under
                  the control of the school or school district. Menifee-Fit acts
                  solely as a school-directed service provider, never uses
                  education records for non-educational purposes, and supports
                  district export, correction, and permanent deletion requests.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0f4c81]">
                  COPPA (15 U.S.C. § 6501 et seq.)
                </div>
                <p className="text-xs text-slate-700">
                  Students do not create accounts, do not sign in, and never
                  submit personal information to Menifee-Fit. All roster and
                  assessment entries are managed exclusively by authenticated
                  adult teachers.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0f4c81]">
                  California SOPIPA (Bus. &amp; Prof. Code § 22584)
                </div>
                <p className="text-xs text-slate-700">
                  Menifee-Fit displays zero advertisements, runs zero
                  third-party analytics or tracking scripts, never sells or
                  rents student data, and never builds behavioral or
                  non-educational profiles of students.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0f4c81]">
                  CIPA (Children&apos;s Internet Protection Act)
                </div>
                <p className="text-xs text-slate-700">
                  Menifee-Fit contains no student chat, messaging, social feeds,
                  user forums, or unfiltered external web content. The optional
                  public{" "}
                  <code className="bg-white px-1 rounded">/records</code> board
                  displays strictly anonymous aggregate records (exercise,
                  reps/time by school, teacher, period, and gender) with zero
                  student names or personal identifiers.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              4. Security Controls &amp; Shared School Devices
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-700 pl-1">
              <li>
                <strong>Invite-Only Teacher Access:</strong> Only approved
                school Google accounts may sign in and access their assigned
                school workspace. Strict server-side Firestore Security Rules
                isolate each school&apos;s rosters, activities, and reports so
                users from other schools cannot read or list them.
              </li>
              <li>
                <strong>Encryption:</strong> All data is encrypted in transit
                via HTTPS (TLS) and encrypted at rest by Google Cloud Firestore.
              </li>
              <li>
                <strong>Shared Device Offline Cache Wipe (with Sync Guard):</strong>{" "}
                Menifee-Fit supports offline caching for outdoor PE fields
                without Wi-Fi. When a teacher clicks <strong>Sign Out</strong>,
                Menifee-Fit first verifies that all offline scores have synced
                to the cloud (warning the teacher if the device is still offline
                so class data is never lost) and then automatically clears the
                device&apos;s local offline Firestore cache so student rosters
                do not remain on shared school iPads or Chromebooks.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              5. Infrastructure Subprocessors
            </h3>
            <p>
              Menifee-Fit uses a minimal set of reputable cloud infrastructure
              providers strictly to deliver the service:
            </p>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-2 px-3">Provider</th>
                    <th className="py-2 px-3">Role</th>
                    <th className="py-2 px-3">Student Data Handled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 px-3 font-bold text-slate-900">
                      Google Firebase (Google Cloud)
                    </td>
                    <td className="py-2 px-3">
                      Teacher Google Authentication &amp; Cloud Firestore
                      Database
                    </td>
                    <td className="py-2 px-3">
                      Encrypted PE rosters &amp; FitnessGram scores (no Student
                      IDs)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold text-slate-900">
                      Vercel
                    </td>
                    <td className="py-2 px-3">
                      Web application hosting &amp; HTTPS delivery
                    </td>
                    <td className="py-2 px-3">
                      None stored (serves static frontend &amp; teacher invite
                      API)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold text-slate-900">
                      Resend
                    </td>
                    <td className="py-2 px-3">
                      Transactional invite emails to adult school teachers
                    </td>
                    <td className="py-2 px-3">
                      <strong>None</strong> (teacher/admin email addresses only)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-slate-900">
              6. Data Retention, Deletion &amp; Privacy Contact
            </h3>
            <p>
              Authorized school teachers may export CSV rosters/reports or
              delete individual students, activities, school years, or an entire
              school workspace at any time. Upon written request from a school
              district or upon termination of service, all district student
              records will be permanently deleted within 30 days.
            </p>
            <p>
              Parents or legal guardians who wish to review, correct, or request
              deletion of their student&apos;s PE records should contact their
              school. For district privacy reviews, California Student Data
              Privacy Agreement (CSDPA) requests, or security questions, contact
              the Menifee-Fit administrator at{" "}
              <a
                href="mailto:ddprophoto@gmail.com"
                className="font-bold text-[#0f4c81] hover:underline"
              >
                ddprophoto@gmail.com
              </a>
              .
            </p>
          </section>
        </article>
      </main>

      <footer className="py-4 px-4 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white no-print">
        Menifee-Fit PE &amp; FitnessGram • Student Data &amp; Privacy Policy
      </footer>
    </div>
  );
}
