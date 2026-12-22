export interface DocTemplate {
  id: string;
  name: string;
  description: string;
  defaultTitle: string;
  icon: string;
  html: string;
}

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    id: "blank",
    name: "Blank Document",
    description: "Start writing freely with headings, lists, tables, and images.",
    defaultTitle: "Untitled Page",
    icon: "file-text",
    html: "<p></p>",
  },
  {
    id: "prd",
    name: "Project Brief / PRD",
    description: "Goals, scope, non-goals, milestones table, and open questions.",
    defaultTitle: "Project Brief",
    icon: "compass",
    html: `
      <div class="doc-callout"><strong>Summary:</strong> Write a crisp 2-sentence overview explaining what we are building and why it matters now.</div>
      <h2>1. Objectives &amp; Success Metrics</h2>
      <ul>
        <li>Primary objective and measurable outcome</li>
        <li>Target metric or user impact</li>
      </ul>
      <h2>2. Scope</h2>
      <h3>In scope</h3>
      <ul>
        <li>Core feature or deliverable</li>
      </ul>
      <h3>Out of scope</h3>
      <ul>
        <li>Explicitly deferred work</li>
      </ul>
      <h2>3. Key Milestones</h2>
      <table>
        <thead><tr><th>Milestone</th><th>Owner</th><th>Target Date</th></tr></thead>
        <tbody>
          <tr><td>Design &amp; Spec Sign-off</td><td>—</td><td>TBD</td></tr>
          <tr><td>Implementation Complete</td><td>—</td><td>TBD</td></tr>
          <tr><td>QA &amp; Launch</td><td>—</td><td>TBD</td></tr>
        </tbody>
      </table>
      <h2>4. Open Questions</h2>
      <ul><li>Add unresolved decisions or risks here.</li></ul>
    `.trim(),
  },
  {
    id: "tech-spec",
    name: "Technical Architecture Spec",
    description: "Context, system design, API/data model table, security, and rollout.",
    defaultTitle: "Technical Spec",
    icon: "cpu",
    html: `
      <h2>1. Problem &amp; Context</h2>
      <p>Describe the technical problem, constraints, and existing system behavior.</p>
      <h2>2. Proposed Architecture</h2>
      <p>Outline services, data flow, and trade-offs considered. Link the related Canvas Architecture board above.</p>
      <h2>3. API &amp; Data Changes</h2>
      <table>
        <thead><tr><th>Component / Endpoint</th><th>Change</th><th>Notes</th></tr></thead>
        <tbody>
          <tr><td><code>POST /api/...</code></td><td>New endpoint</td><td>Auth &amp; validation</td></tr>
          <tr><td>Database table</td><td>Schema update</td><td>Indexes &amp; rollback safety</td></tr>
        </tbody>
      </table>
      <h2>4. Security, Performance &amp; Edge Cases</h2>
      <ul>
        <li>Authorization and access control checks</li>
        <li>Rate limits, error handling, and observability</li>
      </ul>
      <div class="doc-callout doc-callout-warn"><strong>Risk / Rollback Plan:</strong> Note how to safely roll back or feature-flag this change.</div>
    `.trim(),
  },
  {
    id: "meeting-notes",
    name: "Meeting Notes",
    description: "Attendees, agenda, key decisions callout, and action items.",
    defaultTitle: "Meeting Notes",
    icon: "users",
    html: `
      <table>
        <tbody>
          <tr><th>Date</th><td>${new Date().toLocaleDateString()}</td></tr>
          <tr><th>Attendees</th><td>Add team members</td></tr>
          <tr><th>Facilitator</th><td>—</td></tr>
        </tbody>
      </table>
      <h2>Agenda</h2>
      <ol>
        <li>Review progress &amp; blockers</li>
        <li>Align on next milestones</li>
      </ol>
      <div class="doc-callout"><strong>Decisions Made:</strong> Summarize agreed decisions clearly for teammates who couldn't attend.</div>
      <h2>Action Items</h2>
      <ul>
        <li>[ ] Action item — @owner — due date</li>
      </ul>
    `.trim(),
  },
  {
    id: "release",
    name: "Release Checklist",
    description: "Pre-flight verification steps, deployment checklist, and rollback.",
    defaultTitle: "Release Checklist",
    icon: "check-circle",
    html: `
      <h2>Pre-Deployment Checks</h2>
      <table>
        <thead><tr><th>Check</th><th>Status</th><th>Owner</th></tr></thead>
        <tbody>
          <tr><td>Typecheck &amp; production build passing</td><td>Pending</td><td>—</td></tr>
          <tr><td>Database migrations verified</td><td>Pending</td><td>—</td></tr>
          <tr><td>Environment variables configured</td><td>Pending</td><td>—</td></tr>
          <tr><td>Smoke tests on staging</td><td>Pending</td><td>—</td></tr>
        </tbody>
      </table>
      <h2>Post-Launch Monitoring</h2>
      <ul>
        <li>Verify <code>/api/health</code> returns <code>200 OK</code></li>
        <li>Monitor error logs and latency for the first 30 minutes</li>
      </ul>
    `.trim(),
  },
];
